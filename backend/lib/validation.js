export function sanitizeText(value, maxLength = 1000) {
  const text = String(value || "")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .trim();

  if (maxLength > 0 && text.length > maxLength) {
    return text;
  }

  return text;
}

export function sanitizeEmail(value) {
  return sanitizeText(value, 320).toLowerCase();
}

export function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || ""));
}

export function isCuidLike(value) {
  return /^c[a-z0-9]{20,}$/i.test(String(value || ""));
}