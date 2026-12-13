import React, { useEffect, useState, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAppDispatch } from "../../store/hooks";
import { clearCart } from "../cart/cartSlice";
import { orderService } from "../../api";
import toast from "react-hot-toast";
import Spinner from "../../components/ui/Spinner";
import logger from "../../utils/logger";

/**
 * This page is the landing spot after a successful Stripe payment.
 * It waits for the backend webhook to create the order, then redirects
 * to the order confirmation page.
 */
export default function CheckoutSuccessPage() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const [searchParams] = useSearchParams();
  const [status, setStatus] = useState("waiting");
  const [reconciliation, setReconciliation] = useState(null);
  const [diagnostics, setDiagnostics] = useState(null);
  const sessionId = searchParams.get("session_id");
  const attempts = useRef(0);
  const maxAttempts = 15;

  useEffect(() => {
    if (!sessionId) {
      toast.error("No payment session found. Redirecting to home.");
      navigate("/");
      return;
    }

    let active = true;
    let timeoutId;
    attempts.current = 0;
    setStatus("waiting");
    setReconciliation(null);

    const findOrder = async () => {
      attempts.current += 1;
      logger.info(`Searching for order... Attempt ${attempts.current}`);

      try {
        const result = await orderService.getOrderBySessionId(sessionId);
        if (!active) return;
        setDiagnostics(result?.diagnostics || null);
        if (result?.state === "confirmed" && result.order) {
          dispatch(clearCart());
          toast.success("Payment successful! Your order has been confirmed.");
          navigate("/order-confirmation", {
            state: { order: result.order },
            replace: true,
          });
          return;
        }
        if (result?.state === "reconciliation_required") {
          setStatus("reconciliation");
          setReconciliation(result.reconciliation);
          return;
        }
      } catch (error) {
        logger.warn("Order not found yet, will retry.", error);
      }

      if (!active) return;
      if (attempts.current >= maxAttempts) {
        setStatus("delayed");
        return;
      }
      timeoutId = setTimeout(findOrder, 2000);
    };

    findOrder();

    return () => {
      active = false;
      clearTimeout(timeoutId);
    };
  }, [sessionId, navigate, dispatch]);

  if (status === "reconciliation") {
    return (
      <main className="flex-grow flex flex-col items-center justify-center text-center px-4">
        <h1 className="text-2xl font-semibold">Payment Received - Reconciliation Needed</h1>
        <p className="text-gray-600 mt-3 max-w-xl">
          Your payment succeeded, but we could not create the order because stock changed.
          Do not pay again. Our support team has been notified.
        </p>
        {reconciliation?.unavailableItems?.length > 0 && (
          <p className="text-sm text-gray-500 mt-2">
            {reconciliation.unavailableItems.length} item(s) need stock reconciliation.
          </p>
        )}
        <div className="mt-5 flex gap-3">
          <button className="px-4 py-2 rounded bg-blue-600 text-white" onClick={() => navigate("/support")}>
            Contact support
          </button>
          <button className="px-4 py-2 rounded border" onClick={() => navigate("/orders")}>
            View order history
          </button>
        </div>
        <p className="text-xs text-gray-500 mt-4">Stripe session: {sessionId}</p>
      </main>
    );
  }

  if (status === "delayed") {
    return (
      <main className="flex-grow flex flex-col items-center justify-center text-center px-4">
        <h1 className="text-2xl font-semibold">Payment Confirmation is Delayed</h1>
        <p className="text-gray-600 mt-3 max-w-xl">
          Stripe returned you to the shop, but order confirmation has not arrived.
          Your cart is still retained. Check order history or contact support
          before retrying checkout.
        </p>
        <section className="mt-4 max-w-xl rounded border p-4 text-left text-sm">
          <h2 className="font-semibold">Checkout diagnostics</h2>
          {diagnostics?.tracked ? (
            <>
              {diagnostics.paymentStatus === "paid" &&
                diagnostics.webhookStatus !== "order_created" && (
                  <p className="font-semibold text-amber-700">
                    Stripe confirms payment, but the webhook has not created
                    your order yet. Do not pay again.
                  </p>
                )}
              <p>Stripe session status: {diagnostics.stripeStatus || "unknown"}</p>
              <p>Stripe payment status: {diagnostics.paymentStatus || "unknown"}</p>
              {diagnostics.stripeRefreshStatus === "unavailable" && (
                <p>Could not verify the current session status with Stripe.</p>
              )}
              <p>Webhook status: {diagnostics.webhookStatus}</p>
              {diagnostics.lastEventType && (
                <p>Last event: {diagnostics.lastEventType}</p>
              )}
              {diagnostics.events?.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {diagnostics.events.map((event) => (
                    <li key={event.eventId}>
                      {event.type}: {event.status} (delivery {event.deliveryCount})
                      {event.failureCode ? ` - ${event.failureCode}` : ""}
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <p>
              This app has no checkout or webhook record for this session. It
              may predate local Stripe diagnostics; support should check the
              Stripe Dashboard and backend logs.
            </p>
          )}
        </section>
        <div className="mt-5 flex gap-3">
          <button className="px-4 py-2 rounded bg-blue-600 text-white" onClick={() => navigate("/orders")}>
            Check order history
          </button>
          <button className="px-4 py-2 rounded border" onClick={() => navigate("/support")}>
            Contact support
          </button>
        </div>
        <p className="text-xs text-gray-500 mt-4">Stripe session: {sessionId}</p>
      </main>
    );
  }

  return (
    <main className="flex-grow flex flex-col items-center justify-center text-center px-4">
      <Spinner size={12} />
      <h1 className="text-2xl font-semibold mt-4">Processing Your Order...</h1>
      <p className="text-gray-600 mt-2">
        Thank you for your payment! Please wait a moment while we confirm your
        order.
      </p>
    </main>
  );
}
