import httpStatus from "http-status";
import ApiResponse from "../../core/utils/ApiResponse.js";
import * as chatbotService from "./chatbot.service.js";
import logger from "../../config/logger.js";

export const chat = async (req, res, next) => {
  const startedAt = Date.now();
  let responseCharacters = 0;
  const abortController = new AbortController();
  req.on("close", () => {
    if (!res.writableEnded) abortController.abort();
  });
  logger.info("Chatbot HTTP stream opened", {
    component: "chatbot",
    event: "http_stream_opened",
    ip: req.ip,
    productId: req.body.productId ?? null,
    historyLength: req.body.history?.length ?? 0,
    messageLength: req.body.message?.length ?? 0,
  });

  try {
    res.set({
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    });
    res.write(`${JSON.stringify({ status: "loading" })}\n`);

    for await (const token of chatbotService.streamReply({
      ...req.body,
      signal: abortController.signal,
    })) {
      if (typeof token === "string") {
        responseCharacters += token.length;
        res.write(`${JSON.stringify({ token })}\n`);
      } else if (token?.final) {
        res.write(`${JSON.stringify({ final: token.final })}\n`);
      }
    }

    logger.info("Chatbot HTTP stream completed", {
      component: "chatbot",
      event: "http_stream_completed",
      ip: req.ip,
      productId: req.body.productId ?? null,
      durationMs: Date.now() - startedAt,
      responseCharacters,
    });
    res.end(`${JSON.stringify({ done: true })}\n`);
  } catch (error) {
    logger.error("Chatbot HTTP stream failed", {
      component: "chatbot",
      event: "http_stream_failed",
      ip: req.ip,
      productId: req.body.productId ?? null,
      durationMs: Date.now() - startedAt,
      responseCharacters,
      headersSent: res.headersSent,
      error: error.message,
    });
    if (res.headersSent) {
      res.end(`${JSON.stringify({ error: error.message })}\n`);
      return;
    }
    next(error);
  }
};

export const health = async (req, res) => {
  const diagnostics = await chatbotService.getProviderHealth();
  res.status(
    diagnostics.status === "ready" ? httpStatus.OK : httpStatus.SERVICE_UNAVAILABLE,
  ).json(diagnostics);
};
