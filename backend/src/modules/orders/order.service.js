import crypto from "crypto";
import bcrypt from "bcrypt";
import httpStatus from "http-status";
import Stripe from "stripe";
import * as orderModel from "./order.model.js";
import * as productModel from "../products/product.model.js";
import * as cartModel from "../cart/cart.model.js";
import * as shippingService from "../shipping/shipping.service.js";
import {
  sendOrderConfirmationEmail,
  sendOtpEmail,
} from "../../core/integrations/email.service.js";
import logger from "../../config/logger.js";
import ApiError from "../../core/utils/ApiError.js";
import env from "../../config/env.js";
import * as promotionService from "../promotions/promotion.service.js";

const stripe = new Stripe(env.STRIPE_SECRET_KEY);
const stripeSessionCache = new Map();

/**
 * Generate and send an OTP for checkout verification.
 * @param {object} user - The authenticated user object.
 */
export const generateAndSendOtp = async (user) => {
  let otp;
  // In development, use a fixed OTP for easier testing/automation
  if (env.NODE_ENV === "development") {
    otp = "123456";
  } else {
    otp = crypto.randomInt(100000, 999999).toString();
  }
  const otpHash = await bcrypt.hash(otp, 10);
  await orderModel.saveOtpForUser(user.id, otpHash);
  await sendOtpEmail(user, otp);
};

/**
 * Creates a Stripe checkout session.
 * @param {Array} cartItems - The items in the user's cart.
 * @param {number} userId - The ID of the user.
 * @returns {Promise<object>} An object containing the session URL.
 */
const createStripeSession = async (
  cartItems,
  userId,
  shippingAddress,
  shippingQuote,
  checkoutOptions = null
) => {
  // --- Preliminary Stock Check ---
  // This provides a better UX by failing early if something is out of stock.
  // The real atomic check happens in the webhook after payment.
  const productIds = cartItems.map((item) => item.product_id);
  const products = await productModel.find({ id: productIds });
  const productMap = new Map(products.map((p) => [p.id, p]));

  for (const item of cartItems) {
    const product = productMap.get(item.product_id);
    if (!product || product.stock < item.quantity) {
      logger.warn("Preliminary stock check failed for Stripe session.", {
        productId: item.product_id,
        requested: item.quantity,
      });
      throw new ApiError(
        httpStatus.CONFLICT,
        `Sorry, '${item.name}' is out of stock or has insufficient quantity.`
      );
    }
  }
  // --- End of Preliminary Stock Check ---

  let discountOptions = [];
  if (checkoutOptions?.discountAmount > 0) {
    const coupon = await stripe.coupons.create({
      ...(checkoutOptions.discountType === "percent"
        ? { percent_off: Number(checkoutOptions.discountPercent || 10) }
        : {
            amount_off: Math.round(
              checkoutOptions.discountAmount * 100
            ),
            currency: "usd",
          }),
      duration: "once",
      metadata: { source: "electronics-shop-campaign" },
    });
    discountOptions = [{ coupon: coupon.id }];
  }
  if (checkoutOptions?.loyaltyDiscount > 0) {
    const pointsCoupon = await stripe.coupons.create({
      amount_off: Math.round(checkoutOptions.loyaltyDiscount * 100),
      currency: "usd",
      duration: "once",
      metadata: { source: "electronics-shop-loyalty" },
    });
    discountOptions.push({ coupon: pointsCoupon.id });
  }

  const session = await stripe.checkout.sessions.create({
    payment_method_types: ["card"],
    line_items: [
      ...cartItems.map((item) => ({
        price_data: {
          currency: "usd",
          product_data: { name: item.name },
          unit_amount: Math.round(item.price * 100),
        },
        quantity: item.quantity,
      })),
      {
        price_data: {
          currency: "usd",
          product_data: {
          name:
            shippingQuote.provider === "ghn"
              ? `GHN shipping - ${shippingQuote.serviceName}`
              : `Simulated shipping - ${shippingQuote.zoneName}`,
          },
          unit_amount: Math.round(shippingQuote.shippingFeeUSD * 100),
        },
        quantity: 1,
      },
    ],
    mode: "payment",
    discounts: discountOptions,
    success_url: `${env.FRONTEND_URL}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${env.FRONTEND_URL}/checkout`,
    metadata: {
      userId: String(userId),
      shippingAddress: shippingAddress.fullAddress,
      shippingRecipientName: shippingAddress.recipientName,
      shippingRecipientPhone: shippingAddress.recipientPhone,
      shippingStreet: shippingAddress.street,
      shippingProvinceId: String(shippingAddress.provinceId),
      shippingProvinceName: shippingAddress.provinceName,
      shippingWardId: String(shippingAddress.wardId),
      shippingWardName: shippingAddress.wardName,
      shippingProvider: shippingQuote.provider,
      shippingZone: shippingQuote.zone || "",
      shippingFeeUSD: String(shippingQuote.shippingFeeUSD),
      shippingFeeVND: String(shippingQuote.shippingFeeVND),
      shippingServiceTypeId: String(shippingQuote.serviceTypeId || ""),
      shippingServiceName: shippingQuote.serviceName || "",
      shippingParcelWeight: String(shippingQuote.parcel?.weight || 0),
      shippingParcelLength: String(shippingQuote.parcel?.length || 0),
      shippingParcelWidth: String(shippingQuote.parcel?.width || 0),
      shippingParcelHeight: String(shippingQuote.parcel?.height || 0),
      campaignId: String(checkoutOptions?.campaignId || ""),
      discountAmount: String(checkoutOptions?.discountAmount || 0),
      pointsToRedeem: String(checkoutOptions?.pointsToRedeem || 0),
      pointsReward: String(checkoutOptions?.pointsReward || 0),
      loyaltyDiscount: String(checkoutOptions?.loyaltyDiscount || 0),
    },
  });
  await orderModel.trackStripeCheckoutSession(session);
  return { url: session.url };
};

const paymentStrategies = {
  stripe: createStripeSession,
};

/**
 * Create a payment session for online payments (e.g., Stripe).
 * @param {string} paymentMethod - 'stripe'.
 * @param {number} userId
 * @param {string} shippingAddress
 * @param {string} zone
 * @returns {Promise<object>}
 */
export const createOnlinePaymentSession = async (
  paymentMethod,
  userId,
  address,
  zone = "local",
  promoCode,
  pointsToRedeem = 0
) => {
  const preflight = await orderModel.preflightCartInTransaction(userId);
  if (preflight.cartItems.length === 0) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      "Cannot create payment with an empty cart."
    );
  }
  if (preflight.unavailableItems.length > 0) {
    throw new ApiError(
      httpStatus.CONFLICT,
      "One or more cart items are unavailable.",
      true,
      "",
      {
        unavailableItems: preflight.unavailableItems,
        allUnavailable: preflight.allUnavailable,
      }
    );
  }
  const cartItems = preflight.cartItems;

  const paymentHandler = paymentStrategies[paymentMethod];
  if (!paymentHandler) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      "Invalid online payment method specified."
    );
  }

  const shippingQuote = await shippingService.getCartShippingFee(
    userId,
    address,
    zone
  );
  const checkoutOptions = await promotionService.validateCheckoutOptions(
    userId,
    promoCode,
    pointsToRedeem,
    cartItems
  );
  const paymentData = await paymentHandler(
    cartItems,
    userId,
    shippingQuote.address,
    shippingQuote,
    checkoutOptions
  );
  return { ...paymentData, paymentMethod };
};

/**
 * Create a new Cash on Delivery (COD) order.
 * @param {number} userId
 * @param {string} shippingAddress
 * @param {string} otp
 * @returns {Promise<object>}
 */
export const createCodOrder = async (
  userId,
  address,
  otp,
  zone = "local",
  promoCode,
  pointsToRedeem = 0
) => {
  const user = await orderModel.findUserById(userId);
  const isOtpValid =
    user.otp_hash && (await bcrypt.compare(otp, user.otp_hash));
  const isOtpExpired = new Date() > new Date(user.otp_expires);

  if (!isOtpValid || isOtpExpired) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Invalid or expired OTP.");
  }

  const preflight = await orderModel.preflightCartInTransaction(userId);
  if (preflight.cartItems.length === 0) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Cannot create order with an empty cart.");
  }
  if (preflight.unavailableItems.length > 0) {
    throw new ApiError(
      httpStatus.CONFLICT,
      "One or more cart items are unavailable.",
      true,
      "",
      {
        unavailableItems: preflight.unavailableItems,
        allUnavailable: preflight.allUnavailable,
      }
    );
  }

  const shippingQuote = await shippingService.getCartShippingFee(
    userId,
    address,
    zone
  );
  const checkoutOptions = await promotionService.validateCheckoutOptions(
    userId,
    promoCode,
    pointsToRedeem,
    preflight.cartItems
  );
  const newOrder = await orderModel.createOrderFromCartInTransaction(
    userId,
    shippingQuote.address.fullAddress,
    "cod",
    {},
    zone,
    shippingQuote.shippingFeeUSD,
    shippingQuote.address,
    shippingQuote,
    checkoutOptions
  );

  await orderModel.clearUserOtp(userId);

  const finalOrder = await orderModel.findOrderByIdWithItems(newOrder.id);
  return finalOrder;
};

/**
 * Creates an order within a database transaction, ensuring stock is sufficient
 * and decrementing it atomically.
 * @param {number} userId
 * @param {string} shippingAddress
 * @param {string} paymentMethod
 * @param {object} [paymentDetails={}]
 * @returns {Promise<object>} The newly created order.
 */
export const createOrderInTransaction = (
  userId,
  shippingAddress,
  paymentMethod,
  paymentDetails = {},
  zone = "local",
  shippingFeeUSD = 0,
  shippingAddressDetails = null,
  shippingQuote = null
) => {
  // Simply delegate to the model, which now handles the transaction.
  return orderModel.createOrderFromCartInTransaction(
    userId,
    shippingAddress,
    paymentMethod,
    paymentDetails,
    zone,
    shippingFeeUSD,
    shippingAddressDetails,
    shippingQuote
  );
};

export const processStripeCheckoutEvent = (
  eventId,
  session,
  shippingAddressDetails,
  shippingQuote
) => {
  const metadata = session.metadata || {};
  const userId = Number(metadata.userId);
  const shippingAddress =
    shippingAddressDetails?.fullAddress || metadata.shippingAddress;
  const checkoutOptions = {
    campaignId: metadata.campaignId ? Number(metadata.campaignId) : null,
    discountAmount: Number(metadata.discountAmount || 0),
    pointsToRedeem: Number(metadata.pointsToRedeem || 0),
    pointsReward: Number(metadata.pointsReward || 0),
    loyaltyDiscount: Number(metadata.loyaltyDiscount || 0),
  };

  return orderModel.processStripeCheckoutEvent(
    eventId,
    session.id,
    userId,
    shippingAddress,
    {
      transactionId: session.payment_intent,
      sessionId: session.id,
    },
    metadata.shippingZone || null,
    Number(metadata.shippingFeeUSD || 0),
    shippingAddressDetails,
    shippingQuote,
    checkoutOptions
  );
};

export const markStripeConfirmationSent = (eventId) => {
  return orderModel.markStripeConfirmationSent(eventId);
};

const refreshStripeCheckoutSession = async (sessionId, userId, sessionRow) => {
  if (sessionRow.webhook_status !== "not_received") {
    return { session: sessionRow, refreshStatus: "not_needed", stripeSession: null };
  }

  const lastCheckedAt = sessionRow.last_stripe_checked_at
    ? new Date(sessionRow.last_stripe_checked_at).getTime()
    : 0;
  if (Date.now() - lastCheckedAt < 15_000) {
    return {
      session: sessionRow,
      refreshStatus: "cached",
      stripeSession: stripeSessionCache.get(sessionId) || null,
    };
  }

  try {
    const stripeSession = await stripe.checkout.sessions.retrieve(sessionId);
    if (Number(stripeSession.metadata?.userId) !== userId) {
      logger.error("Stripe session metadata user does not match local checkout owner.", {
        sessionId,
        userId,
      });
      return { session: sessionRow, refreshStatus: "owner_mismatch", stripeSession: null };
    }

    const updatedSession = {
      ...sessionRow,
      stripe_status: stripeSession.status || null,
      payment_status: stripeSession.payment_status || null,
      payment_intent_id:
        typeof stripeSession.payment_intent === "string"
          ? stripeSession.payment_intent
          : stripeSession.payment_intent?.id || null,
      amount_total: stripeSession.amount_total,
      currency: stripeSession.currency || null,
      last_stripe_checked_at: new Date(),
    };
    await orderModel.updateStripeCheckoutSession(sessionId, {
      stripe_status: updatedSession.stripe_status,
      payment_status: updatedSession.payment_status,
      payment_intent_id: updatedSession.payment_intent_id,
      amount_total: updatedSession.amount_total,
      currency: updatedSession.currency,
      last_stripe_checked_at: updatedSession.last_stripe_checked_at,
    });
    stripeSessionCache.set(sessionId, stripeSession);
    return { session: updatedSession, refreshStatus: "refreshed", stripeSession };
  } catch (error) {
    logger.warn("Could not refresh Stripe checkout session status.", {
      sessionId,
      userId,
      errorType: error.type || error.name,
      errorMessage: error.message,
    });
    return { session: sessionRow, refreshStatus: "unavailable", stripeSession: null };
  }
};

export const recordStripeWebhookEvent = (event) => {
  return orderModel.recordStripeWebhookEvent(event);
};

export const updateStripeWebhookEvent = (eventId, update) => {
  return orderModel.updateStripeWebhookEvent(eventId, update);
};

export const updateStripeCheckoutSession = (sessionId, update) => {
  return orderModel.updateStripeCheckoutSession(sessionId, update);
};

export const reconcilePaidStripeSession = async (
  sessionId,
  userId,
  stripeSession
) => {
  if (!stripeSession || stripeSession.payment_status !== "paid") {
    return null;
  }
  if (Number(stripeSession.metadata?.userId) !== userId) {
    logger.error("Refusing Stripe reconciliation because session owner differs.", {
      sessionId,
      userId,
    });
    return null;
  }

  const metadata = stripeSession.metadata || {};
  const shippingAddressDetails = metadata.shippingRecipientName
    ? {
        recipientName: metadata.shippingRecipientName,
        recipientPhone: metadata.shippingRecipientPhone,
        street: metadata.shippingStreet,
        provinceId: Number(metadata.shippingProvinceId),
        provinceName: metadata.shippingProvinceName,
        wardId: Number(metadata.shippingWardId),
        wardName: metadata.shippingWardName,
        fullAddress: metadata.shippingAddress,
        isNewAddress: true,
      }
    : null;
  const shippingFeeUSD = Number(metadata.shippingFeeUSD || 0);
  const shippingQuote = {
    provider: metadata.shippingProvider || "local",
    shippingFeeUSD,
    shippingFeeVND: Number(metadata.shippingFeeVND || 0),
    serviceTypeId: Number(metadata.shippingServiceTypeId) || null,
    serviceName: metadata.shippingServiceName || null,
    parcel: {
      weight: Number(metadata.shippingParcelWeight) || 0,
      length: Number(metadata.shippingParcelLength) || 0,
      width: Number(metadata.shippingParcelWidth) || 0,
      height: Number(metadata.shippingParcelHeight) || 0,
    },
  };

  const syntheticEventId = `evt_reconcile_${sessionId}`;
  const result = await orderModel.processStripeCheckoutEvent(
    syntheticEventId,
    sessionId,
    userId,
    shippingAddressDetails?.fullAddress || metadata.shippingAddress,
    {
      transactionId:
        typeof stripeSession.payment_intent === "string"
          ? stripeSession.payment_intent
          : stripeSession.payment_intent?.id || null,
      sessionId,
    },
    metadata.shippingZone || null,
    shippingFeeUSD,
    shippingAddressDetails,
    shippingQuote
  );

  if (result.status === "created") {
    await orderModel.updateStripeCheckoutSession(sessionId, {
      stripe_status: "complete",
      payment_status: "paid",
      webhook_status: "order_created",
      order_id: result.orderId,
      failure_code: null,
    });
    try {
      await sendOrderConfirmationEmailForOrder(result.orderId);
      await orderModel.markStripeConfirmationSent(syntheticEventId);
    } catch (error) {
      logger.error("Reconciled Stripe order created but confirmation email failed.", {
        sessionId,
        orderId: result.orderId,
        errorMessage: error.message,
      });
    }
  } else if (result.status === "failed") {
    await orderModel.updateStripeCheckoutSession(sessionId, {
      webhook_status: "reconciliation_required",
      failure_code: result.failureCode,
    });
  } else if (result.status === "duplicate") {
    await orderModel.updateStripeCheckoutSession(sessionId, {
      stripe_status: "complete",
      payment_status: "paid",
      webhook_status: "order_created",
      order_id: result.orderId,
      failure_code: null,
    });
  }

  return result;
};

/**
 * Get all orders for a user.
 * @param {number} userId
 * @returns {Promise<Array>}
 */
export const getOrdersForUser = (userId) => {
  return orderModel.findOrdersByUserIdWithItems(userId);
};

export const reorderItems = (userId, orderId) => {
  return orderModel.reorderItemsInTransaction(userId, orderId);
};

export const preflightCheckout = async (userId) => {
  const preflight = await orderModel.preflightCartInTransaction(userId);
  if (preflight.cartItems.length === 0) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Cannot preflight an empty cart.");
  }

  const result = {
    unavailableItems: preflight.unavailableItems,
    allUnavailable: preflight.allUnavailable,
  };
  if (preflight.unavailableItems.length > 0) {
    throw new ApiError(
      httpStatus.CONFLICT,
      "One or more cart items are unavailable.",
      true,
      "",
      result
    );
  }
  return result;
};

/**
 * Fetches a newly created order and sends a confirmation email.
 * This is typically called after a successful payment webhook.
 * @param {number} orderId - The ID of the order to confirm.
 */
export const sendOrderConfirmationEmailForOrder = async (orderId) => {
  const orderWithDetails = await orderModel.findOrderByIdWithItems(orderId);
  if (!orderWithDetails) {
    throw new Error(
      `Order with ID ${orderId} not found for email confirmation.`
    );
  }

  const user = await orderModel.findUserById(orderWithDetails.user_id);
  if (!user) {
    throw new Error(`User for order ID ${orderId} not found.`);
  }

  await sendOrderConfirmationEmail(user, orderWithDetails);
};

/**
 * Finds an order by its Stripe session ID for a specific user.
 * @param {string} sessionId The Stripe checkout session ID.
 * @param {number} userId The ID of the user who owns the order.
 * @returns {Promise<object|null>} The order object or null if not found.
 */
export const getOrderBySessionId = async (sessionId, userId) => {
  const diagnostics = await orderModel.getStripeCheckoutDiagnostics(
    sessionId,
    userId
  );
  let sessionDetails = diagnostics.session;
  let stripeRefreshStatus = diagnostics.tracked ? "not_needed" : "untracked";
  let stripeSession = null;
  if (diagnostics.tracked) {
    const refreshed = await refreshStripeCheckoutSession(
      sessionId,
      userId,
      diagnostics.session
    );
    sessionDetails = refreshed.session;
    stripeRefreshStatus = refreshed.refreshStatus;
    stripeSession = refreshed.stripeSession;
  }
  const publicDiagnostics = {
    tracked: diagnostics.tracked,
    stripeStatus: sessionDetails?.stripe_status || null,
    paymentStatus: sessionDetails?.payment_status || null,
    stripeRefreshStatus,
    lastStripeCheckedAt: sessionDetails?.last_stripe_checked_at || null,
    webhookStatus: sessionDetails?.webhook_status || "not_received",
    lastEventType: sessionDetails?.last_event_type || null,
    lastEventAt: sessionDetails?.last_event_at || null,
    events: diagnostics.events.map((event) => ({
      eventId: event.event_id,
      type: event.event_type,
      status: event.status,
      failureCode: event.failure_code,
      deliveryCount: event.delivery_count,
      lastReceivedAt: event.last_received_at,
      processedAt: event.processed_at,
      orderId: event.order_id,
      confirmationStatus: event.confirmation_status,
    })),
  };

  const order = await orderModel.findOrderBySessionId(sessionId, userId);
  if (order) {
    return {
      state: "confirmed",
      order: await orderModel.findOrderByIdWithItems(order.id),
      diagnostics: publicDiagnostics,
    };
  }

  if (sessionDetails?.payment_status === "paid" && stripeSession) {
    const reconciliation = await reconcilePaidStripeSession(
      sessionId,
      userId,
      stripeSession
    );
    if (reconciliation?.status === "created") {
      const reconciledOrder =
        await orderModel.findOrderBySessionId(sessionId, userId);
      if (reconciledOrder) {
        publicDiagnostics.webhookStatus = "order_created";
        return {
          state: "confirmed",
          order: await orderModel.findOrderByIdWithItems(reconciledOrder.id),
          diagnostics: publicDiagnostics,
        };
      }
    }
  }

  const event = await orderModel.findStripeEventBySessionId(sessionId);
  if (event?.status === "failed") {
    return {
      state: "reconciliation_required",
      reconciliation: {
        sessionId,
        failureCode: event.failure_code,
        failureMessage: event.failure_message,
        unavailableItems: event.unavailable_items || [],
      },
      diagnostics: publicDiagnostics,
    };
  }

  return {
    state: "waiting",
    reconciliation: null,
    diagnostics: publicDiagnostics,
  };
};
