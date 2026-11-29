import { NextFunction, Request, Response, Router } from "express";
import multer from "multer";
import path from "path";
import { randomUUID } from "crypto";
import {
  ALLOWED_UPLOAD_EXTENSIONS,
  MAX_UPLOAD_BYTES,
} from "../constants/limits";
import {
  createFileResource,
  createWebResource,
  deleteResource,
  getAllResources,
  recrawlWebResource,
  toggleResource,
} from "../controllers/resource.controller";
import { requireWorkspaceAccess } from "../middlewares/requireWorkspace";
import { requireActiveSubscription } from "../middlewares/requireSubscription";
import { verifyAuth } from "../middlewares/auth.middleware";
import fs from "fs";

const router: Router = Router();
const uploadDir = "uploads";

fs.mkdirSync(uploadDir, { recursive: true });

const getExtension = (filename: string) => path.extname(filename).toLowerCase();

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  // Never use the client-supplied name on disk; keep only the (validated) extension.
  filename: (_req, file, cb) =>
    cb(null, `${randomUUID()}${getExtension(file.originalname)}`),
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_UPLOAD_EXTENSIONS.includes(getExtension(file.originalname))) {
      cb(null, true);
    } else {
      cb(new Error(`Only ${ALLOWED_UPLOAD_EXTENSIONS.join(", ")} files are supported`));
    }
  },
});

// Turn multer errors (too large, wrong type) into a 400 JSON response.
const uploadSingleFile = (req: Request, res: Response, next: NextFunction) => {
  upload.single("file")(req, res, (error: unknown) => {
    if (!error) return next();
    const message =
      error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE"
        ? `File is too large (max ${MAX_UPLOAD_BYTES / (1024 * 1024)} MB)`
        : error instanceof Error
          ? error.message
          : "Invalid upload";
    return res.status(400).json({ success: false, message });
  });
};

router.use(
  "/:workspaceId/resources",
  verifyAuth,
  requireWorkspaceAccess
);

// File Resource Routes
router.post("/:workspaceId/resources/file", requireActiveSubscription, uploadSingleFile, createFileResource);

// Web Resource Routes
router.post("/:workspaceId/resources/web", requireActiveSubscription, createWebResource);
router.post("/:workspaceId/resources/:resourceId/recrawl", requireActiveSubscription, recrawlWebResource);

// Other Resource Routes
router.get("/:workspaceId/resources", getAllResources);
router.patch("/:workspaceId/resources/:resourceId/toggle", toggleResource);
router.delete("/:workspaceId/resources/:resourceId", deleteResource);

export default router;
