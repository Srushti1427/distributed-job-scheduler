import { Router } from "express";
import { QueueController } from "../controllers/queue.controller";
import { authenticateToken } from "../middleware/auth.middleware";
import { validateRequest } from "../middleware/validate.middleware";
import { createQueueSchema, updateQueueSchema } from "../utils/validators";

const router = Router();

router.use(authenticateToken);

router.post("/project/:projectId", validateRequest(createQueueSchema), QueueController.create);
router.get("/project/:projectId", QueueController.listByProject);
router.get("/:id", QueueController.getById);
router.patch("/:id", validateRequest(updateQueueSchema), QueueController.update);
router.patch("/:id/pause", QueueController.pause);
router.patch("/:id/resume", QueueController.resume);

export default router;
