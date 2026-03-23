import { Router } from "express";
import { createCampaign, listCampaigns, sendCampaign } from "../controllers/campaignsController.js";
import { authRequired } from "../middleware/auth.js";

const router = Router();

router.use(authRequired);
router.get("/", listCampaigns);
router.post("/", createCampaign);
router.post("/:id/send", sendCampaign);

export default router;