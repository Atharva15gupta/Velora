import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockRequest, mockResponse } from "./helpers";

const prisma = { conversation: { findFirst: vi.fn() } };
vi.mock("@workspace/db", () => ({ prisma }));

const getAuth = vi.fn();
vi.mock("@clerk/express", () => ({ getAuth, clerkMiddleware: vi.fn() }));

const { requireWidgetSession, requireDashboardOrWidgetSession } = await import(
  "../src/middlewares/requireWidgetSession"
);
const { createWidgetSessionToken } = await import(
  "../src/utils/widget/sessionToken"
);

const workspace = {
  id: "ws-1",
  userId: "user-1",
  name: "W",
  website: null,
  plan: "STARTER",
};

beforeEach(() => {
  vi.clearAllMocks();
  getAuth.mockReturnValue({ userId: null });
});

const run = async (
  middleware: typeof requireWidgetSession,
  { token, conversationId = "conv-1" }: { token?: string; conversationId?: string },
) => {
  const req = mockRequest({
    params: { conversationId } as never,
    headers: token ? { "x-velora-session": token } : {},
  });
  req.workspace = workspace;
  const res = mockResponse();
  const next = vi.fn();
  await middleware(req, res, next);
  return { req, res, next };
};

describe("requireWidgetSession", () => {
  it("rejects requests without a valid token", async () => {
    const { res, next } = await run(requireWidgetSession, { token: "bogus.sig" });
    expect(res.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });

  it("rejects a conversation the customer does not own", async () => {
    prisma.conversation.findFirst.mockResolvedValue(null);
    const { res, next } = await run(requireWidgetSession, {
      token: createWidgetSessionToken("ws-1", "cust-1"),
    });
    expect(prisma.conversation.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "conv-1", workspaceId: "ws-1", customerId: "cust-1" },
      }),
    );
    expect(res.statusCode).toBe(404);
    expect(next).not.toHaveBeenCalled();
  });

  it("lets the owning customer through", async () => {
    prisma.conversation.findFirst.mockResolvedValue({ id: "conv-1" });
    const { req, next } = await run(requireWidgetSession, {
      token: createWidgetSessionToken("ws-1", "cust-1"),
    });
    expect(next).toHaveBeenCalled();
    expect(req.widgetCustomerId).toBe("cust-1");
  });
});

describe("requireDashboardOrWidgetSession", () => {
  it("lets the workspace owner subscribe without a widget token", async () => {
    getAuth.mockReturnValue({ userId: "user-1" });
    prisma.conversation.findFirst.mockResolvedValue({ id: "conv-1" });
    const { next } = await run(requireDashboardOrWidgetSession, {});
    expect(next).toHaveBeenCalled();
  });

  it("does not let another signed-in user in", async () => {
    getAuth.mockReturnValue({ userId: "someone-else" });
    const { res, next } = await run(requireDashboardOrWidgetSession, {});
    expect(res.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });
});
