import { AIMessage, AIMessageChunk, HumanMessage } from "@langchain/core/messages";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockRequest } from "./helpers";

const chatbot = {
  stream: vi.fn(),
  invoke: vi.fn(),
  getState: vi.fn(),
  updateState: vi.fn(),
};
vi.mock("../src/config/langgraph", () => ({ getChatbot: async () => chatbot }));

const publishConversationEvent = vi.fn();
vi.mock("../src/services/conversationEvents.service", () => ({
  publishConversationEvent,
}));

const prisma = {
  conversation: { findUnique: vi.fn() },
  customer: { findUnique: vi.fn() },
};
vi.mock("@workspace/db", () => ({ prisma }));

const { replyToWidgetMessage } = await import("../src/services/widgetReply.service");
const { streamMessage } = await import("../src/controllers/message.controller");

const conversation = { id: "conv-1", threadId: "thread-1", status: "unresolved" };

/** Async iterable of [chunk, metadata] pairs, like LangGraph's "messages" stream. */
const fakeStream = (items: Array<[unknown, { langgraph_node: string }]>) => ({
  async *[Symbol.asyncIterator]() {
    for (const item of items) yield item;
  },
});

beforeEach(() => vi.clearAllMocks());

describe("replyToWidgetMessage", () => {
  it("streams only text written by the AI node and returns the saved reply", async () => {
    chatbot.stream.mockResolvedValue(
      fakeStream([
        [new AIMessageChunk({ content: "Let me " }), { langgraph_node: "llmCall" }],
        [new AIMessageChunk({ content: "check." }), { langgraph_node: "llmCall" }],
        [new AIMessageChunk({ content: "raw search results" }), { langgraph_node: "toolNode" }],
        [new AIMessageChunk({ content: "" }), { langgraph_node: "llmCall" }],
        [new AIMessageChunk({ content: [{ type: "text", text: "Plans start at $9." }] }), { langgraph_node: "llmCall" }],
      ]),
    );
    chatbot.getState.mockResolvedValue({
      values: {
        messages: [
          new HumanMessage("How much?"),
          new AIMessage("Plans start at $9."),
        ],
      },
    });

    const tokens: string[] = [];
    const result = await replyToWidgetMessage({
      workspaceId: "ws-1",
      conversation,
      message: "How much?",
      onToken: (text) => tokens.push(text),
    });

    expect(tokens).toEqual(["Let me ", "check.", "Plans start at $9."]);
    expect(result).toEqual({ status: "ok", reply: "Plans start at $9." });
    expect(chatbot.stream).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ streamMode: "messages" }),
    );
    expect(publishConversationEvent).toHaveBeenCalledWith({
      type: "message",
      conversationId: "conv-1",
    });
  });

  it("hands escalated chats to a human without calling the AI", async () => {
    const result = await replyToWidgetMessage({
      workspaceId: "ws-1",
      conversation: { ...conversation, status: "escalated" },
      message: "Hello?",
      onToken: vi.fn(),
    });
    expect(result).toEqual({ status: "human_takeover", reply: null });
    expect(chatbot.stream).not.toHaveBeenCalled();
    expect(chatbot.updateState).toHaveBeenCalled();
  });

  it("saves and returns a fallback reply when the AI fails", async () => {
    chatbot.stream.mockRejectedValue(new Error("model down"));
    const result = await replyToWidgetMessage({
      workspaceId: "ws-1",
      conversation,
      message: "hi",
      onToken: vi.fn(),
    });
    expect(result).toEqual({ status: "ok", reply: "Hello! How can I help you today?" });
    expect(chatbot.updateState).toHaveBeenCalled();
  });

  it("waits for the full reply when not streaming", async () => {
    chatbot.invoke.mockResolvedValue({
      messages: [new HumanMessage("Q"), new AIMessage("Answer")],
    });
    const result = await replyToWidgetMessage({
      workspaceId: "ws-1",
      conversation,
      message: "Q",
    });
    expect(result).toEqual({ status: "ok", reply: "Answer" });
    expect(chatbot.stream).not.toHaveBeenCalled();
  });
});

describe("streamMessage endpoint", () => {
  it("writes token events and a final done event", async () => {
    prisma.conversation.findUnique.mockResolvedValue({
      ...conversation,
      workspaceId: "ws-1",
      customerId: "cust-1",
    });
    prisma.customer.findUnique.mockResolvedValue({ expiresAt: null });
    chatbot.stream.mockResolvedValue(
      fakeStream([[new AIMessageChunk({ content: "Hi!" }), { langgraph_node: "llmCall" }]]),
    );
    chatbot.getState.mockResolvedValue({
      values: { messages: [new AIMessage("Hi!")] },
    });

    const req = mockRequest({
      params: { conversationId: "conv-1" } as never,
      body: { message: "hello there" },
    });
    req.workspace = { id: "ws-1", userId: "u", name: "W", website: null, plan: "STARTER" };

    const written: string[] = [];
    const res = {
      writableEnded: false,
      setHeader: vi.fn(),
      status: vi.fn(),
      flushHeaders: vi.fn(),
      write: vi.fn((chunk: string) => written.push(chunk)),
      end: vi.fn(),
      json: vi.fn(),
    };
    res.status.mockReturnValue(res);

    await streamMessage(req, res as never);

    expect(res.setHeader).toHaveBeenCalledWith("Content-Type", "text/event-stream");
    expect(written).toEqual([
      `event: token\ndata: ${JSON.stringify({ text: "Hi!" })}\n\n`,
      `event: done\ndata: ${JSON.stringify({ reply: "Hi!", status: "ok" })}\n\n`,
    ]);
    expect(res.end).toHaveBeenCalled();
  });

  it("returns normal JSON errors before streaming starts", async () => {
    const req = mockRequest({
      params: { conversationId: "conv-1" } as never,
      body: { message: "" },
    });
    req.workspace = { id: "ws-1", userId: "u", name: "W", website: null, plan: "STARTER" };
    const res = { status: vi.fn(), json: vi.fn(), setHeader: vi.fn() };
    res.status.mockReturnValue(res);

    await streamMessage(req, res as never);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.setHeader).not.toHaveBeenCalled();
  });
});
