import { Router } from "express";
import { verifyAuth } from "../middlewares/auth.middleware";
import {
  createWorkspace,
  getSetupStatus,
  getWorkspace,
  updateWorkspace,
} from "../controllers/workspace.controller";
import { requireWorkspaceAccess } from "../middlewares/requireWorkspace";

const router: Router = Router();

router.post("/create", verifyAuth, createWorkspace);
router.get("/get", verifyAuth, getWorkspace);
router.patch("/update", verifyAuth, updateWorkspace);
router.get("/:workspaceId/setup-status", verifyAuth, requireWorkspaceAccess, getSetupStatus);

export default router;
