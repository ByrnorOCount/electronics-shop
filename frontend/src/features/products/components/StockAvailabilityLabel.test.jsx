import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StockAvailabilityLabel } from "./ProductCard";

describe("StockAvailabilityLabel", () => {
  it("shows in-stock, low-stock, and out-of-stock labels", () => {
    const { rerender } = render(<StockAvailabilityLabel stock={12} />);
    expect(screen.getByRole("status")).toHaveTextContent("In stock");

    rerender(<StockAvailabilityLabel stock={3} />);
    expect(screen.getByRole("status")).toHaveTextContent("Only 3 left in stock");

    rerender(<StockAvailabilityLabel stock={0} />);
    expect(screen.getByRole("status")).toHaveTextContent("Out of stock");
  });

  it.each([1, 2, 3, 5, 9, 10])(
    "shows low-stock status for quantity %i",
    (stock) => {
      render(<StockAvailabilityLabel stock={stock} />);
      expect(screen.getByRole("status")).toHaveTextContent(`Only ${stock} left in stock`);
    },
  );

  it.each([11, 12, 24, 50, 100, 999])(
    "shows in-stock status for quantity %i",
    (stock) => {
      render(<StockAvailabilityLabel stock={stock} />);
      expect(screen.getByRole("status")).toHaveTextContent("In stock");
    },
  );

  it.each([0, -1, -10, null, undefined, "", "0"])(
    "shows out-of-stock status for quantity %j",
    (stock) => {
      render(<StockAvailabilityLabel stock={stock} />);
      expect(screen.getByRole("status")).toHaveTextContent("Out of stock");
    },
  );
});
