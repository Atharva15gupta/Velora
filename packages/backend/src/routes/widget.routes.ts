import { Router } from "express";
import { identifyCustomer, initWidget } from "../controllers/widget.controller";
import { requireWorkspacePublic } from "../middlewares/requireWorkspace";
import { requireWidgetSession } from "../middlewares/requireWidgetSession";
import { identifyLimiter, widgetReadLimiter } from "../middlewares/rateLimit";

const route: Router = Router();

route.get("/init/:workspaceId", widgetReadLimiter, requireWorkspacePublic, initWidget);
route.post(
  "/:workspaceId/identify",
  identifyLimiter,
  requireWorkspacePublic,
  requireWidgetSession,
  identifyCustomer
);

export default route;
