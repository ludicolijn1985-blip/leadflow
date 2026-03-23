import { Router } from "express";
import { createLead, deleteLead, listLeads, updateLead } from "../controllers/leadsController.js";
import { authRequired } from "../middleware/auth.js";

const router = Router();

router.use(authRequired);
router.get("/", listLeads);
router.post("/", createLead);
router.put("/:id", updateLead);
router.delete("/:id", deleteLead);

export default router;