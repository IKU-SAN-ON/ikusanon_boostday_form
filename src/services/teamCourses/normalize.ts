export function cleanText(
  value: string,
  maxLength: number,
  label: string,
): string {
  const cleaned = value.trim().replace(/\s+/g, " ");
  if (!cleaned || cleaned.length > maxLength) {
    throw new Error(`${label} must be between 1 and ${maxLength} characters.`);
  }
  return cleaned;
}

/** Case/width/whitespace-insensitive identity for topic proposals. */
export function normalizeTopicText(value: string): string {
  return value.normalize("NFKC").toLowerCase().trim().replace(/\s+/g, " ");
}
