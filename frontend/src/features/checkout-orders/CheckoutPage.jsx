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
  const [shippingAddress, setShippingAddress] = useState("");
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
    if (cartItems.length === 0) {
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
      .getShippingQuote(zone)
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
  }, [zone, cartItems, quoteAttempt]);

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
    if (!shippingAddress) {
      toast.error("Shipping address is required.");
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
      shippingAddress,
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
              htmlFor="address"
              className="block text-sm font-medium text-gray-700"
            >
              Shipping Address
            </label>
            <textarea
              id="address"
              name="address"
              rows="4"
              value={shippingAddress}
              onChange={(e) => setShippingAddress(e.target.value)}
              className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
              placeholder="12 Nguyen Trai Street, District 1, Ho Chi Minh City"
              required
            />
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

          <div>
            <label
              htmlFor="delivery-zone"
              className="block text-sm font-medium text-gray-700"
            >
              Delivery area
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
            <p className="mt-2 text-sm text-gray-500" aria-live="polite">
              {isQuoteLoading
                ? "Calculating local shipping estimate…"
                : shippingQuote
                  ? `${shippingQuote.estimatedDelivery} · ${shippingQuote.chargeableWeightKg} kg chargeable weight. Simulated estimate, not a carrier quote.`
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
