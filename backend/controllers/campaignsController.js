import { prisma } from "../lib/prisma.js";
import { appError } from "../lib/errors.js";
import { sendBulkEmail } from "../lib/mailer.js";
import { isCuidLike, sanitizeText } from "../lib/validation.js";

export async function listCampaigns(req, res, next) {
  try {
    const campaigns = await prisma.campaign.findMany({
      where: { userId: req.user.id },
      orderBy: { id: "desc" }
    });
    return res.json(campaigns);
  } catch (error) {
    return next(error);
  }
}

export async function createCampaign(req, res, next) {
  try {
    const name = sanitizeText(req.body.name, 140);
    const subject = sanitizeText(req.body.subject, 200);
    const body = sanitizeText(req.body.body, 20000);
    if (!name || !subject || !body) {
      return next(appError(400, "Name, subject, and body are required", "CAMPAIGN_VALIDATION_ERROR"));
    }

    if (name.length > 140 || subject.length > 200 || body.length > 20000) {
      return next(appError(400, "Campaign payload exceeds allowed size", "CAMPAIGN_VALIDATION_ERROR"));
    }

    const campaign = await prisma.campaign.create({
      data: {
        userId: req.user.id,
        name,
        subject,
        body
      }
    });

    return res.status(201).json(campaign);
  } catch (error) {
    return next(error);
  }
}

export async function sendCampaign(req, res, next) {
  try {
    const { id } = req.params;
    if (!isCuidLike(id)) {
      return next(appError(400, "Invalid campaign id", "CAMPAIGN_INVALID_ID"));
    }

    const campaign = await prisma.campaign.findUnique({ where: { id } });

    if (!campaign || campaign.userId !== req.user.id) {
      return next(appError(404, "Campaign not found", "CAMPAIGN_NOT_FOUND"));
    }

    const leads = await prisma.lead.findMany({
      where: { userId: req.user.id },
      select: { email: true }
    });

    if (leads.length === 0) {
      return next(appError(400, "No leads available for sending", "CAMPAIGN_NO_LEADS"));
    }

    const result = await sendBulkEmail({
      recipients: leads.map((lead) => lead.email),
      subject: campaign.subject,
      html: campaign.body
    });

    return res.json(result);
  } catch (error) {
    return next(error);
  }
}