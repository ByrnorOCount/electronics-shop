import httpStatus from "http-status";
import env from "../../config/env.js";
import ApiError from "../../core/utils/ApiError.js";
import { ghnRequest } from "./ghn.client.js";

const CATALOG_TTL_MS = 60 * 60 * 1000;
let catalogCache;

const loadProvinces = async () => {
  if (catalogCache && catalogCache.expiresAt > Date.now()) {
    return catalogCache.provinces;
  }

  const data = await ghnRequest(
    "/v3/master-data/province/all?offset=0&limit=200"
  );
  const provinces = (data || [])
    .filter((entry) => entry.status === 1)
    .map((entry) => ({ id: Number(entry._id), name: entry.name }));
  catalogCache = {
    expiresAt: Date.now() + CATALOG_TTL_MS,
    provinces,
    wardsByProvince: new Map(),
  };
  return provinces;
};

export const getProvinces = async () => loadProvinces();

export const getWardsByProvince = async (provinceId) => {
  const provinces = await loadProvinces();
  const province = provinces.find((entry) => entry.id === Number(provinceId));
  if (!province) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Invalid province selection.");
  }

  const cachedWards = catalogCache.wardsByProvince.get(province.id);
  if (cachedWards) return cachedWards;

  const data = await ghnRequest(
    `/v3/master-data/ward/all-by-province-id?province_id=${province.id}&offset=0&limit=200`
  );
  const wards = (data || [])
    .filter((entry) => entry.status === 1)
    .map((entry) => ({
      id: Number(entry._id),
      name: entry.name,
      provinceId: Number(entry.parent_id),
    }));
  catalogCache.wardsByProvince.set(province.id, wards);
  return wards;
};

export const resolveAddress = async (address) => {
  const provinceId = Number(address.provinceId);
  const wardId = Number(address.wardId);
  const provinces = await loadProvinces();
  const province = provinces.find((entry) => entry.id === provinceId);
  if (!province) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Invalid province selection.");
  }

  const wards = await getWardsByProvince(provinceId);
  const ward = wards.find(
    (entry) => entry.id === wardId && entry.provinceId === provinceId
  );
  if (!ward) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      "The selected ward does not belong to the selected province."
    );
  }

  const street = address.street.trim();
  return {
    recipientName: address.recipientName.trim(),
    recipientPhone: address.recipientPhone.trim(),
    street,
    provinceId,
    provinceName: province.name,
    wardId,
    wardName: ward.name,
    fullAddress: `${street}, ${ward.name}, ${province.name}`,
    isNewAddress: true,
  };
};

export const buildParcel = (cartItems) => {
  const itemParcels = cartItems.map((item) => ({
    name: item.name.slice(0, 512),
    quantity: item.quantity,
    price: Math.max(0, Math.round(Number(item.price) * env.USD_TO_VND_RATE)),
    weight: env.GHN_DEFAULT_WEIGHT_GRAMS,
    length: env.GHN_DEFAULT_LENGTH_CM,
    width: env.GHN_DEFAULT_WIDTH_CM,
    height: env.GHN_DEFAULT_HEIGHT_CM,
  }));
  const weight = itemParcels.reduce(
    (sum, item) => sum + item.weight * item.quantity,
    0
  );
  const length = Math.max(...itemParcels.map((item) => item.length));
  const width = Math.max(...itemParcels.map((item) => item.width));
  const height = itemParcels.reduce(
    (sum, item) => sum + item.height * item.quantity,
    0
  );

  if (weight > 50_000) {
    throw new ApiError(
      httpStatus.UNPROCESSABLE_ENTITY,
      "This cart exceeds GHN's 50 kg parcel limit."
    );
  }
  if ([length, width, height].some((dimension) => dimension > 200)) {
    throw new ApiError(
      httpStatus.UNPROCESSABLE_ENTITY,
      "This cart exceeds GHN's 200 cm parcel dimension limit."
    );
  }
  return { itemParcels, weight, length, width, height };
};

export const calculateFee = async (cartItems, address) => {
  const parcel = buildParcel(cartItems);
  const destination = await resolveAddress(address);
  const serviceData = await ghnRequest(
    "/v2/shipping-order/available-services",
    {
      method: "POST",
      body: {
        shop_id: Number(env.GHN_SHOP_ID),
        is_new_from_address: true,
        from_ward_id_v2: Number(env.GHN_FROM_WARD_ID_V2),
        from_address_v2: env.GHN_FROM_ADDRESS_V2,
        is_new_to_address: true,
        to_ward_id_v2: destination.wardId,
        to_address_v2: destination.fullAddress,
      },
    }
  );
  const requiredServiceType = parcel.weight >= 20_000 ? 5 : 2;
  const service = (serviceData || []).find(
    (entry) => entry.service_type_id === requiredServiceType
  );
  if (!service) {
    throw new ApiError(
      httpStatus.UNPROCESSABLE_ENTITY,
      "GHN has no suitable service for this destination and parcel."
    );
  }

  const feeData = await ghnRequest("/v2/shipping-order/fee", {
    method: "POST",
    body: {
      is_new_from_address: true,
      from_ward_id_v2: Number(env.GHN_FROM_WARD_ID_V2),
      from_address_v2: env.GHN_FROM_ADDRESS_V2,
      is_new_to_address: true,
      to_ward_id_v2: destination.wardId,
      to_address_v2: destination.fullAddress,
      service_type_id: service.service_type_id,
      weight: parcel.weight,
      length: parcel.length,
      width: parcel.width,
      height: parcel.height,
      ...(service.service_type_id === 5
        ? { items: parcel.itemParcels }
        : {}),
    },
  });
  const shippingFeeVND = Number(feeData?.total);
  if (!Number.isFinite(shippingFeeVND) || shippingFeeVND < 0) {
    throw new ApiError(
      httpStatus.BAD_GATEWAY,
      "GHN returned an invalid shipping fee."
    );
  }

  return {
    provider: "ghn",
    shippingFeeVND,
    shippingFeeUSD:
      Math.round((shippingFeeVND / env.USD_TO_VND_RATE) * 100) / 100,
    estimatedDelivery: null,
    serviceTypeId: service.service_type_id,
    serviceName: service.short_name,
    chargeableWeightKg: Math.round((parcel.weight / 1000) * 100) / 100,
    parcel,
    address: destination,
  };
};

export const createShipment = async (order) => {
  if (!order.shipping_address_details || !order.shipping_quote) {
    throw new ApiError(
      httpStatus.CONFLICT,
      "Order is missing its verified GHN address or shipping quote."
    );
  }

  const address = order.shipping_address_details;
  const parcel = order.shipping_quote.parcel;
  const shipmentItems =
    parcel.itemParcels ||
    order.items.map((item) => ({
      name: item.name.slice(0, 512),
      quantity: item.quantity,
      price: Math.max(
        0,
        Math.round(Number(item.price) * env.USD_TO_VND_RATE)
      ),
      weight: env.GHN_DEFAULT_WEIGHT_GRAMS,
      length: env.GHN_DEFAULT_LENGTH_CM,
      width: env.GHN_DEFAULT_WIDTH_CM,
      height: env.GHN_DEFAULT_HEIGHT_CM,
    }));
  const goodsTotalUSD = Number(order.total_amount) - Number(order.shipping_fee);
  const orderValue = Math.round(goodsTotalUSD * env.USD_TO_VND_RATE);
  const body = {
    client_order_code: `electronics-shop-${order.id}`,
    is_new_to_address: true,
    to_name: address.recipientName,
    to_phone: address.recipientPhone,
    to_address: address.fullAddress,
    to_ward_name: address.wardName,
    to_province_name: address.provinceName,
    payment_type_id: 1,
    required_note: "CHOXEMHANGKHONGTHU",
    service_type_id: order.shipping_quote.serviceTypeId,
    weight: parcel.weight,
    length: parcel.length,
    width: parcel.width,
    height: parcel.height,
    order_value: orderValue,
    insurance_value: Math.min(orderValue, 5_000_000),
    cod_amount:
      order.payment_method === "cod"
        ? Math.round(Number(order.total_amount) * env.USD_TO_VND_RATE)
        : 0,
    ...(order.shipping_quote.serviceTypeId === 5
      ? { items: shipmentItems }
      : {}),
  };
  const result = await ghnRequest("/v2/shipping-order/create", {
    method: "POST",
    body,
  });
  return {
    orderCode: result.order_code,
    expectedDeliveryTime: result.expected_delivery_time || null,
    status: result.status || null,
  };
};

export const cancelShipment = async (orderCode, reasonCode, reason) => {
  const result = await ghnRequest("/v2/switch-status/cancel", {
    method: "POST",
    body: {
      order_codes: [orderCode],
      reason_code: reasonCode,
      ...(reason ? { reason } : {}),
    },
  });
  if (result?.result === false) {
    throw new ApiError(
      httpStatus.CONFLICT,
      result.message || "GHN cannot cancel this shipment at its current status."
    );
  }
  return result;
};

export const trackShipment = async (orderCode) => {
  const result = await ghnRequest(
    `/v2/shipping-order/detail?order_code=${encodeURIComponent(orderCode)}`
  );
  return {
    orderCode: result.order_code,
    status: result.status,
    expectedDeliveryTime: result.expected_delivery_time || null,
  };
};

export const clearCatalogCache = () => {
  catalogCache = undefined;
};
