import db from "../../config/db.js";
import { createNotification } from "../../modules/notifications/notification.service.js";
import logger from "../../config/logger.js";
import ApiError from "../utils/ApiError.js";
import httpStatus from "http-status";
import * as promotionModel from "../../modules/promotions/promotion.model.js";

/**
 * Creates an order from cart items within a provided database transaction.
 * This function assumes stock has already been verified and locked by the caller.
 *
 * @param {number} userId - The ID of the user placing the order.
 * @param {string} shippingAddress - The shipping address for the order.
 * @param {string} paymentMethod - The payment method used (e.g., 'cod', 'stripe').
 * @param {object} paymentDetails - Additional details from the payment gateway (e.g., transaction ID).
 * @param {string|null} deliveryZone - The local simulated delivery zone.
 * @param {number} shippingFeeUSD - Server-calculated shipping fee.
 * @param {import("knex").Knex.Transaction} trx - The Knex transaction object.
 * @returns {Promise<object>} The newly created order object.
 */
export const createOrderFromCart = async (
  userId,
  shippingAddress,
  paymentMethod,
  paymentDetails = {},
  deliveryZone = null,
  shippingFeeUSD = 0,
  trx,
  shippingAddressDetails = null,
  shippingQuote = null,
  checkoutOptions = null
) => {
  logger.info("Attempting to create order from cart within transaction.", {
    userId,
    paymentMethod,
  });

  const user = await trx("users").where({ id: userId }).first();
  if (!user) throw new Error("User not found");

  const cartItems = await trx("cart_items")
    .join("products", "cart_items.product_id", "products.id")
    .where("cart_items.user_id", userId)
    .select(
      "products.id as product_id",
      "products.price",
      "cart_items.quantity",
      "products.name",
      "products.stock"
    );

  logger.info(`Found ${cartItems.length} cart items for user ${userId}.`);

  if (cartItems.length === 0) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      "Cannot create order with an empty cart."
    );
  }

  let subtotalAmount = 0;
  const stockUpdates = [];

  for (const item of cartItems) {
    // This check is a final safeguard within the transaction.
    if (item.stock === 0) {
      throw new ApiError(
        httpStatus.CONFLICT,
        `'${item.name}' is now out of stock. Please remove it from your cart.`
      );
    }
    if (item.stock < item.quantity) {
      throw new ApiError(
        httpStatus.CONFLICT,
        `Not enough stock for '${item.name}'. Only ${item.stock} left, but you have ${item.quantity} in your cart.`
      );
    }
    subtotalAmount += item.price * item.quantity;
    // Prepare stock update promise
    stockUpdates.push(
      trx("products")
        .where({ id: item.product_id })
        .decrement("stock", item.quantity)
    );
  }

  const discountAmount = Number(checkoutOptions?.discountAmount || 0);
  const pointsToRedeem = Number(checkoutOptions?.pointsToRedeem || 0);
  const loyaltyDiscount = Math.min(subtotalAmount, pointsToRedeem / 100);
  const totalDiscount = Math.min(subtotalAmount, discountAmount + loyaltyDiscount);
  const pointsReward = Number(checkoutOptions?.pointsReward || 0);
  const totalAmount = Math.max(0, subtotalAmount - totalDiscount) + shippingFeeUSD;

  if (pointsToRedeem > 0) {
    await promotionModel.redeemPointsInTransaction(userId, pointsToRedeem, trx);
  }

  // 1. Create the order record.
  const [order] = await trx("orders")
    .insert({
      user_id: userId,
      total_amount: totalAmount,
      shipping_address: shippingAddress,
      shipping_address_details: shippingAddressDetails,
      shipping_quote: shippingQuote,
      shipping_provider: shippingQuote?.provider || "local",
      payment_method: paymentMethod,
      payment_details: JSON.stringify(paymentDetails),
      shipping_fee: shippingFeeUSD,
      delivery_zone: deliveryZone,
      status: "Pending",
    })
    .returning("*");

  await trx("order_status_history").insert({
    order_id: order.id,
    status: "Pending",
  });

  // 2. Create order items.
  const orderItemsToInsert = cartItems.map((item) => ({
    order_id: order.id,
    product_id: item.product_id,
    quantity: item.quantity,
    price: item.price,
  }));
  await trx("order_items").insert(orderItemsToInsert);

  if (checkoutOptions?.campaignId) {
    await trx("promotional_campaign_uses").insert({
      campaign_id: checkoutOptions.campaignId,
      user_id: userId,
      order_id: order.id,
      discount_amount: totalDiscount,
    });
    await trx("promotional_campaigns")
      .where({ id: checkoutOptions.campaignId })
      .increment("used_count", 1);
  }

  const purchasePoints = Math.floor(subtotalAmount / 10);
  const earnedPoints = purchasePoints + pointsReward;
  await promotionModel.awardPointsInTransaction(
    trx,
    userId,
    order.id,
    earnedPoints,
    "Earned points for an eligible purchase"
  );

  // 3. Decrement product stock for all items.
  await Promise.all(stockUpdates);

  // 4. Clear the user's cart.
  await trx("cart_items").where({ user_id: userId }).del();

  // 5. Create a notification for the user.
  await createNotification(
    userId,
    `Your order #${order.id} has been placed successfully.`,
    "/orders",
    trx
  );
  logger.info(
    `Order #${order.id} and associated records created in transaction.`,
    {
      orderId: order.id,
      userEmail: user.email,
      total: order.total_amount,
    }
  );

  return order;
};
