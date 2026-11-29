import { rateLimit } from "express-rate-limit";

/**
 * Rate limits for the public (widget-facing) endpoints. These protect against
 * runaway LLM costs and against someone exhausting a workspace's quota.
 *
 * Note: the default store is in-memory, so limits are per server instance.
 * Use a shared store (e.g. rate-limit-redis) when running multiple instances.
 */

const json429 = (message: string) => ({
  standardHeaders: "draft-8" as const,
  legacyHeaders: false,
  message: { message },
});

// Starting a conversation creates a customer + an LLM call.
export const startConversationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  ...json429("Too many new conversations. Please try again later."),
});

// Each message is an LLM call.
export const widgetMessageLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  ...json429("You're sending messages too quickly. Please wait a moment."),
});

// Identify triggers a geo-IP lookup.
export const identifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  ...json429("Too many attempts. Please try again later."),
});

// Cheap reads (init, history, last message, events).
export const widgetReadLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  ...json429("Too many requests. Please slow down."),
});
