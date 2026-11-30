import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockRequest, mockResponse } from "./helpers";

const prisma = {
  conversation: { findFirst: vi.fn(), update: vi.fn(), delete: vi.fn() },
  notification: { deleteMany: vi.fn() },
  customer: { delete: vi.fn() },
};
vi.mock("@workspace/db", () => ({
  prisma,
  ConversationStatus: {
    unresolved: "unresolved",
    escalated: "escalated",
    resolved: "resolved",
  },
}));
vi.mock("../src/config/langgraph", () => ({ getChatbot: vi.fn() }));
vi.mock("../src/utils/messages/deleteLangGraphThread", () => ({
  deleteLangGraphThread: vi.fn(),
}));

const { updateConversationStatus, deleteConversation } = await import(
  "../src/controllers/conversation.controller"
);

beforeEach(() => vi.clearAllMocks());

const request = (body: object = {}) => {
  const req = mockRequest({ params: { conversationId: "conv-1" } as never, body });
  req.userId = "user-1";
  return req;
};

describe("conversation ownership", () => {
  it("only looks up conversations in the caller's own workspace", async () => {
    prisma.conversation.findFirst.mockResolvedValue(null);
    const res = mockResponse();
    await updateConversationStatus(request({ status: "resolved" }), res);
    expect(prisma.conversation.findFirst).toHaveBeenCalledWith({
      where: { id: "conv-1", workspace: { userId: "user-1" } },
    });
    expect(res.statusCode).toBe(404);
    expect(prisma.conversation.update).not.toHaveBeenCalled();
  });

  it("rejects unknown statuses before touching the database", async () => {
    const res = mockResponse();
    await updateConversationStatus(request({ status: "deleted" }), res);
    expect(res.statusCode).toBe(400);
    expect(prisma.conversation.findFirst).not.toHaveBeenCalled();
  });

  it("refuses to delete another workspace's conversation", async () => {
    prisma.conversation.findFirst.mockResolvedValue(null);
    const res = mockResponse();
    await deleteConversation(request(), res);
    expect(res.statusCode).toBe(404);
    expect(prisma.conversation.delete).not.toHaveBeenCalled();
    expect(prisma.customer.delete).not.toHaveBeenCalled();
  });
});
