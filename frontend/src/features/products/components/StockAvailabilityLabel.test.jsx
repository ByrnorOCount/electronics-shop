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
});
