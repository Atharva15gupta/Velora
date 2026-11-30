import { axiosInstance } from "../axios";

export type SubscriptionDetails = {
  id: string;
  plan: "STARTER" | "PRO";
  status: "ACTIVE" | "PAST_DUE" | "CANCELLED";
  startedAt: string;
  endsAt: string;
  razorpaySubscriptionId: string | null;
} | null;

export const getSubscriptionDetails = async () => {
    const response = await axiosInstance.get("/subscription/details");
    return response.data as SubscriptionDetails;
};

export const createCheckoutSession = async ({
  plan,
}: {
  plan: "STARTER" | "PRO";
}) => {
  const response = await axiosInstance.post("/subscription/billing/create-checkout", {
    plan,
  });
  return response.data as { subscriptionId: string };
};

/** Cancel at the end of the current billing period (access continues until then). */
export const cancelSubscription = async () => {
  const response = await axiosInstance.post("/subscription/cancel");
  return response.data as SubscriptionDetails;
};
