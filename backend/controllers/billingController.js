import { config } from "../config.js";
import { appError } from "../lib/errors.js";
import { logInfo, logWarn } from "../lib/logger.js";
import { prisma } from "../lib/prisma.js";
import { stripe } from "../lib/stripe.js";
import { isCuidLike } from "../lib/validation.js";
const HANDLED_EVENTS = new Set(["checkout.session.completed", "invoice.payment_succeeded"]);

async function markEventProcessed(eventId) {
  try {
    await prisma.webhookEvent.create({ data: { id: eventId } });
    return true;
  } catch (error) {
    if (error.code === "P2002") {
      return false;
    }
    throw error;
  }
}

async function upgradeUserToProById(userId) {
  if (!userId) {
    return;
  }

  await prisma.user.update({
    where: { id: userId },
    data: { role: "PRO" }
  });
}

async function upgradeUserToProByCustomer(customerId) {
  if (!customerId) {
    return;
  }

  const user = await prisma.user.findFirst({ where: { stripeCustomerId: customerId } });
  if (!user) {
    return;
  }

  await upgradeUserToProById(user.id);
}

export async function createCheckoutSession(req, res, next) {
  try {
    if (!isCuidLike(req.user.id)) {
      return next(appError(400, "Invalid user context for billing", "BILLING_INVALID_USER"));
    }

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      success_url: `${config.frontendUrl}/dashboard?upgrade=success`,
      cancel_url: `${config.frontendUrl}/dashboard?upgrade=cancelled`,
      client_reference_id: req.user.id,
      customer_email: req.user.email,
      metadata: { userId: req.user.id },
      line_items: [
        {
          quantity: 1,
          price: config.stripePriceId
        }
      ]
    });

    if (!session.url) {
      return next(appError(502, "Failed to create checkout session", "BILLING_SESSION_FAILED"));
    }

    return res.json({ url: session.url });
  } catch (error) {
    error.status = error.status || 502;
    error.code = error.code || "BILLING_STRIPE_ERROR";
    return next(error);
  }
}

export async function handleStripeWebhook(req, res, next) {
  try {
    const signature = req.headers["stripe-signature"];
    if (!signature) {
      return next(appError(400, "Missing Stripe signature", "BILLING_MISSING_SIGNATURE"));
    }

    const event = stripe.webhooks.constructEvent(req.body, signature, config.stripeWebhookSecret);
    logInfo("Stripe webhook received", { eventId: event.id, eventType: event.type });

    if (!HANDLED_EVENTS.has(event.type)) {
      logWarn("Stripe webhook ignored", { eventId: event.id, eventType: event.type });
      return res.json({ received: true, ignored: true });
    }

    const shouldProcess = await markEventProcessed(event.id);

    if (!shouldProcess) {
      logWarn("Stripe webhook duplicate ignored", { eventId: event.id, eventType: event.type });
      return res.json({ received: true, duplicate: true });
    }

    if (event.type === "checkout.session.completed") {
      const session = event.data.object;
      const userId = session.metadata?.userId || session.client_reference_id;
      if (userId) {
        await upgradeUserToProById(userId);
      }

      if (userId && session.customer) {
        await prisma.user.update({
          where: { id: userId },
          data: { stripeCustomerId: String(session.customer) }
        });
      }

      logInfo("User upgraded from checkout session", { eventId: event.id, userId });
    }

    if (event.type === "invoice.payment_succeeded") {
      const invoice = event.data.object;
      const customerId = invoice.customer ? String(invoice.customer) : "";
      await upgradeUserToProByCustomer(customerId);
      logInfo("User upgraded from invoice payment", { eventId: event.id, customerId });
    }

    return res.json({ received: true });
  } catch (error) {
    if (error.type && error.type.startsWith("Stripe")) {
      return next(appError(400, "Invalid Stripe webhook payload", "BILLING_WEBHOOK_INVALID"));
    }

    error.status = error.status || 500;
    error.code = error.code || "BILLING_WEBHOOK_ERROR";
    return next(error);
  }
}