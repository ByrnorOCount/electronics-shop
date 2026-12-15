import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/modules/staff/staff.model.js", () => ({
  findAllOrders: vi.fn(),
  findOrderById: vi.fn(),
  findOrderItems: vi.fn(),
  updateOrderStatus: vi.fn(),
}));

vi.mock("../../src/modules/notifications/notification.service.js", () => ({
  createNotification: vi.fn(),
}));

vi.mock("../../src/modules/products/product.model.js", () => ({
  findById: vi.fn(),
}));

vi.mock("../../src/modules/wishlist/wishlist.model.js", () => ({
  findUsersByProductId: vi.fn(),
}));

import * as notificationService from "../../src/modules/notifications/notification.service.js";
import * as staffModel from "../../src/modules/staff/staff.model.js";
import {
  getAllOrders,
  updateOrderStatus,
} from "../../src/modules/staff/staff.service.js";

describe("staff service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("notifies the customer after updating an order status", async () => {
    staffModel.updateOrderStatus.mockResolvedValue({
      id: 15,
      user_id: 7,
      status: "Shipped",
    });
    staffModel.findOrderById.mockResolvedValue({
      id: 15,
      user_id: 7,
      status: "Shipped",
    });
    staffModel.findOrderItems.mockResolvedValue([{ product_id: 3 }]);

    const result = await updateOrderStatus(15, "Shipped");

    expect(result).toMatchObject({
      id: 15,
      user_id: 7,
      status: "Shipped",
      items: [{ product_id: 3 }],
    });
    expect(notificationService.createNotification).toHaveBeenCalledWith(
      7,
      'Your order #15 has been updated to "Shipped".',
      "/orders/15"
    );
  });

  it("passes status and date filters to the staff order query", async () => {
    staffModel.findAllOrders.mockResolvedValue([
      { id: 15, status: "Shipped", created_at: "2026-12-15T10:00:00Z" },
    ]);
    staffModel.findOrderItems.mockResolvedValue([{ product_id: 3 }]);

    await expect(
      getAllOrders({
        status: "Shipped",
        dateFrom: "2026-12-01",
        dateTo: "2026-12-15",
      })
    ).resolves.toMatchObject([
      {
        id: 15,
        status: "Shipped",
        items: [{ product_id: 3 }],
      },
    ]);
    expect(staffModel.findAllOrders).toHaveBeenCalledWith({
      status: "Shipped",
      dateFrom: "2026-12-01",
      dateTo: "2026-12-15",
    });
  });

  it("reports when the target order does not exist", async () => {
    staffModel.updateOrderStatus.mockResolvedValue(undefined);

    await expect(updateOrderStatus(999, "Shipped")).rejects.toMatchObject({
      statusCode: 404,
    });
    expect(notificationService.createNotification).not.toHaveBeenCalled();
  });
});
