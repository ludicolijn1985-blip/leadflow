import { prisma } from "../lib/prisma.js";
import { appError } from "../lib/errors.js";
import { isCuidLike, isValidEmail, sanitizeEmail, sanitizeText } from "../lib/validation.js";

async function assertLeadLimit(userId, role, incoming = 1) {
  if (role === "PRO") {
    return;
  }

  const current = await prisma.lead.count({ where: { userId } });
  if (current + incoming > 5) {
    throw appError(403, "Free plan limit reached (5 leads)", "LEADS_LIMIT_REACHED");
  }
}

export async function listLeads(req, res, next) {
  try {
    const leads = await prisma.lead.findMany({
      where: { userId: req.user.id },
      orderBy: { id: "desc" }
    });
    return res.json(leads);
  } catch (error) {
    return next(error);
  }
}

export async function createLead(req, res, next) {
  try {
    const name = sanitizeText(req.body.name, 120);
    const email = sanitizeEmail(req.body.email);
    const status = sanitizeText(req.body.status || "NEW", 60);
    if (!name || !email) {
      return next(appError(400, "Name and email are required", "LEADS_VALIDATION_ERROR"));
    }

    if (!isValidEmail(email)) {
      return next(appError(400, "Invalid email format", "LEADS_INVALID_EMAIL"));
    }

    if (!status) {
      return next(appError(400, "Lead status is required", "LEADS_VALIDATION_ERROR"));
    }

    if (name.length > 120 || status.length > 60) {
      return next(appError(400, "Lead payload exceeds allowed size", "LEADS_VALIDATION_ERROR"));
    }

    await assertLeadLimit(req.user.id, req.user.role, 1);

    const lead = await prisma.lead.create({
      data: {
        userId: req.user.id,
        name,
        email,
        status
      }
    });

    return res.status(201).json(lead);
  } catch (error) {
    return next(error);
  }
}

export async function updateLead(req, res, next) {
  try {
    const { id } = req.params;
    if (!isCuidLike(id)) {
      return next(appError(400, "Invalid lead id", "LEADS_INVALID_ID"));
    }

    const lead = await prisma.lead.findUnique({ where: { id } });

    if (!lead || lead.userId !== req.user.id) {
      return next(appError(404, "Lead not found", "LEADS_NOT_FOUND"));
    }

    const nextName = req.body.name === undefined ? lead.name : sanitizeText(req.body.name, 120);
    const nextEmail = req.body.email === undefined ? lead.email : sanitizeEmail(req.body.email);
    const nextStatus = req.body.status === undefined ? lead.status : sanitizeText(req.body.status, 60);

    if (!nextName || !nextEmail || !nextStatus) {
      return next(appError(400, "Name, email, and status cannot be empty", "LEADS_VALIDATION_ERROR"));
    }

    if (!isValidEmail(nextEmail)) {
      return next(appError(400, "Invalid email format", "LEADS_INVALID_EMAIL"));
    }

    if (nextName.length > 120 || nextStatus.length > 60) {
      return next(appError(400, "Lead payload exceeds allowed size", "LEADS_VALIDATION_ERROR"));
    }

    const updated = await prisma.lead.update({
      where: { id },
      data: {
        name: nextName,
        email: nextEmail,
        status: nextStatus
      }
    });

    return res.json(updated);
  } catch (error) {
    return next(error);
  }
}

export async function deleteLead(req, res, next) {
  try {
    const { id } = req.params;
    if (!isCuidLike(id)) {
      return next(appError(400, "Invalid lead id", "LEADS_INVALID_ID"));
    }

    const lead = await prisma.lead.findUnique({ where: { id } });

    if (!lead || lead.userId !== req.user.id) {
      return next(appError(404, "Lead not found", "LEADS_NOT_FOUND"));
    }

    await prisma.lead.delete({ where: { id } });
    return res.status(204).send();
  } catch (error) {
    return next(error);
  }
}

export async function canAddLeads(userId, role, incoming) {
  if (!Number.isInteger(incoming) || incoming <= 0) {
    throw appError(400, "Invalid lead import size", "LEADS_INVALID_IMPORT_SIZE");
  }

  await assertLeadLimit(userId, role, incoming);
}