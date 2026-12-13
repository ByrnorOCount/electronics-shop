import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import api from "../../api/axios";
import Icon from "../../components/ui/Icon";

const WELCOME_MESSAGE = {
  role: "assistant",
  content:
    "Hi! Ask me about electronics, projects, or anything in our catalog.",
};
const ATTENTION_STORAGE_KEY = "chatbot_attention_dismissed";
const CONVERSATION_STORAGE_KEY = "chatbot_conversation";

const loadConversation = (product) => {
  try {
    const stored = JSON.parse(
      window.localStorage.getItem(CONVERSATION_STORAGE_KEY) || "null",
    );
    if (
      Array.isArray(stored) &&
      stored.every(
        (item) =>
          item &&
          ["user", "assistant"].includes(item.role) &&
          typeof item.content === "string",
      )
    ) {
      return stored.slice(-80);
    }
  } catch {}

  return product
    ? [
        {
          role: "assistant",
          content: `Ask me about ${product.name}, its specifications, applications, or coding.`,
        },
      ]
    : [WELCOME_MESSAGE];
};

const markdownComponents = {
  a: ({ href = "", children }) => {
    let internalHref = href;
    try {
      const url = new URL(href, window.location.origin);
      if (
        (url.hostname === "localhost" || url.hostname === "127.0.0.1") &&
        /^\/(products\/\d+|support(?:\/[\w-]+)*)$/.test(url.pathname)
      ) {
        internalHref = url.pathname;
      }
    } catch {}

    if (/^\/(products\/\d+|support(?:\/[\w-]+)*)$/.test(internalHref)) {
      return (
        <Link
          className="font-medium text-indigo-700 underline underline-offset-2 hover:text-indigo-900"
          to={internalHref}
        >
          {children}
        </Link>
      );
    }

    if (/^https:\/\//i.test(href)) {
      return (
        <a
          className="font-medium text-indigo-700 underline underline-offset-2 hover:text-indigo-900"
          href={href}
          rel="noopener noreferrer"
          target="_blank"
        >
          {children}
        </a>
      );
    }

    return <>{children}</>;
  },
  p: ({ children }) => (
    <p className="my-2 leading-6 first:mt-0 last:mb-0">{children}</p>
  ),
  ul: ({ children }) => (
    <ul className="my-2 list-disc space-y-1 pl-5 leading-6">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="my-2 list-decimal space-y-1 pl-5 leading-6">{children}</ol>
  ),
  li: ({ children }) => (
    <li className="break-words leading-6 [&>p]:my-0">{children}</li>
  ),
  strong: ({ children }) => (
    <strong className="font-semibold">{children}</strong>
  ),
};

function AssistantMarkdown({ children }) {
  const content = children
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/(^|\n)(\d+[.)])\s*\n+(?=\S)/gm, "$1$2 ")
    .replace(/(^|\n)([-*])\s*\n+(?=\S)/gm, "$1$2 ")
    .trim();

  return (
    <div className="chatbot-markdown whitespace-normal leading-6">
      <ReactMarkdown components={markdownComponents}>{content}</ReactMarkdown>
    </div>
  );
}

export default function ChatbotWidget({ product }) {
  const isEmbedded = Boolean(product);
  const [isOpen, setIsOpen] = useState(isEmbedded);
  const [messages, setMessages] = useState(() => loadConversation(product));
  const [draft, setDraft] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [streamingAnswer, setStreamingAnswer] = useState("");
  const [error, setError] = useState("");
  const [showAttention, setShowAttention] = useState(() =>
    window.localStorage.getItem(ATTENTION_STORAGE_KEY) !== "true",
  );
  const inputRef = useRef(null);
  const transcriptRef = useRef(null);
  const requestControllerRef = useRef(null);

  useEffect(() => {
    if (product) {
      setDraft("");
      setError("");
      setStreamingAnswer("");
      setIsOpen(true);
    }
  }, [product?.id]);

  useEffect(() => {
    window.localStorage.setItem(
      CONVERSATION_STORAGE_KEY,
      JSON.stringify(messages.slice(-80)),
    );
  }, [messages]);

  useEffect(() => {
    transcriptRef.current?.scrollTo({
      top: transcriptRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, isSending]);

  useEffect(() => {
    if (isOpen && !isEmbedded) inputRef.current?.focus();
  }, [isOpen, isEmbedded]);

  useEffect(() => {
    const dismiss = () => setShowAttention(false);
    const reactivate = (event) => {
      if (event.detail?.eventType) {
        window.localStorage.removeItem(ATTENTION_STORAGE_KEY);
        setShowAttention(true);
      }
    };
    window.addEventListener("chatbot-attention-dismiss", dismiss);
    window.addEventListener("chatbot-attention", reactivate);
    return () => {
      window.removeEventListener("chatbot-attention-dismiss", dismiss);
      window.removeEventListener("chatbot-attention", reactivate);
    };
  }, []);

  const dismissAttention = () => {
    window.localStorage.setItem(ATTENTION_STORAGE_KEY, "true");
    setShowAttention(false);
  };

  const startNewConversation = () => {
    if (
      messages.length > 1 &&
      !window.confirm("Start a new conversation and clear this chat?")
    ) {
      return;
    }

    requestControllerRef.current?.abort();
    requestControllerRef.current = null;
    setMessages(
      product
        ? [
            {
              role: "assistant",
              content: `Ask me about ${product.name}, its specifications, applications, or coding.`,
            },
          ]
        : [WELCOME_MESSAGE],
    );
    setDraft("");
    setError("");
    setStreamingAnswer("");
    setIsSending(false);
  };

  const sendMessage = async (event) => {
    event.preventDefault();
    const message = draft.trim();
    if (!message || isSending) return;
    dismissAttention();

    const history = messages
      .slice(1)
      .slice(-40)
      .map(({ role, content }) => ({ role, content }));

    setMessages((current) => [...current, { role: "user", content: message }]);
    setDraft("");
    setError("");
    setStreamingAnswer("");
    setIsSending(true);

    let fullResponse = "";
    let pendingLine = "";
    let streamedText = "";
    let finalizedText = "";
    let streamError = "";

    const handleLine = (line) => {
      if (!line.trim()) return;
      try {
        const event = JSON.parse(line);
        if (event.error) {
          streamError = event.error;
          return;
        }
        if (event.token) {
          streamedText += event.token;
          setStreamingAnswer(streamedText);
        }
        if (typeof event.final === "string") {
          finalizedText = event.final;
          setStreamingAnswer(event.final);
        }
      } catch {
        streamError = "The assistant returned an invalid response.";
      }
    };

    const consumeResponse = (text) => {
      if (typeof text !== "string" || text.length <= fullResponse.length)
        return;
      pendingLine += text.slice(fullResponse.length);
      fullResponse = text;
      const lines = pendingLine.split("\n");
      pendingLine = lines.pop() || "";
      lines.forEach(handleLine);
    };

    const requestController = new AbortController();
    requestControllerRef.current = requestController;

    try {
      const response = await api.post(
        "/chatbot",
        { message, history, ...(product ? { productId: product.id } : {}) },
        {
          responseType: "text",
          signal: requestController.signal,
          onDownloadProgress: ({ event }) => {
            consumeResponse(event?.target?.responseText);
          },
        },
      );
      consumeResponse(response.data);
      if (pendingLine.trim()) handleLine(pendingLine);
      if (streamError) throw new Error(streamError);
      if (!streamedText.trim())
        throw new Error("The assistant returned no answer.");
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: (finalizedText || streamedText).trim(),
        },
      ]);
    } catch (requestError) {
      if (
        requestError.code === "ERR_CANCELED" ||
        requestController.signal.aborted
      ) {
        return;
      }
      const responseBody = requestError.response?.data;
      let messageFromServer = responseBody?.message;
      if (typeof responseBody === "string") {
        try {
          messageFromServer = JSON.parse(responseBody).message;
        } catch {
          messageFromServer = "";
        }
      }
      setError(
        messageFromServer || requestError.message || "The request failed.",
      );
    } finally {
      setStreamingAnswer("");
      setIsSending(false);
      if (requestControllerRef.current === requestController) {
        requestControllerRef.current = null;
      }
    }
  };

  return (
    <div
      className={
        isEmbedded
          ? "w-full"
          : "fixed bottom-5 right-5 z-[60] flex flex-col items-end gap-3"
      }
    >
      {(isEmbedded || isOpen) && (
        <section
          aria-label={
            product
              ? `Assistant for ${product.name}`
              : "ElectroShop product assistant"
          }
          aria-modal={isEmbedded ? undefined : false}
          className={`flex flex-col overflow-hidden rounded-lg border border-amber-200 bg-white shadow-md ${
            isEmbedded
              ? "h-[min(34rem,75vh)] w-full"
              : "h-[min(34rem,calc(100dvh-7rem))] w-[min(22rem,calc(100vw-2rem))] shadow-2xl"
          }`}
          role={isEmbedded ? "region" : "dialog"}
        >
          <header className="flex items-center justify-between bg-amber-200 px-4 py-3 text-indigo-900">
            <div>
              <h2 className="font-semibold">
                {product ? `Ask about ${product.name}` : "Product assistant"}
              </h2>
              <p className="text-xs text-indigo-800/75">
                {product
                  ? "Specs, projects, and coding help"
                  : "Catalog and project guidance"}
              </p>
            </div>
            <div className="ml-3 flex shrink-0 items-center gap-1">
              <button
                aria-label="Start a new conversation"
                className="rounded px-2 py-1 text-xs font-semibold text-indigo-800 hover:bg-amber-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                onClick={startNewConversation}
                type="button"
              >
                New chat
              </button>
              {!isEmbedded && (
                <button
                  aria-label="Close product assistant"
                  className="rounded p-2 text-indigo-800 hover:bg-amber-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  onClick={() => setIsOpen(false)}
                  type="button"
                >
                  <Icon name="x" className="h-5 w-5" />
                </button>
              )}
            </div>
          </header>

          <div
            aria-live="polite"
            className="flex-1 space-y-3 overflow-y-auto bg-yellow-50 p-4"
            ref={transcriptRef}
          >
            {messages.map((item, index) => (
              <div
                className={`max-w-[88%] rounded-lg px-3 py-2 text-sm leading-6 ${
                  item.role === "user"
                    ? "ml-auto whitespace-pre-wrap bg-indigo-600 text-white"
                    : "mr-auto whitespace-normal border border-amber-100 bg-white text-gray-800"
                }`}
                key={`${index}-${item.role}`}
              >
                {item.role === "assistant" ? (
                  <AssistantMarkdown>{item.content}</AssistantMarkdown>
                ) : (
                  item.content
                )}
              </div>
            ))}
            {isSending && !streamingAnswer && (
              <p className="text-sm text-gray-600" role="status">
                Connecting to the assistant...
              </p>
            )}
            {streamingAnswer && (
              <div
                className="mr-auto max-w-[88%] whitespace-normal rounded-lg border border-amber-100 bg-white px-3 py-2 text-sm leading-6 text-gray-800"
                role="status"
              >
                <AssistantMarkdown>{streamingAnswer}</AssistantMarkdown>
                <span aria-hidden="true" className="animate-pulse">
                  |
                </span>
              </div>
            )}
          </div>

          <div className="border-t border-amber-200 bg-white p-3">
            {error && (
              <p className="mb-2 text-xs text-red-700" role="alert">
                {error}
              </p>
            )}
            <form className="flex items-end gap-2" onSubmit={sendMessage}>
              <label className="sr-only" htmlFor="chatbot-message">
                Ask about products or store policies
              </label>
              <textarea
                className="max-h-24 min-h-10 flex-1 resize-none rounded border border-amber-300 px-3 py-2 text-sm text-gray-900 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                id="chatbot-message"
                maxLength={4000}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    event.currentTarget.form?.requestSubmit();
                  }
                }}
                placeholder="Ask anything..."
                ref={inputRef}
                rows={1}
                value={draft}
              />
              <button
                aria-label="Send message"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-indigo-600 text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-amber-500"
                disabled={!draft.trim() || isSending}
                type="submit"
              >
                <Icon name="chevron-right" className="h-5 w-5" />
              </button>
            </form>
            <Link
              className="mt-2 inline-block text-xs font-medium text-indigo-700 underline decoration-indigo-300 underline-offset-2 hover:text-indigo-900"
              to="/support"
            >
              Contact customer support
            </Link>
          </div>
        </section>
      )}

      {!isEmbedded && (
        <div className="relative">
          {showAttention && !isOpen && (
            <span
              aria-label="New assistant guidance available"
              className="absolute -right-1 -top-1 z-10 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-yellow-50 bg-red-600 px-1 text-[10px] font-bold text-white"
              role="status"
            >
              1
            </span>
          )}
          <button
            aria-expanded={isOpen}
            aria-label={
              isOpen ? "Close product assistant" : "Open product assistant"
            }
            className="flex h-14 items-center gap-2 rounded-full bg-indigo-600 px-5 text-sm font-semibold text-white shadow-lg transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2"
            onClick={() => {
              if (!isOpen) dismissAttention();
              setIsOpen((open) => !open);
            }}
            type="button"
          >
            <Icon name={isOpen ? "x" : "message-circle"} className="h-5 w-5" />
          </button>
        </div>
      )}
    </div>
  );
}
