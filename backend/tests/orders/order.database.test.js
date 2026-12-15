import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import db from "../../src/config/db.js";
import {
  getStripeCheckoutDiagnostics,
  recordStripeWebhookEvent,
  reorderItemsInTransaction,
  trackStripeCheckoutSession,
  updateStripeWebhookEvent,
} from "../../src/modules/orders/order.model.js";
import { updateOrderStatus } from "../../src/modules/staff/staff.model.js";
import {
  createOrderInTransaction,
  processStripeCheckoutEvent,
} from "../../src/modules/orders/order.service.js";

describe("order transactions with PostgreSQL", () => {
  const createdUserIds = [];
  const stripeSessionIds = [];
  const stripeEventIds = [];
  let productId;
  let userId;

  beforeAll(() => {
    expect(db.client.config.connection.database).toBe("electronics_shop_test");
  });

  beforeEach(async () => {
    const [user] = await db("users")
      .insert({
        first_name: "Integration",
        last_name: "Test",
        email: `integration-${Date.now()}-${Math.random()}@example.test`,
        password_hash: "not-used-by-this-test",
        role: "customer",
        is_verified: true,
      })
      .returning(["id"]);
    userId = user.id;
    createdUserIds.push(userId);

    const [product] = await db("products")
      .insert({
        name: `Integration Order Product ${userId}`,
        description: "Product created for order transaction tests",
        price: 25.5,
        stock: 4,
      })
      .returning(["id"]);
    productId = product.id;
  });

  afterEach(async () => {
    if (stripeEventIds.length > 0) {
      await db("stripe_webhook_events")
        .whereIn("event_id", stripeEventIds)
        .del();
      stripeEventIds.length = 0;
    }
    if (stripeSessionIds.length > 0) {
      await db("stripe_checkout_sessions")
        .whereIn("session_id", stripeSessionIds)
        .del();
      stripeSessionIds.length = 0;
    }
    if (createdUserIds.length > 0) {
      await db("users").whereIn("id", createdUserIds).del();
      createdUserIds.length = 0;
    }
    if (productId) {
      await db("products").where({ id: productId }).del();
      productId = undefined;
    }
  });

  afterAll(async () => {
    await db.destroy();
  });

  it("creates an order, decrements stock, clears the cart, and records a notification", async () => {
    await db("cart_items").insert({
      user_id: userId,
      product_id: productId,
      quantity: 2,
    });

    const order = await createOrderInTransaction(
      userId,
      "123 Test Street",
      "cod",
      {},
      "nearby",
      1.12
    );

    const orderItems = await db("order_items").where({ order_id: order.id });
    const remainingStock = await db("products")
      .where({ id: productId })
      .first("stock");
    const remainingCartItems = await db("cart_items").where({ user_id: userId });
    const notification = await db("notifications")
      .where({ user_id: userId })
      .first();

    expect(Number(order.total_amount)).toBe(52.12);
    expect(Number(order.shipping_fee)).toBe(1.12);
    expect(order.delivery_zone).toBe("nearby");
    expect(orderItems).toHaveLength(1);
    expect(Number(orderItems[0].price)).toBe(25.5);
    expect(orderItems[0].quantity).toBe(2);
    expect(remainingStock.stock).toBe(2);
    expect(remainingCartItems).toHaveLength(0);
    expect(notification.message).toContain(`order #${order.id}`);
    const statusHistory = await db("order_status_history")
      .where({ order_id: order.id })
      .orderBy("id", "asc");
    expect(statusHistory).toHaveLength(1);
    expect(statusHistory[0].status).toBe("Pending");
  });

  it("records each staff order status change for the customer timeline", async () => {
    await db("cart_items").insert({
      user_id: userId,
      product_id: productId,
      quantity: 1,
    });
    const order = await createOrderInTransaction(
      userId,
      "123 Timeline Street",
      "cod"
    );

    await updateOrderStatus(order.id, "Processing");
    await updateOrderStatus(order.id, "Shipped");
    await updateOrderStatus(order.id, "Shipped");
    await updateOrderStatus(order.id, "Delivered");

    const statusHistory = await db("order_status_history")
      .where({ order_id: order.id })
      .orderBy("created_at", "asc")
      .orderBy("id", "asc");

    expect(statusHistory.map((entry) => entry.status)).toEqual([
      "Pending",
      "Processing",
      "Shipped",
      "Delivered",
    ]);
  });

  it("rolls back when cart quantity exceeds stock and keeps the cart intact", async () => {
    await db("products").where({ id: productId }).update({ stock: 1 });
    await db("cart_items").insert({
      user_id: userId,
      product_id: productId,
      quantity: 2,
    });

    await expect(
      createOrderInTransaction(userId, "123 Test Street", "cod")
    ).rejects.toMatchObject({ statusCode: 409 });

    const orders = await db("orders").where({ user_id: userId });
    const remainingStock = await db("products")
      .where({ id: productId })
      .first("stock");
    const remainingCartItems = await db("cart_items").where({ user_id: userId });

    expect(orders).toHaveLength(0);
    expect(remainingStock.stock).toBe(1);
    expect(remainingCartItems).toHaveLength(1);
  });

  it("reorders available items and reports out-of-stock items", async () => {
    await db("products").where({ id: productId }).update({ stock: 3 });
    const [order] = await db("orders")
      .insert({
        user_id: userId,
        total_amount: 51,
        status: "Delivered",
        shipping_address: "123 Test Street",
      })
      .returning(["id"]);
    await db("order_items").insert({
      order_id: order.id,
      product_id: productId,
      quantity: 2,
      price: 25.5,
    });

    const result = await reorderItemsInTransaction(userId, order.id);

    expect(result.addedItems).toHaveLength(1);
    expect(result.addedItems[0]).toMatchObject({
      productId,
      quantity: 2,
    });
    expect(result.unavailableItems).toHaveLength(0);
    expect(result.cartItems).toHaveLength(1);
    expect(result.cartItems[0].quantity).toBe(2);

    await db("products").where({ id: productId }).update({ stock: 0 });
    const unavailableResult = await reorderItemsInTransaction(userId, order.id);

    expect(unavailableResult.addedItems).toHaveLength(0);
    expect(unavailableResult.unavailableItems).toHaveLength(1);
    expect(unavailableResult.unavailableItems[0]).toMatchObject({
      productId,
      requestedQuantity: 2,
      availableQuantity: 0,
      status: "out_of_stock",
    });
  });

  it("reorders only remaining stock when the cart already contains some quantity", async () => {
    await db("products").where({ id: productId }).update({ stock: 3 });
    await db("cart_items").insert({
      user_id: userId,
      product_id: productId,
      quantity: 2,
    });
    const [order] = await db("orders")
      .insert({
        user_id: userId,
        total_amount: 25.5,
        status: "Delivered",
        shipping_address: "123 Test Street",
      })
      .returning(["id"]);
    await db("order_items").insert({
      order_id: order.id,
      product_id: productId,
      quantity: 3,
      price: 25.5,
    });

    const result = await reorderItemsInTransaction(userId, order.id);

    expect(result.addedItems[0].quantity).toBe(1);
    expect(result.unavailableItems[0]).toMatchObject({
      productId,
      requestedQuantity: 3,
      availableQuantity: 3,
      status: "insufficient_stock",
    });
    expect(result.cartItems[0].quantity).toBe(3);
  });

  it("rejects reordering an order owned by another user", async () => {
    const [order] = await db("orders")
      .insert({
        user_id: userId,
        total_amount: 25.5,
        status: "Delivered",
        shipping_address: "123 Test Street",
      })
      .returning(["id"]);

    await expect(
      reorderItemsInTransaction(userId + 999999, order.id)
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it("creates one Stripe order for duplicate event deliveries", async () => {
    await db("cart_items").insert({
      user_id: userId,
      product_id: productId,
      quantity: 1,
    });

    const session = {
      id: `cs_test_duplicate_${Date.now()}`,
      payment_intent: `pi_test_duplicate_${Date.now()}`,
      metadata: {
        userId: String(userId),
        shippingAddress: "123 Stripe Street",
        shippingZone: "nearby",
        shippingFeeUSD: "1.25",
        shippingProvider: "local",
      },
    };
    const shippingAddressDetails = {
      fullAddress: "123 Stripe Street",
      recipientName: "Stripe Customer",
      recipientPhone: "0900000000",
      street: "123 Stripe Street",
      provinceId: 1000001,
      provinceName: "Test Province",
      wardId: 1003580,
      wardName: "Test Ward",
    };
    const shippingQuote = {
      provider: "local",
      shippingFeeUSD: 1.25,
      shippingFeeVND: 30000,
      parcel: {},
    };

    const first = await processStripeCheckoutEvent(
      `evt_duplicate_${Date.now()}`,
      session,
      shippingAddressDetails,
      shippingQuote
    );
    const duplicate = await processStripeCheckoutEvent(
      `evt_duplicate_${Date.now()}`,
      session,
      shippingAddressDetails,
      shippingQuote
    );

    const orders = await db("orders")
      .where({ user_id: userId, payment_method: "stripe" })
      .whereRaw("payment_details->>'sessionId' = ?", [session.id]);
    const eventRows = await db("stripe_payment_events").where({
      session_id: session.id,
    });
    const remainingCartItems = await db("cart_items").where({ user_id: userId });

    expect(first.status).toBe("created");
    expect(duplicate.status).toBe("duplicate");
    expect(orders).toHaveLength(1);
    expect(eventRows).toHaveLength(1);
    expect(eventRows[0].status).toBe("succeeded");
    expect(remainingCartItems).toHaveLength(0);
  });

  it("records Stripe event deliveries and exposes session-correlated diagnostics", async () => {
    const sessionId = `cs_test_audit_${Date.now()}`;
    const paymentIntentId = `pi_test_audit_${Date.now()}`;
    const eventId = `evt_audit_${Date.now()}`;
    const paymentIntentEventId = `evt_pi_audit_${Date.now()}`;
    stripeSessionIds.push(sessionId);
    stripeEventIds.push(eventId, paymentIntentEventId);
    await trackStripeCheckoutSession({
      id: sessionId,
      metadata: { userId: String(userId) },
      status: "open",
      payment_status: "unpaid",
      amount_total: 5300,
      currency: "usd",
    });

    const checkoutEvent = {
      id: eventId,
      type: "checkout.session.completed",
      created: Math.floor(Date.now() / 1000),
      livemode: false,
      data: {
        object: {
          object: "checkout.session",
          id: sessionId,
          metadata: { userId: String(userId) },
          status: "complete",
          payment_status: "paid",
          payment_intent: paymentIntentId,
          amount_total: 5300,
          currency: "usd",
        },
      },
    };
    const paymentIntentEvent = {
      id: paymentIntentEventId,
      type: "payment_intent.succeeded",
      created: Math.floor(Date.now() / 1000),
      livemode: false,
      data: {
        object: {
          object: "payment_intent",
          id: paymentIntentId,
          amount_received: 5300,
          currency: "usd",
        },
      },
    };

    await recordStripeWebhookEvent(checkoutEvent);
    await updateStripeWebhookEvent(eventId, {
      status: "succeeded",
      processed_at: new Date(),
    });
    await recordStripeWebhookEvent(checkoutEvent);
    await updateStripeWebhookEvent(eventId, {
      status: "succeeded",
      processed_at: new Date(),
    });
    await recordStripeWebhookEvent(paymentIntentEvent);

    const diagnostics = await getStripeCheckoutDiagnostics(sessionId, userId);
    const checkoutAudit = diagnostics.events.find(
      (event) => event.event_id === eventId
    );

    expect(diagnostics.tracked).toBe(true);
    expect(diagnostics.session.payment_status).toBe("paid");
    expect(diagnostics.session.payment_intent_id).toBe(paymentIntentId);
    expect(checkoutAudit).toMatchObject({
      event_type: "checkout.session.completed",
      status: "succeeded",
      delivery_count: 2,
    });
    expect(diagnostics.events.map((event) => event.event_type)).toContain(
      "payment_intent.succeeded"
    );
  });

  it("records a Stripe stock conflict, rolls back, and retries after stock is reconciled", async () => {
    await db("products").where({ id: productId }).update({ stock: 1 });
    await db("cart_items").insert({
      user_id: userId,
      product_id: productId,
      quantity: 2,
    });

    const session = {
      id: `cs_test_reconcile_${Date.now()}`,
      payment_intent: `pi_test_reconcile_${Date.now()}`,
      metadata: {
        userId: String(userId),
        shippingAddress: "123 Reconcile Street",
        shippingZone: "local",
        shippingFeeUSD: "1.00",
        shippingProvider: "local",
      },
    };
    const first = await processStripeCheckoutEvent(
      `evt_reconcile_${Date.now()}`,
      session,
      null,
      { provider: "local", shippingFeeUSD: 1, shippingFeeVND: 24000, parcel: {} }
    );

    const failedEvent = await db("stripe_payment_events")
      .where({ session_id: session.id })
      .first();
    const ordersAfterFailure = await db("orders")
      .whereRaw("payment_details->>'sessionId' = ?", [session.id]);
    const cartAfterFailure = await db("cart_items").where({ user_id: userId });

    expect(first.status).toBe("failed");
    expect(first.failureCode).toBe("stock_conflict");
    expect(failedEvent.status).toBe("failed");
    expect(ordersAfterFailure).toHaveLength(0);
    expect(cartAfterFailure).toHaveLength(1);

    await db("products").where({ id: productId }).update({ stock: 2 });
    const retry = await processStripeCheckoutEvent(
      `evt_reconcile_${Date.now()}`,
      session,
      null,
      { provider: "local", shippingFeeUSD: 1, shippingFeeVND: 24000, parcel: {} }
    );
    const ordersAfterRetry = await db("orders")
      .whereRaw("payment_details->>'sessionId' = ?", [session.id]);
    const remainingStock = await db("products")
      .where({ id: productId })
      .first("stock");

    expect(retry.status).toBe("created");
    expect(ordersAfterRetry).toHaveLength(1);
    expect(remainingStock.stock).toBe(0);
  });

  it("prevents two simultaneous checkouts from overselling the same product", async () => {
    await db("products").where({ id: productId }).update({ stock: 1 });
    const [secondUser] = await db("users")
      .insert({
        first_name: "Concurrent",
        last_name: "Customer",
        email: `integration-concurrent-${Date.now()}-${Math.random()}@example.test`,
        password_hash: "not-used-by-this-test",
        role: "customer",
        is_verified: true,
      })
      .returning(["id"]);
    createdUserIds.push(secondUser.id);

    await db("cart_items").insert([
      { user_id: userId, product_id: productId, quantity: 1 },
      { user_id: secondUser.id, product_id: productId, quantity: 1 },
    ]);

    const results = await Promise.allSettled([
      createOrderInTransaction(userId, "First Test Street", "cod"),
      createOrderInTransaction(secondUser.id, "Second Test Street", "cod"),
    ]);

    const successfulOrders = results.filter(
      (result) => result.status === "fulfilled"
    );
    const rejectedOrders = results.filter(
      (result) => result.status === "rejected"
    );
    const remainingStock = await db("products")
      .where({ id: productId })
      .first("stock");
    const orders = await db("orders").whereIn("user_id", [
      userId,
      secondUser.id,
    ]);
    const remainingCartItems = await db("cart_items").whereIn("user_id", [
      userId,
      secondUser.id,
    ]);

    expect(successfulOrders).toHaveLength(1);
    expect(rejectedOrders).toHaveLength(1);
    expect(rejectedOrders[0].reason.statusCode).toBe(409);
    expect(remainingStock.stock).toBe(0);
    expect(orders).toHaveLength(1);
    expect(remainingCartItems).toHaveLength(1);
  });

  it("preflights mixed-stock carts with structured unavailable items", async () => {
    const [availableProduct] = await db("products")
      .insert({
        name: `Available Product ${userId}`,
        price: 10,
        stock: 2,
      })
      .returning(["id"]);
    await db("cart_items").insert([
      { user_id: userId, product_id: productId, quantity: 2 },
      { user_id: userId, product_id: availableProduct.id, quantity: 1 },
    ]);
    await db("products").where({ id: productId }).update({ stock: 1 });

    const { preflightCartInTransaction } =
      await import("../../src/modules/orders/order.model.js");
    const preflight = await preflightCartInTransaction(userId);

    expect(preflight.unavailableItems).toEqual([
      expect.objectContaining({
        productId,
        requestedQuantity: 2,
        availableQuantity: 1,
        status: "insufficient_stock",
      }),
    ]);
    expect(preflight.allUnavailable).toBe(false);
  });

  it("rejects negative stock and cart quantities at the database constraint level", async () => {
    await expect(
      db("products").where({ id: productId }).update({ stock: -1 })
    ).rejects.toBeTruthy();
    await expect(
      db("cart_items").insert({
        user_id: userId,
        product_id: productId,
        quantity: 0,
      })
    ).rejects.toBeTruthy();
  });
});
