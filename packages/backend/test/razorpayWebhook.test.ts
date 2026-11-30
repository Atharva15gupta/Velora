import crypto from "crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockRequest, mockResponse } from "./helpers";

const prisma = {
  $transaction: vi.fn(async (ops: unknown[]) => ops),
  subscription: {
    upsert: vi.fn((args: unknown) => ({ op: "upsert", args })),
    findUnique: vi.fn(),
    updateMany: vi.fn(),
  },
  workspace: {
    updateMany: vi.fn((args: unknown) => ({ op: "workspace", args })),
  },
};
vi.mock("@workspace/db", () => ({ prisma }));
vi.mock("../src/services/deleteUserData.service", () => ({
  deleteUserData: vi.fn(),
}));

const { razorpayWebhook } = await import("../src/controllers/webhook.controller");

const SECRET = "whsec-test";

const signed = (event: object, signature?: string) => {
  const body = Buffer.from(JSON.stringify(event));
  const sig =
    signature ??
    crypto.createHmac("sha256", SECRET).update(body.toString("utf8")).digest("hex");
  return mockRequest({ body, headers: { "x-razorpay-signature": sig } });
};

const charged = {
  event: "subscription.charged",
  payload: {
    subscription: {
      entity: {
        id: "sub_1",
        current_end: 1_800_000_000,
        notes: { userId: "user-1", plan: "PRO" },
      },
    },
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  process.env.RAZORPAY_WEBHOOK_SECRET = SECRET;
});

describe("razorpayWebhook", () => {
  it("rejects a bad signature without touching the database", async () => {
    const res = mockResponse();
    await razorpayWebhook(signed(charged, "0".repeat(64)), res);
    expect(res.statusCode).toBe(400);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("rejects a missing signature", async () => {
    const req = signed(charged);
    req.headers = {};
    const res = mockResponse();
    await razorpayWebhook(req, res);
    expect(res.statusCode).toBe(400);
  });

  it("activates the plan on both the subscription and the workspace", async () => {
    const res = mockResponse();
    await razorpayWebhook(signed(charged), res);
    expect(res.statusCode).toBe(200);
    expect(prisma.subscription.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({ plan: "PRO", status: "ACTIVE" }),
      }),
    );
    expect(prisma.workspace.updateMany).toHaveBeenCalledWith({
      where: { userId: "user-1" },
      data: { plan: "PRO" },
    });
  });

  it("moves the workspace back to Starter when cancelled", async () => {
    prisma.subscription.findUnique.mockResolvedValue({ userId: "user-1" });
    const res = mockResponse();
    await razorpayWebhook(
      signed({
        event: "subscription.cancelled",
        payload: { subscription: { entity: { id: "sub_1" } } },
      }),
      res,
    );
    expect(prisma.subscription.updateMany).toHaveBeenCalledWith({
      where: { razorpaySubscriptionId: "sub_1" },
      data: { status: "CANCELLED" },
    });
    expect(prisma.workspace.updateMany).toHaveBeenCalledWith({
      where: { userId: "user-1" },
      data: { plan: "STARTER" },
    });
  });
});
