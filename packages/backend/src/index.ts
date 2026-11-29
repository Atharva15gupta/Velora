import express from "express";
import type { Express } from "express";
import dotenv from "dotenv";
import cors from "cors";
import cookieParser from "cookie-parser";
import userRouter from "./routes/user.routes";
import workspaceRouter from "./routes/workspace.route";
import resourceRouter from "./routes/resource.route";
import conversationRouter from "./routes/conversation.route";
import customerRouter from "./routes/customer.route";
import messageRouter from "./routes/message.route";
import widgetSettingRouter from "./routes/widgetSetting.route";
import widgetRouter from "./routes/widget.routes";
import analyticsRouter from "./routes/analytics.route";
import subscriptionRouter from "./routes/subscription.route";
import notificationRouter from "./routes/notification.route";
import webhookRouter from "./routes/webhook.route";
import { prisma } from "@workspace/db";
import { clerkAuth } from "./middlewares/auth.middleware";

dotenv.config();

const app: Express = express();

// Number of reverse proxies in front of the API (Vercel/Render/Railway/Nginx = 1).
// Needed so req.ip is the real client IP for rate limiting and geo lookup.
// Set TRUST_PROXY=0 when the API is exposed directly.
const trustProxy = Number(process.env.TRUST_PROXY ?? 1);
app.set("trust proxy", Number.isNaN(trustProxy) ? 1 : trustProxy);

const corsOrigins = (process.env.CORS_ORIGINS ??
  "http://localhost:3000,http://localhost:3001")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

// CORS Configuration
app.use(
  cors({
    origin: corsOrigins,
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH"],
    credentials: true,
  })
);

app.use("/api/v1/webhooks", webhookRouter);

// EventSource can't send an Authorization header, so the dashboard passes its
// short-lived Clerk session token as ?auth_token= on the events stream only.
app.use((req, _res, next) => {
  const token = req.query.auth_token;
  if (
    req.method === "GET" &&
    req.path.endsWith("/events") &&
    typeof token === "string" &&
    !req.headers.authorization
  ) {
    req.headers.authorization = `Bearer ${token}`;
  }
  next();
});

// Clerk auth middleware (parses auth state from Bearer tokens)
app.use(clerkAuth);

// Middleware
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ limit: "10mb", extended: true }));
app.use(cookieParser());

// Server Port
const PORT = process.env.PORT;

app.get("/", async (_req, res) => {
  let prismaUp = false;
  let qdrantUp = false;
  let langGraphInitialized = false;

  try {
    await prisma.$queryRawUnsafe("SELECT 1");
    prismaUp = true;
  } catch (error) {
    console.error("Prisma health check failed:", error);
  }

  try {
    const { getQdrantClient } = await import("./config/qdrant.js");
    const client = await getQdrantClient();
    await client.getCollections();
    qdrantUp = true;
  } catch (error) {
    console.error("Qdrant health check failed:", error);
  }

  try {
    const { getChatbot } = await import("./config/langgraph.js");
    await getChatbot();
    langGraphInitialized = true;
  } catch (error) {
    console.error("LangGraph init check failed:", error);
  }

  const allSystemsUp = prismaUp && qdrantUp && langGraphInitialized;

  res.status(allSystemsUp ? 200 : 503).json({
    message: "Welcome to Velora backend",
    status: allSystemsUp ? "ok" : "degraded",
    services: {
      prisma: prismaUp ? "up" : "down",
      qdrant: qdrantUp ? "up" : "down",
      langGraph: langGraphInitialized ? "initialized" : "not_initialized",
    },
  });
});

// Routes
app.use("/api/v1/auth", userRouter);
app.use("/api/v1/workspace", workspaceRouter);
app.use("/api/v1/workspace", resourceRouter);
app.use("/api/v1/workspace", customerRouter);
app.use("/api/v1/workspace", conversationRouter);
app.use("/api/v1/workspace", messageRouter);
app.use("/api/v1/workspace", widgetSettingRouter);
app.use("/api/v1/workspace", analyticsRouter);
app.use("/api/v1/workspace", notificationRouter);
app.use("/api/v1/widget", widgetRouter);
app.use("/api/v1/subscription", subscriptionRouter);

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`Server is running on Port ${PORT}`);
    console.log(`Local: http://localhost:${PORT}`);
  });
}

export default app;
