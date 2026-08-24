import { Router } from "express";
import authRoutes from "./auth.routes";
import organizationRoutes from "./organization.routes";
import projectRoutes from "./project.routes";
import queueRoutes from "./queue.routes";
import jobRoutes from "./job.routes";
import workerRoutes from "./worker.routes";
import statsRoutes from "./stats.routes";

const router = Router();

router.use("/auth", authRoutes);
router.use("/organizations", organizationRoutes);
router.use("/projects", projectRoutes);
router.use("/queues", queueRoutes);
router.use("/jobs", jobRoutes);
router.use("/workers", workerRoutes);
router.use("/stats", statsRoutes);

export default router;
