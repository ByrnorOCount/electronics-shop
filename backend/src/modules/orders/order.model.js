import db from "../../config/db.js";
import * as cartModel from "../cart/cart.model.js";
import * as productModel from "../products/product.model.js";
import { createOrderFromCart } from "../../core/integrations/payment.service.js";
import ApiError from "../../core/utils/ApiError.js";
import httpStatus from "http-status";

/**
 * Updates a user's record with an OTP hash and expiration.
 * @param {number} userId - The ID of the user.
 * @param {string} otpHash - The hashed OTP.
 * @returns {Promise<void>}
 */
export const saveOtpForUser = (userId, otpHash) => {
  return db("users")
    .where({ id: userId })
    .update({
      otp_hash: otpHash,
      otp_expires: db.raw("NOW() + INTERVAL '10 minutes'"),
    });
};

/**
 * Finds a user by their ID.
 * @param {number} userId - The ID of the user.
 * @returns {Promise<object|undefined>} The user object or undefined.
 */
export const findUserById = (userId) => {
  return db("users").where({ id: userId }).first();
};

/**
 * Finds all cart items for a user.
 * @param {number} userId - The ID of the user.
 * @returns {Promise<Array>} An array of cart items.
 */
export const findCartItemsByUserId = (userId) => {
  return db("cart_items").where({ user_id: userId });
};

/**
 * Finds a single order by its ID, including its items.
 * @param {number} orderId - The ID of the order.
 * @returns {Promise<object|undefined>} An order object with its items, or undefined.
 */
export const findOrderByIdWithItems = async (orderId) => {
  const order = await db("orders").where({ id: orderId }).first();

  if (!order) {
    return undefined;
  }

  const items = await db("order_items")
    .join("products", "order_items.product_id", "products.id")
    .where("order_items.order_id", orderId)
    .select("order_items.*", "products.name", "products.image_url");

  const statusHistory = await db("order_status_history")
    .where({ order_id: orderId })
    .orderBy("created_at", "asc")
    .orderBy("id", "asc");

  return {
    ...order,
    items,
    statusHistory,
  };
};
/**
 * Finds all orders for a user, including their items.
 * @param {number} userId - The ID of the user.
 * @returns {Promise<Array>} An array of order objects with their items.
 */
export const findOrdersByUserIdWithItems = async (userId) => {
  const orders = await db("orders")
    .where({ user_id: userId })
    .orderBy("created_at", "desc");

  if (orders.length === 0) {
    return [];
  }

  const orderIds = orders.map((o) => o.id);
  const items = await db("order_items")
    .join("products", "order_items.product_id", "products.id")
    .whereIn("order_items.order_id", orderIds)
    .select("order_items.*", "products.name", "products.image_url");

  const statusHistory = await db("order_status_history")
    .whereIn("order_id", orderIds)
    .orderBy("created_at", "asc")
    .orderBy("id", "asc");

  return orders.map((order) => ({
    ...order,
    items: items.filter((item) => item.order_id === order.id),
    statusHistory: statusHistory.filter(
      (entry) => entry.order_id === order.id
    ),
  }));
};

/**
 * Adds all available items from a previous order to the user's cart.
 * Product rows and cart rows are locked so concurrent cart mutations and
 * live stock limits are respected.
 */
export const reorderItemsInTransaction = (userId, orderId) => {
  return db.transaction(async (trx) => {
    const order = await trx("orders")
      .where({ id: orderId, user_id: userId })
      .forUpdate()
      .first();

    if (!order) {
      throw new ApiError(
        httpStatus.NOT_FOUND,
        "Order not found or you do not have permission to reorder it."
      );
    }

    const orderItems = await trx("order_items")
      .leftJoin("products", "order_items.product_id", "products.id")
      .where("order_items.order_id", orderId)
      .select(
        "order_items.product_id",
        "order_items.quantity",
        "products.name",
        "products.image_url",
        "products.stock"
      );

    if (orderItems.length === 0) {
      return { addedItems: [], unavailableItems: [], cartItems: [] };
    }

    const aggregatedItems = new Map();
    for (const item of orderItems) {
      const quantity = Number(item.quantity) || 0;
      if (quantity <= 0) continue;
      const existing = aggregatedItems.get(item.product_id);
      aggregatedItems.set(item.product_id, {
        productId: item.product_id,
        name: existing?.name || item.name || `Product #${item.product_id}`,
        quantity: (existing?.quantity || 0) + quantity,
      });
    }

    const productIds = [...aggregatedItems.keys()];
    const products = await productModel.findByIdsForUpdate(productIds, trx);
    const productMap = new Map(products.map((product) => [product.id, product]));

    const existingCartItems = await trx("cart_items")
      .where({ user_id: userId })
      .forUpdate();
    const cartMap = new Map(
      existingCartItems.map((item) => [item.product_id, item])
    );

    const addedItems = [];
    const unavailableItems = [];

    for (const item of aggregatedItems.values()) {
      const product = productMap.get(item.productId);
      const availableQuantity = product?.stock ?? 0;
      const existingCartItem = cartMap.get(item.productId);
      const existingQuantity = existingCartItem?.quantity || 0;
      const remainingCapacity = Math.max(0, availableQuantity - existingQuantity);
      const quantityToAdd = Math.min(item.quantity, remainingCapacity);

      if (!product || quantityToAdd <= 0) {
        unavailableItems.push({
          productId: item.productId,
          name: item.name,
          requestedQuantity: item.quantity,
          availableQuantity,
          status: availableQuantity <= 0 ? "out_of_stock" : "insufficient_stock",
        });
        continue;
      }

      let cartItem;
      if (existingCartItem) {
        const finalQuantity = existingQuantity + quantityToAdd;
        [cartItem] = await trx("cart_items")
          .where({ id: existingCartItem.id, user_id: userId })
          .update({ quantity: finalQuantity, updated_at: trx.fn.now() })
          .returning("*");
        existingCartItem.quantity = finalQuantity;
      } else {
        [cartItem] = await trx("cart_items")
          .insert({
            user_id: userId,
            product_id: item.productId,
            quantity: quantityToAdd,
          })
          .returning("*");
        cartMap.set(item.productId, cartItem);
      }

      addedItems.push({
        productId: item.productId,
        name: item.name,
        quantity: quantityToAdd,
      });

      if (quantityToAdd < item.quantity) {
        unavailableItems.push({
          productId: item.productId,
          name: item.name,
          requestedQuantity: item.quantity,
          availableQuantity,
          status: "insufficient_stock",
        });
      }
    }

    const cartItems = await cartModel.findByUserId(userId, trx);
    return { addedItems, unavailableItems, cartItems };
  });
};

/**
 * Clears the OTP fields for a user after successful use.
 * @param {number} userId - The ID of the user.
 */
export const clearUserOtp = (userId) => {
  return db("users")
    .where({ id: userId })
    .update({ otp_hash: null, otp_expires: null });
};

export const preflightCartInTransaction = (userId) => {
  return db.transaction(async (trx) => {
    const cartItems = await cartModel.findByUserId(userId, trx);
    if (cartItems.length === 0) {
      return { cartItems: [], unavailableItems: [], allUnavailable: false };
    }

    const productIds = cartItems.map((item) => item.product_id);
    const products = await productModel.findByIdsForUpdate(productIds, trx);
    const productMap = new Map(products.map((product) => [product.id, product]));
    const unavailableItems = [];

    for (const item of cartItems) {
      const product = productMap.get(item.product_id);
      const availableQuantity = product?.stock ?? 0;
      if (!product || availableQuantity < item.quantity) {
        unavailableItems.push({
          productId: item.product_id,
          name: item.name,
          requestedQuantity: item.quantity,
          availableQuantity,
          status: availableQuantity <= 0 ? "out_of_stock" : "insufficient_stock",
        });
      }
    }

    return {
      cartItems,
      unavailableItems,
      allUnavailable:
        cartItems.length > 0 && unavailableItems.length === cartItems.length,
    };
  });
};

/**
 * Creates an order within a database transaction, ensuring stock is sufficient
 * and decrementing it atomically. This is the primary function for order creation.
 * @param {number} userId
 * @param {string} shippingAddress
 * @param {string} paymentMethod
 * @param {object} [paymentDetails={}]
 * @param {string|null} [deliveryZone]
 * @param {number} [shippingFeeUSD=0]
 * @returns {Promise<object>} The newly created order.
 */
export const createOrderFromCartInTransaction = (
  userId,
  shippingAddress,
  paymentMethod,
  paymentDetails = {},
  deliveryZone = null,
  shippingFeeUSD = 0,
  shippingAddressDetails = null,
  shippingQuote = null,
  checkoutOptions = null
) => {
  return db.transaction(async (trx) => {
    // 1. Get cart items for the user within the transaction.
    const cartItems = await cartModel.findByUserId(userId, trx);
    if (cartItems.length === 0) {
      throw new ApiError(httpStatus.BAD_REQUEST, "Cart is empty.");
    }

    // 2. Get product details and lock rows for update.
    const productIds = cartItems.map((item) => item.product_id);
    const products = await productModel.findByIdsForUpdate(productIds, trx);
    const productMap = new Map(products.map((p) => [p.id, p]));

    // 3. Verify stock.
    for (const item of cartItems) {
      const product = productMap.get(item.product_id);
      if (!product || product.stock < item.quantity) {
        const unavailableItems = cartItems
          .map((cartItem) => {
            const lockedProduct = productMap.get(cartItem.product_id);
            const availableQuantity = lockedProduct?.stock ?? 0;
            if (!lockedProduct || availableQuantity < cartItem.quantity) {
              return {
                productId: cartItem.product_id,
                name: cartItem.name,
                requestedQuantity: cartItem.quantity,
                availableQuantity,
                status: availableQuantity <= 0 ? "out_of_stock" : "insufficient_stock",
              };
            }
            return null;
          })
          .filter(Boolean);
        throw new ApiError(
          httpStatus.CONFLICT,
          "One or more cart items are unavailable.",
          true,
          "",
          {
            unavailableItems,
            allUnavailable: unavailableItems.length === cartItems.length,
          }
        );
      }
    }

    // 4. Delegate to the payment service to create order, items, and update stock.
    // This function contains the logic for creating order records, order items,
    // decrementing stock, and clearing the cart, all within the provided transaction.
    const order = await createOrderFromCart(
      userId,
      shippingAddress,
      paymentMethod,
      paymentDetails,
      deliveryZone,
      shippingFeeUSD,
      trx,
      shippingAddressDetails,
      shippingQuote,
      checkoutOptions
    );

    // The transaction will be committed automatically if no errors are thrown.
    // If any error occurs (e.g., stock issue), the transaction is rolled back.
    return order;
  });
};

/**
 * Processes a Stripe checkout event inside one database transaction.
 * Event/session uniqueness prevents duplicate order, stock, and cart updates.
 */
export const processStripeCheckoutEvent = (
  eventId,
  sessionId,
  userId,
  shippingAddress,
  paymentDetails,
  deliveryZone,
  shippingFeeUSD,
  shippingAddressDetails,
  shippingQuote,
  checkoutOptions
) => {
  return db.transaction(async (trx) => {
    const existingOrder = await trx("orders")
      .where({
        user_id: userId,
        payment_method: "stripe",
      })
      .whereRaw("payment_details->>'sessionId' = ?", [sessionId])
      .first();

    let eventRow = await trx("stripe_payment_events")
      .where((builder) => builder.where({ event_id: eventId }).orWhere({ session_id: sessionId }))
      .forUpdate()
      .first();

    if (existingOrder) {
      if (!eventRow) {
        [eventRow] = await trx("stripe_payment_events")
          .insert({
            event_id: eventId,
            session_id: sessionId,
            user_id: userId,
            order_id: existingOrder.id,
            status: "succeeded",
            attempt_count: 1,
          })
          .returning("*");
      } else {
        await trx("stripe_payment_events")
          .where({ event_id: eventRow.event_id })
          .update({
            status: "succeeded",
            order_id: existingOrder.id,
            failure_code: null,
            failure_message: null,
            unavailable_items: null,
            updated_at: trx.fn.now(),
          });
      }
      return {
        status: "duplicate",
        orderId: existingOrder.id,
        confirmationSent: Boolean(eventRow.confirmation_sent_at),
      };
    }

    if (!eventRow) {
      [eventRow] = await trx("stripe_payment_events")
        .insert({
          event_id: eventId,
          session_id: sessionId,
          user_id: userId,
          status: "processing",
          attempt_count: 1,
        })
        .returning("*");
    } else {
      await trx("stripe_payment_events")
        .where({ event_id: eventRow.event_id })
        .update({
          status: "processing",
          attempt_count: trx.raw("attempt_count + 1"),
          failure_code: null,
          failure_message: null,
          unavailable_items: null,
          updated_at: trx.fn.now(),
        });
    }

    try {
      const cartItems = await cartModel.findByUserId(userId, trx);
      if (cartItems.length === 0) {
        throw new ApiError(httpStatus.BAD_REQUEST, "Cart is empty.");
      }

      const productIds = cartItems.map((item) => item.product_id);
      const products = await productModel.findByIdsForUpdate(productIds, trx);
      const productMap = new Map(products.map((product) => [product.id, product]));

      for (const item of cartItems) {
        const product = productMap.get(item.product_id);
        if (!product || product.stock < item.quantity) {
          const unavailableItems = cartItems
            .map((cartItem) => {
              const lockedProduct = productMap.get(cartItem.product_id);
              const availableQuantity = lockedProduct?.stock ?? 0;
              if (!lockedProduct || availableQuantity < cartItem.quantity) {
                return {
                  productId: cartItem.product_id,
                  name: cartItem.name,
                  requestedQuantity: cartItem.quantity,
                  availableQuantity,
                  status: availableQuantity <= 0 ? "out_of_stock" : "insufficient_stock",
                };
              }
              return null;
            })
            .filter(Boolean);
          throw new ApiError(
            httpStatus.CONFLICT,
            "Paid session cannot be fulfilled because one or more items are unavailable.",
            true,
            "",
            { unavailableItems, allUnavailable: unavailableItems.length === cartItems.length }
          );
        }
      }

      const order = await createOrderFromCart(
        userId,
        shippingAddress,
        "stripe",
        paymentDetails,
        deliveryZone,
        shippingFeeUSD,
        trx,
        shippingAddressDetails,
        shippingQuote,
        checkoutOptions
      );

      await trx("stripe_payment_events")
        .where({ event_id: eventRow.event_id })
        .update({
          status: "succeeded",
          order_id: order.id,
          failure_code: null,
          failure_message: null,
          unavailable_items: null,
          updated_at: trx.fn.now(),
        });

      return {
        status: "created",
        orderId: order.id,
        confirmationSent: false,
      };
    } catch (error) {
      const unavailableItems = error.details?.unavailableItems || null;
      const failureCode =
        error.statusCode === httpStatus.CONFLICT ? "stock_conflict" : "order_creation_failed";
      const failureMessage = error.message || "Unknown Stripe order creation failure";

      await trx("stripe_payment_events")
        .where({ event_id: eventRow.event_id })
        .update({
          status: "failed",
          failure_code: failureCode,
          failure_message: failureMessage,
          unavailable_items: unavailableItems ? JSON.stringify(unavailableItems) : null,
          updated_at: trx.fn.now(),
        });

      if (failureCode === "stock_conflict") {
        await trx("notifications").insert({
          user_id: userId,
          message: `Payment received for Stripe session ${sessionId}, but the order could not be fulfilled because stock changed. Support is reviewing it.`,
          link: "/support",
        });

        const administrators = await trx("users")
          .whereIn("role", ["admin", "staff"])
          .select("id");
        if (administrators.length > 0) {
          await trx("notifications").insert(
            administrators.map((administrator) => ({
              user_id: administrator.id,
              message: `Stripe stock conflict for paid session ${sessionId} (user ${userId}). Manual reconciliation required.`,
              link: "/staff/orders",
            }))
          );
        }
      }

      return {
        status: "failed",
        failureCode,
        failureMessage,
        unavailableItems,
      };
    }
  });
};

export const findStripeEventBySessionId = (sessionId) => {
  return db("stripe_payment_events").where({ session_id: sessionId }).first();
};

export const trackStripeCheckoutSession = (session) => {
  const userId = Number(session.metadata?.userId);
  return db("stripe_checkout_sessions").insert({
    session_id: session.id,
    user_id: userId,
    stripe_status: session.status,
    payment_status: session.payment_status,
    amount_total: session.amount_total,
    currency: session.currency,
  });
};

export const recordStripeWebhookEvent = async (event) => {
  const object = event.data?.object || {};
  const isCheckoutObject =
    object.object === "checkout.session" ||
    (typeof object.id === "string" && object.id.startsWith("cs_"));
  const isPaymentIntentObject =
    object.object === "payment_intent" ||
    (typeof object.id === "string" && object.id.startsWith("pi_"));
  const sessionId = isCheckoutObject ? object.id : null;
  const userId = Number(object.metadata?.userId);
  const safeUserId = Number.isInteger(userId) && userId > 0 ? userId : null;
  const paymentIntentId =
    typeof object.payment_intent === "string"
      ? object.payment_intent
      : isPaymentIntentObject
        ? object.id
        : null;
  const rawCreated = event.created;
  const parsedCreated =
    typeof rawCreated === "number" && Number.isFinite(rawCreated)
      ? new Date(rawCreated * 1000)
      : null;
  const amountTotal =
    typeof object.amount_total === "number"
      ? object.amount_total
      : typeof object.amount_received === "number"
        ? object.amount_received
        : typeof object.amount === "number"
          ? object.amount
          : null;

  return db.transaction(async (trx) => {
    const user = safeUserId
      ? await trx("users").where({ id: safeUserId }).first("id")
      : null;
    const auditUserId = user?.id || null;
    const [record] = await trx("stripe_webhook_events")
      .insert({
        event_id: event.id,
        event_type: event.type,
        session_id: sessionId,
        payment_intent_id: paymentIntentId,
        user_id: auditUserId,
        livemode: Boolean(event.livemode),
        amount_total: amountTotal,
        currency: object.currency || null,
        stripe_created_at: parsedCreated,
        status: "received",
        delivery_count: 1,
        last_received_at: trx.fn.now(),
        updated_at: trx.fn.now(),
      })
      .onConflict("event_id")
      .merge({
        status: "received",
        failure_code: null,
        failure_message: null,
        delivery_count: trx.raw(
          '"stripe_webhook_events"."delivery_count" + 1'
        ),
        last_received_at: trx.fn.now(),
        updated_at: trx.fn.now(),
      })
      .returning("*");

    if (sessionId && auditUserId) {
      await trx("stripe_checkout_sessions")
        .insert({
          session_id: sessionId,
          user_id: auditUserId,
          stripe_status: object.status || null,
          payment_status: object.payment_status || null,
          payment_intent_id: paymentIntentId,
          amount_total: amountTotal,
          currency: object.currency || null,
          webhook_status: "received",
          last_stripe_checked_at: trx.fn.now(),
          last_event_id: event.id,
          last_event_type: event.type,
          last_event_at: event.created
            ? new Date(event.created * 1000)
            : trx.fn.now(),
        })
        .onConflict("session_id")
        .merge({
          stripe_status: object.status || null,
          payment_status: object.payment_status || null,
          payment_intent_id: paymentIntentId,
          amount_total: amountTotal,
          currency: object.currency || null,
          webhook_status: "received",
          last_stripe_checked_at: trx.fn.now(),
          last_event_id: event.id,
          last_event_type: event.type,
          last_event_at: event.created
            ? new Date(event.created * 1000)
            : trx.fn.now(),
          updated_at: trx.fn.now(),
        });
    }

    return record;
  });
};

export const updateStripeWebhookEvent = (eventId, update) => {
  return db("stripe_webhook_events")
    .where({ event_id: eventId })
    .update({ ...update, updated_at: db.fn.now() });
};

export const updateStripeCheckoutSession = (sessionId, update) => {
  return db("stripe_checkout_sessions")
    .where({ session_id: sessionId })
    .update({ ...update, updated_at: db.fn.now() });
};

export const getStripeCheckoutDiagnostics = async (sessionId, userId) => {
  const session = await db("stripe_checkout_sessions")
    .where({ session_id: sessionId, user_id: userId })
    .first();
  if (!session) {
    return { tracked: false, session: null, events: [] };
  }

  const query = db("stripe_webhook_events")
    .where((builder) => {
      builder.where({ session_id: sessionId });
      if (session.payment_intent_id) {
        builder.orWhere({ payment_intent_id: session.payment_intent_id });
      }
    })
    .orderBy("stripe_created_at", "desc")
    .select(
      "event_id",
      "event_type",
      "status",
      "failure_code",
      "delivery_count",
      "last_received_at",
      "processed_at",
      "order_id",
      "confirmation_status"
    );

  const events = await query;
  return { tracked: true, session, events };
};

export const markStripeConfirmationSent = (eventId) => {
  return db("stripe_payment_events")
    .where({ event_id: eventId })
    .update({ confirmation_sent_at: db.fn.now(), updated_at: db.fn.now() });
};

/**
 * Finds an order by the Stripe session ID stored in payment_details.
 * @param {string} sessionId The Stripe checkout session ID.
 * @param {number} userId The ID of the user.
 * @returns {Promise<object|undefined>} The order object or undefined.
 */
export const findOrderBySessionId = (sessionId, userId) => {
  return db("orders")
    .where({
      user_id: userId,
      payment_method: "stripe",
    })
    .whereRaw("payment_details->>'sessionId' = ?", [sessionId])
    .first();
};

export const updateShippingDetails = async (orderId, update) => {
  const [order] = await db("orders")
    .where({ id: orderId })
    .update(update)
    .returning("*");
  return order;
};
