import { Router } from "express";
import { OrganizationController } from "../controllers/organization.controller";
import { authenticateToken } from "../middleware/auth.middleware";
import { validateRequest } from "../middleware/validate.middleware";
import { createOrgSchema } from "../utils/validators";

const router = Router();

router.use(authenticateToken);

router.post("/", validateRequest(createOrgSchema), OrganizationController.create);
router.get("/", OrganizationController.list);

export default router;
