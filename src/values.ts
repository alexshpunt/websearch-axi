export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function records(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

/** One line of text, or nothing for an empty or a different value. */
export function text(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return value.replace(/\s+/gu, " ").trim() || undefined;
}

export function isWebUrl(value: string): boolean {
  return /^https?:\/\//iu.test(value) && URL.canParse(value);
}

/** The day of a time such as `2026-11-06T12:28:05`. */
export function day(value: unknown): string | undefined {
  return text(value)?.slice(0, 10);
}

/** Such as `20x10`, or nothing without both numbers. */
export function size(width: unknown, height: unknown): string | undefined {
  return Number(width) > 0 && Number(height) > 0 ? `${width}x${height}` : undefined;
}
