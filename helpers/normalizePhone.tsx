/**
 * Normalises a South African mobile number to E.164 (+27XXXXXXXXX).
 * Returns null when the input cannot be read as a valid mobile number.
 *
 * Accepts: 082 555 0112, 0825550112, 27825550112, +27 82 555 0112,
 * and already-international numbers for other countries (+44..., +1...).
 */
export const normalizePhone = (raw: string): string | null => {
  if (!raw) return null;

  const hadPlus = raw.trim().startsWith("+");
  const digits = raw.replace(/[^\d]/g, "");
  if (digits.length === 0) return null;

  // Local SA format: 0XXXXXXXXX (10 digits starting with 0)
  if (!hadPlus && digits.length === 10 && digits.startsWith("0")) {
    return `+27${digits.slice(1)}`;
  }

  // SA country code without the plus: 27XXXXXXXXX (11 digits)
  if (digits.length === 11 && digits.startsWith("27")) {
    return `+${digits}`;
  }

  // Already international, or another country's number.
  if (hadPlus && digits.length >= 8 && digits.length <= 15) {
    return `+${digits}`;
  }

  // Bare 9-digit SA number with the leading zero dropped (825550112)
  if (!hadPlus && digits.length === 9 && !digits.startsWith("0")) {
    return `+27${digits}`;
  }

  return null;
};