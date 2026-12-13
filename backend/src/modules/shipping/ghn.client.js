import httpStatus from "http-status";
import env from "../../config/env.js";
import logger from "../../config/logger.js";
import ApiError from "../../core/utils/ApiError.js";

const getApiBaseUrl = () =>
  env.GHN_API_URL.replace(/\/+$/, "").replace(
    /\/v2\/shipping-order\/create$/,
    ""
  );

export const ghnRequest = async (path, { method = "GET", body } = {}) => {
  if (!env.GHN_API_TOKEN || !env.GHN_SHOP_ID) {
    throw new ApiError(
      httpStatus.SERVICE_UNAVAILABLE,
      "GHN shipping is not configured. Set GHN_API_TOKEN and GHN_SHOP_ID."
    );
  }

  let response;
  try {
    response = await fetch(`${getApiBaseUrl()}${path}`, {
      method,
      headers: {
        Token: env.GHN_API_TOKEN,
        ShopId: String(env.GHN_SHOP_ID),
        "Content-Type": "application/json",
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(15000),
    });
  } catch (error) {
    logger.error("GHN request failed before receiving a response", {
      component: "shipping",
      provider: "ghn",
      path,
      error: error.message,
    });
    throw new ApiError(
      httpStatus.BAD_GATEWAY,
      "GHN shipping service could not be reached."
    );
  }

  let payload;
  try {
    payload = await response.json();
  } catch (error) {
    logger.error("GHN returned a non-JSON response", {
      component: "shipping",
      provider: "ghn",
      path,
      status: response.status,
      error: error.message,
    });
    throw new ApiError(
      httpStatus.BAD_GATEWAY,
      "GHN returned an invalid response."
    );
  }

  if (!response.ok || Number(payload.code) !== 200) {
    const expectedAddressError =
      payload.code_message === "WARD_IS_INVALID" ||
      payload.code_message === "SEND_WARD_IS_INVALID";
    if (!expectedAddressError) {
      logger.warn("GHN rejected a shipping request", {
        component: "shipping",
        provider: "ghn",
        path,
        status: response.status,
        providerCode: payload.code,
        providerError: payload.code_message,
      });
    }
    if (
      payload.code_message === "WARD_IS_INVALID" ||
      payload.code_message === "SEND_WARD_IS_INVALID"
    ) {
      throw new ApiError(
        httpStatus.UNPROCESSABLE_ENTITY,
        payload.code_message === "SEND_WARD_IS_INVALID"
          ? "GHN could not validate the configured pickup address."
          : "GHN could not validate the selected delivery address."
      );
    }
    throw new ApiError(
      httpStatus.BAD_GATEWAY,
      "GHN could not process the shipping request."
    );
  }

  return payload.data;
};
