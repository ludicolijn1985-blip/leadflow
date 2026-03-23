import { Router } from "express";
import { createCheckoutSession } from "../controllers/billingController.js";
import { authRequired } from "../middleware/auth.js";

const router = Router();

router.post("/checkout-session", authRequired, createCheckoutSession);

export default router;