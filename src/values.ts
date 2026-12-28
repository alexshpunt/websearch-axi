export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** One line of text, or nothing for an empty or a different value. */
export function text(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return value.replace(/\s+/gu, " ").trim() || undefined;
}

export function isWebUrl(value: string): boolean {
  return /^https?:\/\//iu.test(value) && URL.canParse(value);
}
