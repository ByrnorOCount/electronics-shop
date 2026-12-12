import * as staffModel from "./staff.model.js";
import httpStatus from "http-status";
import ApiError from "../../core/utils/ApiError.js";
import { createNotification } from "../notifications/notification.service.js";
import * as productModel from "../products/product.model.js";
import * as wishlistModel from "../wishlist/wishlist.model.js";
import * as orderModel from "../orders/order.model.js";
import * as shippingService from "../shipping/shipping.service.js";
import logger from "../../config/logger.js";

/**
 * Create a new product
 * @param {object} productData
 * @returns {Promise<object>}
 */
export const createProduct = async (productData) => {
  return staffModel.createProduct(productData);
};

/**
 * Update an existing product
 * @param {number|string} productId
 * @param {object} updateData
 * @param {object} staffUser - The authenticated staff user performing the action.
 * @returns {Promise<object>}
 */
export const updateProduct = async (productId, updateData, staffUser) => {
  const originalProduct = await productModel.findById(productId);
  if (!originalProduct) {
    throw new ApiError(httpStatus.NOT_FOUND, "Product not found");
  }

  // --- Stock Change Logging ---
  const newStock = updateData.stock;
  if (newStock !== undefined && newStock !== originalProduct.stock) {
    logger.info("Staff member updated product stock.", {
      staffId: staffUser.id,
      staffEmail: staffUser.email,
      productId: productId,
      productName: originalProduct.name,
      oldStock: originalProduct.stock,
      newStock: newStock,
      change: newStock - originalProduct.stock,
    });
  }

  // --- Back-in-Stock Notification Logic ---
  // Check if stock is being updated from 0 to a positive number.
  if (newStock > 0) {
    // Condition: Product existed, its stock was 0, and the new stock is positive.
    if (originalProduct.stock === 0) {
      logger.info(
        `Product #${productId} is back in stock. Checking for interested users.`
      );

      // Find all users who have this product on their wishlist.
      const userIds = await wishlistModel.findUsersByProductId(productId);

      if (userIds.length > 0) {
        const notificationMessage = `Good news! "${originalProduct.name}" is back in stock.`;
        const notificationLink = `/products/${productId}`;

        // Create a notification for each interested user.
        const notificationPromises = userIds.map((userId) =>
          createNotification(userId, notificationMessage, notificationLink)
        );

        await Promise.all(notificationPromises);
        logger.info(
          `Sent ${userIds.length} back-in-stock notifications for product #${productId}.`
        );
      }
    }
  }

  const updated = await staffModel.updateProduct(productId, updateData);
  if (!updated) {
    throw new ApiError(httpStatus.NOT_FOUND, "Product not found");
  }
  return updated;
};

/**
 * Delete a product
 * @param {number|string} productId
 * @returns {Promise<number>} deleted rows
 */
export const deleteProduct = async (productId) => {
  const deletedCount = await staffModel.deleteProduct(productId);
  if (deletedCount === 0) {
    throw new ApiError(httpStatus.NOT_FOUND, "Product not found");
  }
  return deletedCount;
};

/**
 * Get all products (staff view)
 * @param {object} options - Query options for pagination, sorting, etc.
 */
export const getAllProducts = async (options) => {
  // Future: Add logic to handle pagination based on options.limit and options.page
  return productModel.find(options);
};

/**
 * Get all orders
 * @param {object} options - Query options for pagination, sorting, etc.
 */
export const getAllOrders = async (options) => {
  const orders = await staffModel.findAllOrders(options);
  // For each order, fetch its associated items
  const ordersWithItems = await Promise.all(
    orders.map(async (order) => {
      const items = await staffModel.findOrderItems(order.id);
      return { ...order, items };
    })
  );
  return ordersWithItems;
};

/**
 * Update order status
 * @param {number|string} orderId
 * @param {string} status
 * @returns {Promise<object>}
 */
export const updateOrderStatus = async (orderId, status) => {
  const updatedOrderRecord = await staffModel.updateOrderStatus(
    orderId,
    status
  );
  if (!updatedOrderRecord) {
    throw new ApiError(httpStatus.NOT_FOUND, "Order not found");
  }

  logger.info("Order status updated by staff.", {
    orderId: Number(orderId),
    status,
    userId: updatedOrderRecord.user_id,
  });

  // Notify the user about the order status update
  await createNotification(
    updatedOrderRecord.user_id,
    `Your order #${orderId} has been updated to "${status}".`,
    `/orders/${orderId}`
  );

  // After updating, refetch the full order details to return a consistent object
  const fullOrder = await staffModel.findOrderById(orderId);
  const items = await staffModel.findOrderItems(orderId);

  return { ...fullOrder, items };
};

export const createOrderShipment = async (orderId, staffUser) => {
  const order = await orderModel.findOrderByIdWithItems(orderId);
  if (!order) {
    throw new ApiError(httpStatus.NOT_FOUND, "Order not found.");
  }
  if (order.shipping_provider !== "ghn") {
    throw new ApiError(
      httpStatus.CONFLICT,
      "This order does not have a GHN shipping quote."
    );
  }
  if (order.ghn_order_code) return order;

  const shipment = await shippingService.createShipment(order);
  const update = {
    ghn_order_code: shipment.orderCode,
    ghn_status: shipment.status || "created",
  };
  if (shipment.expectedDeliveryTime) {
    update.estimated_delivery = shipment.expectedDeliveryTime;
  }
  const updatedOrder = await orderModel.updateShippingDetails(orderId, update);
  logger.info("GHN shipment created for order", {
    orderId: Number(orderId),
    staffId: staffUser.id,
    ghnOrderCode: shipment.orderCode,
  });
  return updatedOrder;
};

export const cancelOrderShipment = async (
  orderId,
  reasonCode,
  reason,
  staffUser
) => {
  const order = await orderModel.findOrderByIdWithItems(orderId);
  if (!order) {
    throw new ApiError(httpStatus.NOT_FOUND, "Order not found.");
  }
  if (order.shipping_provider !== "ghn" || !order.ghn_order_code) {
    throw new ApiError(httpStatus.CONFLICT, "This order has no GHN shipment.");
  }

  await shippingService.cancelShipment(
    order.ghn_order_code,
    reasonCode,
    reason
  );
  const updatedOrder = await orderModel.updateShippingDetails(orderId, {
    ghn_status: "cancel",
  });
  logger.info("GHN shipment cancelled for order", {
    orderId: Number(orderId),
    staffId: staffUser.id,
    ghnOrderCode: order.ghn_order_code,
  });
  return updatedOrder;
};

export const trackOrderShipment = async (orderId, staffUser) => {
  const order = await orderModel.findOrderByIdWithItems(orderId);
  if (!order) {
    throw new ApiError(httpStatus.NOT_FOUND, "Order not found.");
  }
  if (order.shipping_provider !== "ghn" || !order.ghn_order_code) {
    throw new ApiError(httpStatus.CONFLICT, "This order has no GHN shipment.");
  }

  const tracking = await shippingService.trackShipment(order.ghn_order_code);
  const update = { ghn_status: tracking.status };
  if (tracking.expectedDeliveryTime) {
    update.estimated_delivery = tracking.expectedDeliveryTime;
  }
  const updatedOrder = await orderModel.updateShippingDetails(orderId, update);
  logger.info("GHN shipment status refreshed", {
    orderId: Number(orderId),
    staffId: staffUser.id,
    ghnOrderCode: order.ghn_order_code,
    ghnStatus: tracking.status,
  });
  return { ...updatedOrder, tracking };
};

/**
 * Get all support tickets
 * @param {object} options - Query options for pagination, sorting, etc.
 */
export const getAllSupportTickets = async (options) => {
  return staffModel.findAllSupportTickets(options);
};

/**
 * Reply to a support ticket
 * @param {number|string} ticketId
 * @param {number|string} staffId
 * @param {string} message
 * @returns {Promise<object>}
 */
export const replyToTicket = async (ticketId, message, staffId) => {
  const ticket = await staffModel.findSupportTicketById(ticketId);
  if (!ticket) {
    throw new ApiError(httpStatus.NOT_FOUND, "Support ticket not found");
  }

  const replyData = {
    ticket_id: ticketId,
    user_id: staffId,
    message,
  };

  const newReply = await staffModel.createSupportTicketReply(replyData);

  // Update ticket status and notify the user
  await staffModel.update(ticketId, { status: "in_progress" });

  await createNotification(
    ticket.user_id,
    `Your support ticket #${ticketId} has a new reply from staff.`,
    `/support/ticket/${ticketId}`
  );

  return newReply;
};

/**
 * Update support ticket status by staff
 * @param {number|string} ticketId
 * @param {string} status
 * @returns {Promise<object>}
 */
export const updateTicketStatus = async (ticketId, status) => {
  const ticket = await staffModel.findSupportTicketById(ticketId);
  if (!ticket) {
    throw new ApiError(httpStatus.NOT_FOUND, "Support ticket not found");
  }

  const [updatedTicket] = await staffModel.update(ticketId, { status });

  // Notify the user that the status has changed
  await createNotification(
    ticket.user_id,
    `The status of your support ticket #${ticketId} has been updated to "${status}".`,
    `/support/ticket/${ticketId}`
  );

  return updatedTicket;
};
