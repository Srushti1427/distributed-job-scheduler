import { Router } from "express";
import { JobController } from "../controllers/job.controller";
import { authenticateToken } from "../middleware/auth.middleware";
import { validateRequest } from "../middleware/validate.middleware";
import { createJobSchema, createBatchSchema } from "../utils/validators";

const router = Router();

router.use(authenticateToken);

router.get("/dlq/entries", JobController.listDLQ);
router.post("/dlq/:id/replay", JobController.replayDLQ);

router.post("/queue/:queueId/batch", validateRequest(createBatchSchema), JobController.createBatch);
router.post("/queue/:queueId", validateRequest(createJobSchema), JobController.create);
router.get("/queue/:queueId", JobController.listByQueue);
router.get("/:id", JobController.getById);
router.patch("/:id/cancel", JobController.cancel);

export default router;
