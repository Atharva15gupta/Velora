import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockRequest, mockResponse } from "./helpers";

const prisma = {
  subscription: { findFirst: vi.fn(), update: vi.fn() },
};
vi.mock("@workspace/db", () => ({ prisma }));

const razorpay = {
  subscriptions: { create: vi.fn(), cancel: vi.fn() },
};
vi.mock("razorpay", () => ({ default: vi.fn(() => razorpay) }));

const { createCheckoutSession, cancelSubscription } = await import(
  "../src/controllers/susbcription.controller"
);
const { getActiveSubscription } = await import(
  "../src/utils/subscriptions/getActiveSubscription"
);

const request = (body: object = {}) => {
  const req = mockRequest({ body });
  req.userId = "user-1";
  return req;
};

const future = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);

beforeEach(() => {
  vi.clearAllMocks();
  process.env.RAZORPAY_STARTER_PLAN_ID = "plan_starter";
  process.env.RAZORPAY_PRO_PLAN_ID = "plan_pro";
});

describe("getActiveSubscription", () => {
  it("counts cancelled subscriptions as active until their period ends", async () => {
    prisma.subscription.findFirst.mockResolvedValue(null);
    await getActiveSubscription("user-1");
    expect(prisma.subscription.findFirst).toHaveBeenCalledWith({
      where: {
        userId: "user-1",
        status: { in: ["ACTIVE", "CANCELLED"] },
        endsAt: { gt: expect.any(Date) },
      },
    });
  });
});

describe("createCheckoutSession", () => {
  it("rejects unknown plans", async () => {
    const res = mockResponse();
    await createCheckoutSession(request({ plan: "ENTERPRISE" }), res);
    expect(res.statusCode).toBe(400);
    expect(razorpay.subscriptions.create).not.toHaveBeenCalled();
  });

  it("does not start a second subscription for a paying customer", async () => {
    prisma.subscription.findFirst.mockResolvedValue({ status: "ACTIVE", endsAt: future });
    const res = mockResponse();
    await createCheckoutSession(request({ plan: "STARTER" }), res);
    expect(res.statusCode).toBe(409);
    expect(razorpay.subscriptions.create).not.toHaveBeenCalled();
  });

  it("creates a Razorpay subscription for the chosen plan", async () => {
    prisma.subscription.findFirst.mockResolvedValue(null);
    razorpay.subscriptions.create.mockResolvedValue({ id: "sub_new" });
    const res = mockResponse();
    await createCheckoutSession(request({ plan: "STARTER" }), res);
    expect(razorpay.subscriptions.create).toHaveBeenCalledWith(
      expect.objectContaining({
        plan_id: "plan_starter",
        notes: { userId: "user-1", plan: "STARTER" },
      }),
    );
    expect(res.body).toEqual({ subscriptionId: "sub_new" });
  });
});

describe("cancelSubscription", () => {
  it("cancels at the end of the billing period and keeps the end date", async () => {
    prisma.subscription.findFirst.mockResolvedValue({
      id: "s1",
      status: "ACTIVE",
      endsAt: future,
      razorpaySubscriptionId: "sub_1",
    });
    prisma.subscription.update.mockResolvedValue({ id: "s1", status: "CANCELLED", endsAt: future });
    const res = mockResponse();
    await cancelSubscription(request(), res);

    expect(razorpay.subscriptions.cancel).toHaveBeenCalledWith("sub_1", true);
    expect(prisma.subscription.update).toHaveBeenCalledWith({
      where: { id: "s1" },
      data: { status: "CANCELLED" },
    });
    expect(res.statusCode).toBe(200);
  });

  it("leaves the subscription alone if Razorpay refuses", async () => {
    prisma.subscription.findFirst.mockResolvedValue({
      id: "s1",
      status: "ACTIVE",
      endsAt: future,
      razorpaySubscriptionId: "sub_1",
    });
    razorpay.subscriptions.cancel.mockRejectedValue({
      error: { description: "Subscription is in its final cycle" },
    });
    const res = mockResponse();
    await cancelSubscription(request(), res);

    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({ error: "Subscription is in its final cycle" });
    expect(prisma.subscription.update).not.toHaveBeenCalled();
  });

  it("returns 404 when there is nothing to cancel", async () => {
    prisma.subscription.findFirst.mockResolvedValue(null);
    const res = mockResponse();
    await cancelSubscription(request(), res);
    expect(res.statusCode).toBe(404);
  });
});
