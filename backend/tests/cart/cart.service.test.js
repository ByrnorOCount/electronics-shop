import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/modules/cart/cart.model.js", () => ({
  create: vi.fn(),
  findById: vi.fn(),
  findOne: vi.fn(),
  remove: vi.fn(),
  update: vi.fn(),
  addInTransaction: vi.fn(),
  updateInTransaction: vi.fn(),
  replaceInTransaction: vi.fn(),
}));

vi.mock("../../src/modules/products/product.model.js", () => ({
  findById: vi.fn(),
}));

import * as cartModel from "../../src/modules/cart/cart.model.js";
import * as productModel from "../../src/modules/products/product.model.js";
import {
  addItemToCart,
  removeCartItem,
  updateCartItem,
} from "../../src/modules/cart/cart.service.js";

describe("cart service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects adding more than available stock", async () => {
    cartModel.addInTransaction.mockResolvedValue({
      error: {
        status: 409,
        message: "Only 3 of 'Laptop' left in stock.",
        details: { unavailableItems: [{ productId: 2, name: "Laptop", requestedQuantity: 4, availableQuantity: 3, status: "insufficient_stock" }] },
      },
    });

    await expect(addItemToCart(10, 2, 2)).rejects.toMatchObject({
      statusCode: 409,
    });
    expect(cartModel.update).not.toHaveBeenCalled();
    expect(cartModel.create).not.toHaveBeenCalled();
  });

  it("updates a cart item only for its owner", async () => {
    cartModel.updateInTransaction.mockResolvedValue({
      error: { status: 404, message: "Cart item not found or you do not have permission to update it." },
    });

    await expect(updateCartItem(99, 5, 2)).rejects.toMatchObject({
      statusCode: 404,
    });
    expect(cartModel.updateInTransaction).toHaveBeenCalledWith(99, 5, 2);
  });

  it("rejects removing a cart item owned by someone else", async () => {
    cartModel.remove.mockResolvedValue(0);

    await expect(removeCartItem(99, 5)).rejects.toMatchObject({
      statusCode: 404,
    });
    expect(cartModel.remove).toHaveBeenCalledWith(5, 99);
  });

  it("rejects adding items when the product is out of stock", async () => {
    cartModel.addInTransaction.mockResolvedValue({
      error: {
        status: 409,
        message: "'Laptop' is out of stock.",
        details: { unavailableItems: [{ productId: 2, name: "Laptop", requestedQuantity: 1, availableQuantity: 0, status: "out_of_stock" }] },
      },
    });

    await expect(addItemToCart(10, 2, 1)).rejects.toMatchObject({
      statusCode: 409,
    });
    expect(cartModel.create).not.toHaveBeenCalled();
  });
});
