import React from "react";
import ItemList from "../../../components/ui/ItemList";

const lifecycleSteps = [
  "Pending",
  "Processing",
  "Shipped",
  "Delivered",
];

const statusLabel = (status) => {
  if (!status) return "";
  const labels = {
    pending: "Pending",
    processing: "Processing",
    shipped: "Shipped",
    delivered: "Delivered",
    cancelled: "Cancelled",
  };
  return labels[String(status).toLowerCase()] || String(status);
};

function OrderStatusTimeline({ order }) {
  const history = order.statusHistory || [];
  const currentStatus = statusLabel(order.status);
  const cancelled = currentStatus.toLowerCase() === "cancelled";

  if (cancelled) {
    const cancellation = [...history]
      .reverse()
      .find((entry) => statusLabel(entry.status).toLowerCase() === "cancelled");

    return (
      <div className="mt-6 mb-6" aria-label="Order status timeline">
        <h3 className="text-sm font-semibold mb-3">Order Status</h3>
        <div className="flex items-center gap-3 text-sm text-red-700">
          <span className="w-3 h-3 rounded-full bg-red-600" />
          <span className="font-medium">Cancelled</span>
          {cancellation && (
            <span className="text-gray-500">
              {new Date(cancellation.created_at).toLocaleString()}
            </span>
          )}
        </div>
      </div>
    );
  }

  const reachedStatuses = new Set(
    history.map((entry) => statusLabel(entry.status).toLowerCase())
  );
  const currentIndex = lifecycleSteps.findIndex(
    (step) => step.toLowerCase() === currentStatus.toLowerCase()
  );

  return (
    <div className="mt-6 mb-6" aria-label="Order status timeline">
      <h3 className="text-sm font-semibold mb-3">Order Status</h3>
      <ol className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {lifecycleSteps.map((step, index) => {
          const key = step.toLowerCase();
          const reached =
            reachedStatuses.has(key) ||
            (currentIndex >= 0 && index <= currentIndex);
          const entry = [...history]
            .reverse()
            .find((item) => statusLabel(item.status).toLowerCase() === key);

          return (
            <li key={step} className="flex items-start gap-2 text-sm">
              <span
                className={`mt-1 h-3 w-3 shrink-0 rounded-full ${
                  reached ? "bg-green-600" : "bg-gray-300"
                }`}
              />
              <div>
                <p className={reached ? "font-medium text-gray-900" : "text-gray-500"}>
                  {step}
                </p>
                {entry && (
                  <p className="text-xs text-gray-500">
                    {new Date(entry.created_at).toLocaleString()}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/**
 * Displays a summary of a completed order.
 * @param {object} props
 * @param {object} props.order - A past order object.
 */
export default function OrderDetails({ order }) {
  const items = order.items.map((item) => ({
    ...item,
    id: item.product_id,
    qty: item.quantity,
    img: item.image_url,
  }));

  const paymentMethodDisplay = {
    cod: "Cash on Delivery",
    stripe: "Stripe (Online)",
  };

  return (
    <div className="bg-white p-6 rounded-lg shadow-sm">
      <h2 className="text-xl font-semibold mb-4">Order Summary</h2>

      <OrderStatusTimeline order={order} />

      <ItemList items={items} />

      {/* Order Details */}
      <div className="space-y-2">
        <div className="text-sm">
          <p className="font-semibold">Shipping Address:</p>
          <p className="text-gray-600">{order.shipping_address}</p>
          {order.shipping_address_details?.recipientName && (
            <p className="text-gray-600">
              {order.shipping_address_details.recipientName} ·{" "}
              {order.shipping_address_details.recipientPhone}
            </p>
          )}
        </div>
        <div className="text-sm">
          <p className="font-semibold">Payment Method:</p>
          <p className="text-gray-600">
            {paymentMethodDisplay[order.payment_method] || order.payment_method}
          </p>
        </div>
        <div className="text-sm">
          <p className="font-semibold">Order Placed:</p>
          <p className="text-gray-600">
            {new Date(order.created_at).toLocaleString()}
          </p>
        </div>
      </div>

      <div className="flex justify-between text-sm mt-4">
        <span>
          Shipping {order.shipping_provider === "ghn" ? "(GHN estimate)" : "(local estimate)"}
        </span>
        <span>${Number(order.shipping_fee || 0).toFixed(2)}</span>
      </div>
      {order.ghn_order_code && (
        <div className="text-sm mt-2">
          <span className="font-semibold">GHN tracking:</span>{" "}
          <span>{order.ghn_order_code}</span>
          {order.ghn_status && (
            <span className="text-gray-600"> · {order.ghn_status}</span>
          )}
        </div>
      )}

      {/* Total */}
      <div className="flex justify-between font-bold text-lg my-4 pt-4 border-t">
        <span>Order Total</span>
        <span>${Number(order.total_amount).toFixed(2)}</span>
      </div>
    </div>
  );
}
