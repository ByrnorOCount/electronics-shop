import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/modules/products/product.service.js", () => ({
  getProducts: vi.fn(),
  getProductById: vi.fn(),
}));
vi.mock("../../src/modules/support/support.service.js", () => ({
  getFaqs: vi.fn(),
}));
vi.mock("../../src/modules/chatbot/webResearch.service.js", () => ({
  researchProduct: vi.fn(),
}));

import env from "../../src/config/env.js";
import * as productService from "../../src/modules/products/product.service.js";
import * as supportService from "../../src/modules/support/support.service.js";
import { researchProduct } from "../../src/modules/chatbot/webResearch.service.js";
import { reply } from "../../src/modules/chatbot/chatbot.service.js";
import { streamReply } from "../../src/modules/chatbot/chatbot.service.js";

describe("chatbot service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", vi.fn());
    productService.getProducts.mockResolvedValue({
      products: [
        {
          id: 42,
          name: "Laptop A",
          brand: "Electro",
          category_name: "Laptops",
          description: "Lightweight laptop",
          price: "900",
          stock: 4,
          internal_note: "not for the assistant",
        },
      ],
    });
    supportService.getFaqs.mockReturnValue([
      { question: "Shipping?", answer: "5-7 business days." },
    ]);
    researchProduct.mockResolvedValue([]);
  });

  const ollamaResponse = (chunks) => ({
    ok: true,
    body: new ReadableStream({
      start(controller) {
        const encoder = new TextEncoder();
        for (const content of chunks) {
          controller.enqueue(
            encoder.encode(`${JSON.stringify({ message: { content } })}\n`),
          );
        }
        controller.close();
      },
    }),
  });

  it("sends catalog and FAQ context to the configured local model", async () => {
    fetch.mockResolvedValue(ollamaResponse(["Laptop A", " is in stock."]));

    const answer = await reply({
      message: "Compare this laptop",
      history: [{ role: "user", content: "I need something lightweight" }],
    });

    expect(answer).toBe("Laptop A is in stock.");
    expect(fetch).toHaveBeenCalledWith(
      `${env.OLLAMA_BASE_URL}/api/chat`,
      expect.objectContaining({ method: "POST" }),
    );
    const payload = JSON.parse(fetch.mock.calls[0][1].body);
    expect(payload.model).toBe(env.OLLAMA_MODEL);
    expect(payload.stream).toBe(true);
    expect(payload.messages[0].content).toContain("Laptop A");
    expect(payload.messages[0].content).toContain('"id":42');
    expect(payload.messages[0].content).toContain("/products/product-id");
    expect(payload.messages[0].content).toContain("5-7 business days");
    expect(payload.messages[0].content).not.toContain("internal_note");
    expect(payload.messages.at(-1)).toEqual({
      role: "user",
      content: "Compare this laptop",
    });
  });

  it("returns a service-unavailable error when Ollama is unreachable", async () => {
    fetch.mockRejectedValue(new Error("connection refused"));

    await expect(
      reply({ message: "Recommend a laptop" }),
    ).rejects.toMatchObject({
      statusCode: 503,
      message: expect.stringContaining("local model did not finish"),
    });
  });

  it("loads every catalog page into assistant context", async () => {
    productService.getProducts
      .mockResolvedValueOnce({
        products: [
          { id: 42, name: "Laptop A", stock: 4, price: "900" },
        ],
        totalPages: 2,
      })
      .mockResolvedValueOnce({
        products: [
          { id: 43, name: "Laptop B", stock: 2, price: "800" },
        ],
        totalPages: 2,
      });
    fetch.mockResolvedValue(ollamaResponse(["Both laptops are available."]));

    await reply({ message: "Compare all laptops" });

    expect(productService.getProducts).toHaveBeenCalledTimes(2);
    expect(productService.getProducts).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ page: 1, limit: 100 }),
    );
    expect(productService.getProducts).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ page: 2, limit: 100 }),
    );
    const payload = JSON.parse(fetch.mock.calls[0][1].body);
    expect(payload.messages[0].content).toContain('"id":42');
    expect(payload.messages[0].content).toContain('"id":43');
  });

  it("adds a deterministic catalog ranking for cheapest questions", async () => {
    productService.getProducts.mockResolvedValue({
      products: [
        { id: 42, name: "Expensive item", stock: 4, price: "900" },
        { id: 43, name: "Cheap item", stock: 2, price: "50" },
      ],
      totalPages: 1,
    });
    const events = [];
    for await (const event of streamReply({
      message: "What are the three cheapest items?",
    })) {
      events.push(event);
    }

    expect(fetch).not.toHaveBeenCalled();
    expect(events.at(-1)).toEqual({
      final: expect.stringContaining("[Cheap item](/products/43)"),
    });
  });

  it("returns deterministic cheapest and most-expensive answers without Ollama", async () => {
    productService.getProducts.mockResolvedValue({
      products: [
        { id: 42, name: "Cheap item", stock: 4, price: "5.50" },
        { id: 43, name: "Middle item", stock: 2, price: "10.00" },
        { id: 44, name: "Expensive item", stock: 1, price: "55.00" },
        { id: 45, name: "Unavailable item", stock: 0, price: "0.50" },
      ],
      totalPages: 1,
    });

    const events = [];
    for await (const event of streamReply({
      message: "What are the 2 cheapest and 2 most expensive items?",
    })) {
      events.push(event);
    }

    expect(fetch).not.toHaveBeenCalled();
    expect(events[0]).toContain(
      "[Expensive item](/products/44)",
    );
    expect(events.at(-1)).toEqual({
      final: expect.stringContaining("[Cheap item](/products/42)"),
    });
  });

  it("rejects malformed Ollama streams", async () => {
    fetch.mockResolvedValue({
      ok: true,
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode("{not-json}\n"));
          controller.close();
        },
      }),
    });

    await expect(reply({ message: "Help" })).rejects.toMatchObject({
      statusCode: 503,
    });
  });

  it("rejects empty Ollama output", async () => {
    fetch.mockResolvedValue(ollamaResponse(["", ""]));

    await expect(reply({ message: "Help" })).rejects.toMatchObject({
      statusCode: 503,
    });
  });

  it("returns a timeout error when Ollama aborts", async () => {
    const timeoutError = new Error("The operation was aborted");
    timeoutError.name = "AbortError";
    fetch.mockRejectedValue(timeoutError);

    await expect(reply({ message: "Help" })).rejects.toMatchObject({
      statusCode: 408,
    });
  });

  it("uses only in-stock catalog entries for general recommendations", async () => {
    productService.getProducts.mockResolvedValue({
      products: [
        {
          id: 42,
          name: "Laptop A",
          brand: "Electro",
          category_name: "Laptops",
          description: "Lightweight laptop",
          price: "900",
          stock: 4,
        },
        {
          id: 43,
          name: "Laptop B",
          brand: "Electro",
          category_name: "Laptops",
          description: "Unavailable laptop",
          price: "800",
          stock: 0,
        },
      ],
    });
    fetch.mockResolvedValue(ollamaResponse(["[Laptop A](/products/42)"]));

    await reply({ message: "Recommend a laptop" });

    const payload = JSON.parse(fetch.mock.calls[0][1].body);
    expect(payload.messages[0].content).toContain('"id":42');
    expect(payload.messages[0].content).not.toContain('"id":43');
  });

  it("turns catalog product names into real in-stock product links", async () => {
    fetch.mockResolvedValue(
      ollamaResponse(["Try **Laptop A** for the project."]),
    );

    const answer = await reply({ message: "Recommend a laptop" });

    expect(answer).toBe("Try **Laptop A** for the project.");
  });

  it("rewrites absolute localhost catalog links to the real in-stock product", async () => {
    fetch.mockResolvedValue(
      ollamaResponse([
        "1. [Laptop A](http://localhost:3100/products/999) - lightweight.",
      ]),
    );

    const answer = await reply({ message: "Recommend a laptop" });

    expect(answer).toBe(
      "1. [Laptop A](http://localhost:3100/products/999) - lightweight.",
    );
  });

  it("provides a normalized final response after streamed tokens", async () => {
    fetch.mockResolvedValue(ollamaResponse(["Try Laptop A for this project."]));

    const events = [];
    for await (const event of streamReply({ message: "Recommend a laptop" })) {
      events.push(event);
    }

    expect(events[0]).toBe("Try Laptop A for this project.");
    expect(events.at(-1)).toEqual({
      final: "Try [Laptop A](/products/42) for this project.",
    });
  });

  it("replaces absolute localhost links in the final response", async () => {
    fetch.mockResolvedValue(
      ollamaResponse([
        "Use [Laptop A](http://localhost:3100/products/999) for this project.",
      ]),
    );

    const events = [];
    for await (const event of streamReply({ message: "Recommend a laptop" })) {
      events.push(event);
    }

    expect(events.at(-1)).toEqual({
      final: "Use [Laptop A](/products/42) for this project.",
    });
  });

  it("grounds product-page questions in only that product and its references", async () => {
    productService.getProductById.mockResolvedValue({
      id: 29,
      name: "Adafruit Feather M4 Express",
      brand: "Adafruit",
      category_name: "Microcontrollers",
      description: "Cortex M4 board with CircuitPython support.",
      price: "22.95",
      stock: 3,
    });
    researchProduct.mockResolvedValue([
      {
        title: "Adafruit Feather M4 Express",
        url: "https://learn.adafruit.com/adafruit-feather-m4-express-atsamd51",
        extract: "An ATSAMD51 board supported by CircuitPython.",
      },
    ]);
    fetch.mockResolvedValue(
      ollamaResponse(["Use CircuitPython for the project."]),
    );

    await reply({ message: "How do I program this?", productId: 29 });

    expect(productService.getProductById).toHaveBeenCalledWith(29);
    expect(researchProduct).toHaveBeenCalledWith(
      expect.objectContaining({ id: 29 }),
    );
    const payload = JSON.parse(fetch.mock.calls[0][1].body);
    expect(payload.messages[0].content).toContain("An ATSAMD51 board");
    expect(payload.messages[0].content).toContain(
      "https://learn.adafruit.com/adafruit-feather-m4-express-atsamd51",
    );
    expect(payload.messages[0].content).not.toContain('"id":42');
  });
});
