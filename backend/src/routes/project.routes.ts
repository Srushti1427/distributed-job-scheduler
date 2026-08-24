import { Router } from "express";
import { ProjectController } from "../controllers/project.controller";
import { authenticateToken } from "../middleware/auth.middleware";
import { validateRequest } from "../middleware/validate.middleware";
import { createProjectSchema } from "../utils/validators";

const router = Router();

router.use(authenticateToken);

router.post("/", validateRequest(createProjectSchema), ProjectController.create);
router.get("/org/:organizationId", ProjectController.listByOrg);
router.get("/:id", ProjectController.getById);

export default router;
