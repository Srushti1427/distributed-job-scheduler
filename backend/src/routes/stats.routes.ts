import { Router } from "express";
import { StatsController } from "../controllers/stats.controller";
import { authenticateToken } from "../middleware/auth.middleware";

const router = Router();

router.use(authenticateToken);
router.get("/overview", StatsController.getOverview);

export default router;
