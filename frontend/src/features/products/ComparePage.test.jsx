import React from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../api", () => ({
  productService: {
    getProductById: vi.fn(async (id) => ({
      id: Number(id),
      name: `Product ${id}`,
      price: Number(id) * 10,
      stock: 4,
      category_name: "Boards",
      image_url: `/images/${id}.jpg`,
      specifications: {
        processor: `Processor ${id}`,
        memory: `${Number(id)} GB`,
      },
    })),
  },
}));

import ComparePage from "./ComparePage";

describe("ComparePage", () => {
  it("renders products side by side with key specifications", async () => {
    render(
      <MemoryRouter initialEntries={["/compare?ids=1,2"]}>
        <ComparePage />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Product 1")).toBeInTheDocument();
    expect(screen.getByText("Product 2")).toBeInTheDocument();
    expect(screen.getByText("Processor")).toBeInTheDocument();
    expect(screen.getByText("Processor 1")).toBeInTheDocument();
    expect(screen.getByText("Processor 2")).toBeInTheDocument();
  });
});
