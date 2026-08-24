import { Router } from "express";
import { WorkerController } from "../controllers/worker.controller";
import { validateRequest } from "../middleware/validate.middleware";
import { registerWorkerSchema, updateWorkerStatusSchema } from "../utils/validators";

const router = Router();

router.post("/", validateRequest(registerWorkerSchema), WorkerController.register);
router.get("/", WorkerController.list);
router.get("/:id", WorkerController.getById);
router.patch("/:id/status", validateRequest(updateWorkerStatusSchema), WorkerController.updateStatus);

export default router;
