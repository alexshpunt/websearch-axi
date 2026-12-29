import { isRecord, text } from "./values.ts";

const TIMEOUT_MS = 30_000;

interface Request {
  /** The name of the service in the errors. */
  service: string;
  headers: Record<string, string>;
  /** With a body the request is a POST. */
  body?: Record<string, unknown>;
}

function reasonIn(answer: unknown): string | undefined {
  if (!isRecord(answer)) return undefined;
  const { message, error, detail } = answer;
  return text(message) ?? text(error) ?? text(detail) ?? reasonIn(error) ?? reasonIn(detail);
}

export async function request(
  url: string,
  { service, headers, body }: Request,
): Promise<Record<string, unknown>> {
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: { ...headers, ...(body && { "Content-Type": "application/json" }) },
    ...(body && { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const content = await response.text();
  let answer: unknown;
  try {
    answer = JSON.parse(content);
  } catch {
    answer = undefined;
  }
  if (!response.ok) {
    const reason = reasonIn(answer)?.replace(/\.$/u, "");
    throw new Error(`${service} answered HTTP ${response.status}${reason ? `: ${reason}` : ""}.`);
  }
  if (!isRecord(answer)) throw new Error(`${service} answered with something that is not JSON.`);
  return answer;
}

/** Reads one page after the other until there are enough results or the service has no more. */
export async function collect<T extends { url: string }>(
  limit: number,
  readPage: (page: number) => Promise<T[]>,
): Promise<T[]> {
  const found = new Map<string, T>();
  for (let page = 1; found.size < limit; page += 1) {
    const before = found.size;
    for (const item of await readPage(page)) if (!found.has(item.url)) found.set(item.url, item);
    if (found.size === before) break;
  }
  return [...found.values()].slice(0, limit);
}
