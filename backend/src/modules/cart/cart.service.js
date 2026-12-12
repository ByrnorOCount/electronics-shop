import * as cartModel from "./cart.model.js";
import * as productModel from "../products/product.model.js";
import httpStatus from "http-status";
import ApiError from "../../core/utils/ApiError.js";
import logger from "../../config/logger.js";

/**
 * Get all items in a user's cart.
 * @param {number} userId
 * @returns {Promise<Array>}
 */
export const getCartByUserId = async (userId) => {
  return cartModel.findByUserId(userId);
};

/**
 * Add an item to the cart or update its quantity if it already exists.
 * @param {number} userId
 * @param {number} productId
 * @param {number} quantity
 * @returns {Promise<{item: object, wasCreated: boolean}>}
 */
export const addItemToCart = async (userId, productId, quantity) => {
  const result = await cartModel.addInTransaction(userId, productId, quantity);
  if (result.error) {
    throw new ApiError(
      result.error.status,
      result.error.message,
      true,
      "",
      result.error.details
    );
  }
  return result;
};

/**
 * Update a cart item's quantity.
 * @param {number} userId
 * @param {number} itemId
 * @param {number} quantity
 * @returns {Promise<object>}
 */
export const updateCartItem = async (userId, itemId, quantity) => {
  const result = await cartModel.updateInTransaction(userId, itemId, quantity);
  if (result.error) {
    throw new ApiError(
      result.error.status,
      result.error.message,
      true,
      "",
      result.error.details
    );
  }
  return result.item;
};

/**
 * Remove an item from the cart.
 * @param {number} userId
 * @param {number} itemId
 * @returns {Promise<void>}
 */
export const removeCartItem = async (userId, itemId) => {
  const deletedCount = await cartModel.remove(itemId, userId);
  if (deletedCount === 0) {
    throw new ApiError(
      httpStatus.NOT_FOUND,
      "Cart item not found or you do not have permission to delete it."
    );
  }
};

/**
 * Synchronize a local cart with the user's cart in the database.
 * @param {number} userId
 * @param {Array<{productId: number, quantity: number}>} items
 * @returns {Promise<Array>} The full, updated cart.
 */
export const syncUserCart = async (userId, body) => {
  logger.info(`Starting cart sync for user ID: ${userId}`);

  // The validation allows the body to be an array or an object { items: [...] }.
  // We normalize it to just the array of items.
  const itemsToSync = Array.isArray(body) ? body : body.items;

  if (!itemsToSync) {
    logger.error(
      `Cart sync failed for user ID: ${userId}. 'itemsToSync' is falsy after normalization.`,
      { body }
    );
    throw new ApiError(httpStatus.BAD_REQUEST, "Invalid sync data provided.");
  }

  logger.info(
    `Replacing cart for user ID: ${userId} with ${itemsToSync.length} items.`
  );
  const syncResult = await cartModel.replaceInTransaction(userId, itemsToSync);
  if (syncResult.unavailableItems.length > 0) {
    throw new ApiError(
      httpStatus.CONFLICT,
      "One or more items in the cart exceed live stock.",
      true,
      "",
      { unavailableItems: syncResult.unavailableItems }
    );
  }
  const updatedCart = await cartModel.findByUserId(userId);
  return updatedCart;
};

/**
 * Moves an item from the user's cart to their wishlist in a single transaction.
 * @param {number} userId
 * @param {number} cartItemId
 * @returns {Promise<{message: string}>}
 */
export const saveItemForLater = async (userId, cartItemId) => {
  const result = await cartModel.saveForLater(userId, cartItemId);
  if (!result.success) {
    throw new ApiError(result.status, result.message);
  }
  return {
    message: result.message,
  };
};
