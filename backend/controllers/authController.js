import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { config } from "../config.js";
import { appError } from "../lib/errors.js";
import { prisma } from "../lib/prisma.js";
import { generateUniqueReferralCode } from "../lib/referral.js";
import { isValidEmail, sanitizeEmail, sanitizeText } from "../lib/validation.js";

function signToken(userId) {
  return jwt.sign({ userId }, config.jwtSecret, { expiresIn: "7d" });
}

export async function register(req, res, next) {
  try {
    const email = sanitizeEmail(req.body.email);
    const password = String(req.body.password || "");
    const referralCode = sanitizeText(req.body.referralCode, 24).toUpperCase();

    if (!email || !password) {
      return next(appError(400, "Email and password are required", "AUTH_VALIDATION_ERROR"));
    }

    if (!isValidEmail(email)) {
      return next(appError(400, "Invalid email format", "AUTH_INVALID_EMAIL"));
    }

    if (password.length < 8) {
      return next(appError(400, "Password must be at least 8 characters", "AUTH_WEAK_PASSWORD"));
    }

    if (password.length > 72) {
      return next(appError(400, "Password is too long", "AUTH_INVALID_PASSWORD"));
    }

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      return next(appError(409, "Email already registered", "AUTH_EMAIL_EXISTS"));
    }

    let referredBy = null;
    if (referralCode) {
      const referrer = await prisma.user.findUnique({ where: { referralCode } });
      if (!referrer) {
        return next(appError(400, "Referral code is invalid", "AUTH_INVALID_REFERRAL"));
      }
      referredBy = referrer.id;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const ownReferralCode = await generateUniqueReferralCode(prisma);

    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        referralCode: ownReferralCode,
        referredBy
      }
    });

    const token = signToken(user.id);
    return res.status(201).json({
      token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        referralCode: user.referralCode,
        referredBy: user.referredBy
      }
    });
  } catch (error) {
    return next(error);
  }
}

export async function login(req, res, next) {
  try {
    const email = sanitizeEmail(req.body.email);
    const password = String(req.body.password || "");

    if (!email || !password) {
      return next(appError(400, "Email and password are required", "AUTH_VALIDATION_ERROR"));
    }

    if (!isValidEmail(email)) {
      return next(appError(400, "Invalid email format", "AUTH_INVALID_EMAIL"));
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return next(appError(401, "Invalid credentials", "AUTH_INVALID_CREDENTIALS"));
    }

    const validPassword = await bcrypt.compare(password, user.passwordHash);
    if (!validPassword) {
      return next(appError(401, "Invalid credentials", "AUTH_INVALID_CREDENTIALS"));
    }

    const token = signToken(user.id);
    return res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        referralCode: user.referralCode,
        referredBy: user.referredBy
      }
    });
  } catch (error) {
    return next(error);
  }
}

export async function getMe(req, res, next) {
  try {
    const [leadCount, campaignCount] = await Promise.all([
      prisma.lead.count({ where: { userId: req.user.id } }),
      prisma.campaign.count({ where: { userId: req.user.id } })
    ]);

    return res.json({
      id: req.user.id,
      email: req.user.email,
      role: req.user.role,
      referralCode: req.user.referralCode,
      referredBy: req.user.referredBy,
      leadCount,
      campaignCount
    });
  } catch (error) {
    return next(error);
  }
}