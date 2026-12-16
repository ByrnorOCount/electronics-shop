import Stripe from "stripe";
import * as orderService from "./order.service.js";
import httpStatus from "http-status";
import ApiResponse from "../../core/utils/ApiResponse.js";
import logger from "../../config/logger.js";
import env from "../../config/env.js";

// TODO: Add additional payment methods beside Stripe in the future

/**
 * Generate and send an OTP for checkout verification.
 * @route POST /api/orders/generate-otp
 * @access Private
 */
export const generateCheckoutOtp = async (req, res) => {
  try {
    await orderService.generateAndSendOtp(req.user);
    res
      .status(httpStatus.OK)
      .json(
        new ApiResponse(
          httpStatus.OK,
          null,
          "An OTP has been sent to your email."
        )
      );
  } catch (error) {
    next(error);
  }
};

/**
 * Create a payment session for online payments (Stripe).
 * @route POST /api/orders/create-payment-session
 * @access Private
 */
export const createPaymentSession = async (req, res, next) => {
  // 'stripe'
  const { paymentMethod, address, zone, promoCode, pointsToRedeem } = req.body;
  const userId = req.user.id;

  try {
    const paymentData = await orderService.createOnlinePaymentSession(
      paymentMethod,
      userId,
      address,
      zone,
      promoCode,
      pointsToRedeem
    );
    res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, paymentData));
  } catch (error) {
    next(error);
  }
};

export const preflightCheckout = async (req, res, next) => {
  try {
    const result = await orderService.preflightCheckout(
      req.user.id,
      req.body.zone || "local"
    );
    res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, result));
  } catch (error) {
    next(error);
  }
};

/**
 * Create a new order from the user's cart.
 * @route POST /api/orders (for Cash on Delivery)
 * @access Private
 */
export const createOrder = async (req, res, next) => {
  const { address, paymentMethod, otp, zone, promoCode, pointsToRedeem } = req.body;
  const userId = req.user.id;

  try {
    const finalOrder = await orderService.createCodOrder(
      userId,
      address,
      otp,
      zone,
      promoCode,
      pointsToRedeem
    );
    res
      .status(httpStatus.CREATED)
      .json(
        new ApiResponse(
          httpStatus.CREATED,
          finalOrder,
          "Order created successfully"
        )
      );
  } catch (error) {
    next(error);
  }
};

/**
 * Get all orders for the logged-in user.
 * @route GET /api/orders
 * @access Private
 */
export const getOrders = async (req, res, next) => {
  try {
    const ordersWithItems = await orderService.getOrdersForUser(req.user.id);
    res
      .status(httpStatus.OK)
      .json(new ApiResponse(httpStatus.OK, ordersWithItems));
  } catch (error) {
    next(error);
  }
};

/**
 * Add available items from a previous order to the user's cart.
 * @route POST /api/orders/:orderId/reorder
 * @access Private
 */
export const reorderOrder = async (req, res, next) => {
  try {
    const result = await orderService.reorderItems(
      req.user.id,
      Number(req.params.orderId)
    );
    res
      .status(httpStatus.OK)
      .json(
        new ApiResponse(
          httpStatus.OK,
          result,
          "Available items from the order were added to your cart."
        )
      );
  } catch (error) {
    next(error);
  }
};

/**
 * Get an order by its Stripe session ID.
 * @route GET /api/orders/by-session/:sessionId
 * @access Private
 */
export const getOrderBySessionId = async (req, res, next) => {
  try {
    const { sessionId } = req.params;
    const order = await orderService.getOrderBySessionId(
      sessionId,
      req.user.id
    );
    res
      .status(httpStatus.OK)
      .json(new ApiResponse(httpStatus.OK, order, "Order retrieved."));
  } catch (error) {
    next(error);
  }
};

/**
 * Handles incoming webhooks from payment providers (Stripe).
 * @route POST /api/orders/webhook
 * @access Public (verified by signature/hash)
 */
export const handlePaymentWebhook = async (req, res) => {
  const stripe = new Stripe(env.STRIPE_SECRET_KEY);
  const stripeSignature = req.headers["stripe-signature"];
  if (!stripeSignature) {
    logger.warn("Stripe webhook rejected.", {
      reason: "missing_signature",
      path: req.originalUrl,
    });
    return res.sendStatus(400);
  }

  let event;
  try {
    event = stripe.webhooks.constructEvent(
      req.body,
      stripeSignature,
      env.STRIPE_WEBHOOK_SECRET
    );
  } catch (error) {
    logger.warn("Stripe webhook rejected.", {
      reason: "invalid_signature",
      path: req.originalUrl,
      errorMessage: error.message,
    });
    return res.sendStatus(400);
  }

  let auditRecord;
  try {
    auditRecord = await orderService.recordStripeWebhookEvent(event);
  } catch (error) {
    logger.error("Stripe webhook could not be recorded; returning 500 for retry.", {
      eventId: event.id,
      eventType: event.type,
      errorMessage: error.message,
    });
    return res.status(500).json({ message: "Unable to record Stripe webhook." });
  }

  const stripeObject = event.data?.object || {};
  const sessionId =
    stripeObject.object === "checkout.session" ? stripeObject.id : null;
  const paymentIntentId =
    typeof stripeObject.payment_intent === "string"
      ? stripeObject.payment_intent
      : stripeObject.object === "payment_intent"
        ? stripeObject.id
        : null;
  const logContext = {
    eventId: event.id,
    eventType: event.type,
    sessionId,
    paymentIntentId,
    livemode: Boolean(event.livemode),
    amount:
      stripeObject.amount_total ??
      stripeObject.amount_received ??
      stripeObject.amount ??
      null,
    currency: stripeObject.currency || null,
    paymentStatus: stripeObject.payment_status || null,
    sessionStatus: stripeObject.status || null,
    deliveryCount: auditRecord.delivery_count,
  };
  logger.info("Stripe webhook received and recorded.", logContext);

  if (event.type !== "checkout.session.completed") {
    await orderService.updateStripeWebhookEvent(event.id, {
      status: "ignored",
      processed_at: new Date(),
    });
    logger.info("Stripe webhook acknowledged without order processing.", {
      ...logContext,
      outcome: "ignored_event_type",
    });
    return res.status(200).json({ received: true, ignored: true });
  }

  const session = event.data.object;
  const metadata = session.metadata || {};
  const userId = Number(metadata.userId);
  if (!Number.isInteger(userId) || userId <= 0) {
    await orderService.updateStripeWebhookEvent(event.id, {
      status: "failed",
      failure_code: "invalid_user_metadata",
      failure_message: "Checkout session is missing a valid user ID in metadata.",
      processed_at: new Date(),
    });
    logger.error("Stripe checkout event cannot be associated with a user.", {
      ...logContext,
      outcome: "invalid_user_metadata",
    });
    return res.status(400).json({ message: "Invalid Stripe checkout session metadata." });
  }

  if (session.payment_status !== "paid") {
    await orderService.updateStripeWebhookEvent(event.id, {
      status: "ignored",
      failure_code: "payment_not_paid",
      processed_at: new Date(),
    });
    await orderService.updateStripeCheckoutSession(session.id, {
      stripe_status: session.status,
      payment_status: session.payment_status,
      webhook_status: "payment_not_paid",
      last_event_id: event.id,
      last_event_type: event.type,
      last_event_at: event.created
        ? new Date(event.created * 1000)
        : new Date(),
    });
    logger.warn("Stripe checkout completed event did not have paid status.", {
      ...logContext,
      outcome: "payment_not_paid",
    });
    return res.status(200).json({ received: true, ignored: true });
  }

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

  try {
    const result = await orderService.processStripeCheckoutEvent(
      event.id,
      session,
      shippingAddressDetails,
      shippingQuote
    );

    if (result.status === "failed") {
      await orderService.updateStripeWebhookEvent(event.id, {
        status: "reconciliation_required",
        failure_code: result.failureCode,
        failure_message: result.failureMessage,
        processed_at: new Date(),
      });
      await orderService.updateStripeCheckoutSession(session.id, {
        webhook_status: "reconciliation_required",
        failure_code: result.failureCode,
      });
      logger.error("Paid Stripe session could not create an order.", {
        ...logContext,
        userId,
        failureCode: result.failureCode,
        unavailableItems: result.unavailableItems,
      });
      return res.status(500).json({
        message: "Stripe payment received but order creation requires reconciliation.",
        reconciliationRequired: true,
      });
    }

    if (result.status === "created") {
      await orderService.updateStripeWebhookEvent(event.id, {
        status: "succeeded",
        order_id: result.orderId,
        processed_at: new Date(),
      });
      await orderService.updateStripeCheckoutSession(session.id, {
        stripe_status: session.status,
        payment_status: session.payment_status,
        webhook_status: "order_created",
        order_id: result.orderId,
        failure_code: null,
      });
      try {
        await orderService.sendOrderConfirmationEmailForOrder(result.orderId);
        await orderService.markStripeConfirmationSent(event.id);
        await orderService.updateStripeWebhookEvent(event.id, {
          confirmation_status: "sent",
        });
      } catch (error) {
        await orderService.updateStripeWebhookEvent(event.id, {
          confirmation_status: "failed",
        });
        logger.error("Stripe order created but confirmation email failed.", {
          ...logContext,
          orderId: result.orderId,
          errorMessage: error.message,
        });
      }
      logger.info(`Order #${result.orderId} created successfully via Stripe.`, {
        ...logContext,
        userId,
        orderId: result.orderId,
      });
    } else {
      await orderService.updateStripeWebhookEvent(event.id, {
        status: "duplicate",
        order_id: result.orderId,
        processed_at: new Date(),
      });
      await orderService.updateStripeCheckoutSession(session.id, {
        stripe_status: session.status,
        payment_status: session.payment_status,
        webhook_status: "order_created",
        order_id: result.orderId,
        failure_code: null,
      });
      logger.info("Ignored duplicate Stripe checkout event.", {
        ...logContext,
        orderId: result.orderId,
        outcome: "duplicate",
      });
    }

    return res.status(200).json({ received: true, duplicate: result.status === "duplicate" });
  } catch (error) {
    logger.error("Unexpected Stripe webhook processing failure.", {
      ...logContext,
      userId,
      outcome: "processing_error",
      errorMessage: error.message,
    });
    try {
      await orderService.updateStripeWebhookEvent(event.id, {
        status: "failed",
        failure_code: "webhook_processing_error",
        failure_message: error.message,
        processed_at: new Date(),
      });
      await orderService.updateStripeCheckoutSession(session.id, {
        webhook_status: "failed",
        failure_code: "webhook_processing_error",
      });
    } catch (auditError) {
      logger.error("Could not persist Stripe webhook failure status.", {
        ...logContext,
        errorMessage: auditError.message,
      });
    }
    return res.status(500).json({ message: "Error processing Stripe webhook." });
  }
};
