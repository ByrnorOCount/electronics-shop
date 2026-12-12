import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import CartSummary from "../cart/components/CartSummary";
import Button from "../../components/ui/Button";
import toast from "react-hot-toast";
import Spinner from "../../components/ui/Spinner";
import { useOrderActions } from "./useOrderActions";
import { shippingService, orderService } from "../../api";
import { useAppSelector } from "../../store/hooks";
import { useCartActions } from "../cart/useCartActions";

const deliveryZones = [
  { id: "local", label: "Same city" },
  { id: "nearby", label: "Nearby province" },
  { id: "regional", label: "Other province" },
  { id: "remote", label: "Remote area" },
];

export default function CheckoutPage() {
  const [address, setAddress] = useState({
    recipientName: "",
    recipientPhone: "",
    street: "",
    provinceId: "",
    wardId: "",
  });
  const [provinces, setProvinces] = useState([]);
  const [wards, setWards] = useState([]);
  const [shippingProvider, setShippingProvider] = useState(null);
  const [isAddressLoading, setIsAddressLoading] = useState(true);
  const [isWardsLoading, setIsWardsLoading] = useState(false);
  const [addressError, setAddressError] = useState("");
  const [addressAttempt, setAddressAttempt] = useState(0);
  const [zone, setZone] = useState("local");
  const [shippingQuote, setShippingQuote] = useState(null);
  const [isQuoteLoading, setIsQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState("");
  const [quoteAttempt, setQuoteAttempt] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState("cod"); // 'cod', 'stripe'
  const [otp, setOtp] = useState("");
  const [unavailableItems, setUnavailableItems] = useState([]);
  const cartItems = useAppSelector((state) => state.cart.items);
  const navigate = useNavigate();
  const { removeItem, saveForLater } = useCartActions();

  const {
    createOrder,
    generateOtp: handleGenerateOtp,
    isLoading,
    error,
  } = useOrderActions();

  useEffect(() => {
    let active = true;
    Promise.all([
      shippingService.getProvinces(),
      shippingService.getProvider(),
    ])
      .then(([result, provider]) => {
        if (active) {
          setProvinces(result);
          setShippingProvider(provider);
        }
      })
      .catch((err) => {
        if (active) {
          setAddressError(
            err.response?.data?.message || "Unable to load provinces."
          );
        }
      })
      .finally(() => {
        if (active) setIsAddressLoading(false);
      });

    return () => {
      active = false;
    };
  }, [addressAttempt]);

  useEffect(() => {
    let active = true;
    if (!address.provinceId) {
      setWards([]);
      return () => {
        active = false;
      };
    }

    setWards([]);
    setAddressError("");
    setIsWardsLoading(true);
    shippingService
      .getWardsByProvince(address.provinceId)
      .then((result) => {
        if (active) setWards(result);
      })
      .catch((err) => {
        if (active) {
          setAddressError(
            err.response?.data?.message || "Unable to load wards."
          );
        }
      })
      .finally(() => {
        if (active) setIsWardsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [address.provinceId, addressAttempt]);

  const isAddressComplete = Boolean(
    address.recipientName.trim() &&
      address.recipientPhone.trim() &&
      address.street.trim() &&
      address.provinceId &&
      address.wardId
  );

  useEffect(() => {
    let active = true;
    if (cartItems.length === 0 || !isAddressComplete) {
      setIsQuoteLoading(false);
      setQuoteError("");
      setShippingQuote(null);
      return () => {
        active = false;
      };
    }

    setIsQuoteLoading(true);
    setQuoteError("");
    setShippingQuote(null);
    shippingService
      .getShippingQuote(
        {
          ...address,
          provinceId: Number(address.provinceId),
          wardId: Number(address.wardId),
        },
        zone
      )
      .then((quote) => {
        if (active) setShippingQuote(quote);
      })
      .catch((err) => {
        if (active) {
          setQuoteError(
            err.response?.data?.message || "Unable to calculate shipping."
          );
        }
      })
      .finally(() => {
        if (active) setIsQuoteLoading(false);
      });

    return () => {
      active = false;
    };
  }, [zone, cartItems, quoteAttempt, address, isAddressComplete]);

  useEffect(() => {
    let active = true;
    if (cartItems.length === 0) {
      setUnavailableItems([]);
      return () => {
        active = false;
      };
    }

    orderService
      .preflightCheckout(zone)
      .then((result) => {
        if (active) setUnavailableItems(result.unavailableItems || []);
      })
      .catch((err) => {
        if (!active) return;
        const details = err.response?.data?.details;
        const unavailable = details?.unavailableItems || [];
        setUnavailableItems(unavailable);
        if (details?.allUnavailable) {
          toast.error("All items in your cart are currently unavailable.");
          navigate("/products");
        }
      });

    return () => {
      active = false;
    };
  }, [zone, cartItems, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (unavailableItems.length > 0) {
      toast.error("Resolve unavailable items before placing your order.");
      return;
    }
    if (!isAddressComplete) {
      toast.error("Complete the recipient and delivery address.");
      return;
    }

    if (!shippingQuote || isQuoteLoading) {
      toast.error("Wait for the shipping estimate before placing your order.");
      return;
    }

    if (paymentMethod === "cod" && !otp) {
      toast.error("Please enter the OTP sent to your email.");
      return;
    }

    await createOrder({
      address: {
        ...address,
        provinceId: Number(address.provinceId),
        wardId: Number(address.wardId),
      },
      zone,
      paymentMethod,
      otp,
    });
  };

  return (
    <main className="flex-grow max-w-6xl mx-auto px-4 py-12 w-full">
      <h1 className="text-3xl font-bold mb-6">Checkout</h1>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-2 bg-white p-6 rounded-lg shadow-sm space-y-6"
        >
          {/* Shipping Information */}
          <div>
            <h2 className="text-xl font-semibold mb-4">Shipping Information</h2>
            <label
              htmlFor="recipient-name"
              className="block text-sm font-medium text-gray-700"
            >
              Recipient name
            </label>
            <input
              id="recipient-name"
              value={address.recipientName}
              onChange={(e) =>
                setAddress((current) => ({
                  ...current,
                  recipientName: e.target.value,
                }))
              }
              maxLength={100}
              className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
              autoComplete="name"
              required
            />
            <label
              htmlFor="recipient-phone"
              className="block text-sm font-medium text-gray-700 mt-4"
            >
              Recipient phone
            </label>
            <input
              id="recipient-phone"
              type="tel"
              value={address.recipientPhone}
              onChange={(e) =>
                setAddress((current) => ({
                  ...current,
                  recipientPhone: e.target.value,
                }))
              }
              maxLength={25}
              autoComplete="tel"
              className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
              required
            />
            <label
              htmlFor="province"
              className="block text-sm font-medium text-gray-700 mt-4"
            >
              Province / city
            </label>
            <select
              id="province"
              value={address.provinceId}
              onChange={(e) =>
                setAddress((current) => ({
                  ...current,
                  provinceId: e.target.value,
                  wardId: "",
                }))
              }
              disabled={isAddressLoading || provinces.length === 0}
              className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm disabled:bg-gray-100"
              required
            >
              <option value="">
                {isAddressLoading ? "Loading provinces…" : "Select province / city"}
              </option>
              {provinces.map((province) => (
                <option key={province.id} value={province.id}>
                  {province.name}
                </option>
              ))}
            </select>
            <label
              htmlFor="ward"
              className="block text-sm font-medium text-gray-700 mt-4"
            >
              Ward / commune
            </label>
            <select
              id="ward"
              value={address.wardId}
              onChange={(e) =>
                setAddress((current) => ({ ...current, wardId: e.target.value }))
              }
              disabled={!address.provinceId || isWardsLoading || wards.length === 0}
              className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm disabled:bg-gray-100"
              required
            >
              <option value="">
                {isWardsLoading
                  ? "Loading wards…"
                  : address.provinceId
                    ? "Select ward / commune"
                    : "Select a province first"}
              </option>
              {wards.map((ward) => (
                <option key={ward.id} value={ward.id}>
                  {ward.name}
                </option>
              ))}
            </select>
            <label
              htmlFor="street-address"
              className="block text-sm font-medium text-gray-700 mt-4"
            >
              Street address
            </label>
            <input
              id="street-address"
              value={address.street}
              onChange={(e) =>
                setAddress((current) => ({
                  ...current,
                  street: e.target.value,
                }))
              }
              maxLength={200}
              autoComplete="street-address"
              className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
              placeholder="House number and street"
              required
            />
            {addressError && (
              <div className="mt-2 text-sm text-red-600" role="alert">
                <p>{addressError}</p>
                <button
                  type="button"
                  onClick={() => setAddressAttempt((attempt) => attempt + 1)}
                  className="underline"
                >
                  Retry loading address data
                </button>
              </div>
            )}
          </div>

          {unavailableItems.length > 0 && (
            <div className="border border-amber-300 bg-amber-50 rounded-md p-4">
              <h2 className="text-lg font-semibold text-amber-900">
                Some items need your attention
              </h2>
              <p className="text-sm text-amber-800 mb-3">
                Available items remain in your cart. Resolve these items before continuing.
              </p>
              <div className="space-y-3">
                {unavailableItems.map((unavailable) => {
                  const cartItem = cartItems.find(
                    (item) => item.id === unavailable.productId
                  );
                  return (
                    <div
                      key={unavailable.productId}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                    >
                      <div>
                        <strong>{unavailable.name}</strong>
                        <span className="block text-amber-800">
                          {unavailable.status === "out_of_stock"
                            ? "Out of stock"
                            : `Only ${unavailable.availableQuantity} available; ${unavailable.requestedQuantity} requested`}
                        </span>
                      </div>
                      {cartItem && (
                        <div className="flex gap-3">
                          {cartItem.cartItemId && (
                            <button
                              type="button"
                              onClick={() => saveForLater(cartItem)}
                              className="text-indigo-700 underline"
                            >
                              Move to wishlist
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => removeItem(cartItem)}
                            className="text-red-700 underline"
                          >
                            Remove
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {shippingProvider === "local" && (
          <div>
            <label
              htmlFor="delivery-zone"
              className="block text-sm font-medium text-gray-700"
            >
              Delivery area for local estimate
            </label>
            <select
              id="delivery-zone"
              value={zone}
              onChange={(e) => setZone(e.target.value)}
              className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
            >
              {deliveryZones.map((deliveryZone) => (
                <option key={deliveryZone.id} value={deliveryZone.id}>
                  {deliveryZone.label}
                </option>
              ))}
            </select>
          </div>
          )}
          <div>
            <p className="mt-2 text-sm text-gray-500" aria-live="polite">
              {isQuoteLoading
                ? "Calculating shipping quote…"
                : shippingQuote
                  ? `${shippingQuote.provider === "ghn" ? `GHN ${shippingQuote.serviceName || "carrier quote"}` : "Local simulated estimate"} · ${new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(shippingQuote.shippingFeeVND)} · ${shippingQuote.chargeableWeightKg} kg parcel weight${shippingQuote.provider === "local" ? ". Not a carrier quote." : ". Fee estimate; delivery time is not provided by this quote."}`
                  : quoteError}
            </p>
            {quoteError && (
              <button
                type="button"
                onClick={() => setQuoteAttempt((attempt) => attempt + 1)}
                className="mt-1 text-sm text-indigo-600 underline"
              >
                Try again
              </button>
            )}
          </div>

          {/* Payment Method */}
          <div>
            <h2 className="text-xl font-semibold mb-4">Payment Method</h2>
            <div className="space-y-2">
              {["cod", "stripe"].map((method) => (
                <label
                  key={method}
                  className="flex items-center gap-3 p-3 border rounded-md has-[:checked]:bg-indigo-50 has-[:checked]:border-indigo-500"
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value={method}
                    checked={paymentMethod === method}
                    onChange={() => setPaymentMethod(method)}
                    className="h-4 w-4 text-indigo-600 border-gray-300 focus:ring-indigo-500"
                  />
                  <span className="font-medium capitalize">
                    {method === "cod" ? "Cash on Delivery" : method}
                  </span>
                </label>
              ))}
            </div>
          </div>

          {/* Conditional UI for COD */}
          {paymentMethod === "cod" && (
            <div className="border-t pt-6">
              <h3 className="text-lg font-medium">Verify Your Order</h3>
              <p className="text-sm text-gray-500 mb-4">
                For security, we need to verify your purchase. Please generate
                and enter the One-Time Password (OTP) sent to your email.
              </p>
              <div className="flex items-end gap-4">
                <div className="flex-grow">
                  <label
                    htmlFor="otp"
                    className="block text-sm font-medium text-gray-700"
                  >
                    OTP
                  </label>
                  <input
                    type="text"
                    id="otp"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    className="mt-1 block w-full rounded-md border-gray-300 shadow-sm"
                    placeholder="6-digit code"
                  />
                </div>
                <Button
                  type="button"
                  onClick={handleGenerateOtp}
                  disabled={isLoading}
                >
                  {isLoading ? (
                    <div className="flex items-center justify-center gap-2">
                      <Spinner size={4} className="text-white" />
                      <span>Sending...</span>
                    </div>
                  ) : (
                    "Get OTP"
                  )}
                </Button>
              </div>
            </div>
          )}

          {/* Error Messages */}
          {error && (
            <p className="text-red-500 text-sm">
              {error.response?.data?.message || error.message}
            </p>
          )}

          <Button
            type="submit"
            className="w-full"
            disabled={isLoading || isQuoteLoading || !shippingQuote}
          >
            {isLoading ? (
              <div className="flex items-center justify-center gap-2">
                <Spinner size={4} className="text-white" />
                <span>Processing...</span>
              </div>
            ) : paymentMethod === "cod" ? (
              "Place Order"
            ) : (
              "Proceed to Payment"
            )}
          </Button>
        </form>

        <div className="lg:col-span-1">
          <CartSummary
            shippingFee={shippingQuote ? shippingQuote.shippingFeeUSD : null}
            shippingLabel={
              shippingQuote
                ? `$${shippingQuote.shippingFeeUSD.toFixed(2)}`
                : isQuoteLoading
                  ? "Calculating…"
                  : quoteError
                    ? "Unavailable"
                    : undefined
            }
          />
        </div>
      </div>
    </main>
  );
}
