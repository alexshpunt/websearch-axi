import type { Config } from "./config.ts";
import { isRecord, isWebUrl, text } from "./values.ts";

const TIMEOUT_MS = 30_000;
const IMAGES_ON_A_PAGE = 100;

export interface Page {
  title: string;
  url: string;
  snippet?: string;
  date?: string;
}

export interface Image {
  title: string;
  url: string;
  page?: string;
  size?: string;
}

async function request(
  config: Config,
  search: "search" | "images" | "lens",
  body: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const response = await fetch(`${config.baseUrl}/${search}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-API-KEY": config.apiKey },
    body: JSON.stringify(body),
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
    const reason = isRecord(answer) ? text(answer.message) : undefined;
    throw new Error(`Serper answered HTTP ${response.status}${reason ? `: ${reason}` : ""}.`);
  }
  if (!isRecord(answer)) throw new Error("Serper answered with something that is not JSON.");
  return answer;
}

/** Reads one page after the other until there are enough results or Serper has no more. */
async function collect<T extends { url: string }>(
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

function records(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

export function searchWeb(config: Config, query: string, limit: number): Promise<Page[]> {
  return collect(limit, async (page) =>
    records((await request(config, "search", { q: query, page })).organic).flatMap((entry) => {
      const url = text(entry.link);
      if (!url || !isWebUrl(url)) return [];
      const title = text(entry.title) ?? url;
      return [{ title, url, snippet: text(entry.snippet), date: text(entry.date) }];
    }),
  );
}

function images(value: unknown): Image[] {
  return records(value).flatMap((entry) => {
    const url = text(entry.imageUrl);
    if (!url || !isWebUrl(url)) return [];
    const { imageWidth: width, imageHeight: height } = entry;
    const size = Number(width) > 0 && Number(height) > 0 ? `${width}x${height}` : undefined;
    return [{ title: text(entry.title) ?? url, url, page: text(entry.link), size }];
  });
}

export function searchImages(config: Config, query: string, limit: number): Promise<Image[]> {
  return collect(limit, async (page) =>
    images((await request(config, "images", { q: query, num: IMAGES_ON_A_PAGE, page })).images),
  );
}

/** Serper gives all pictures that look like this one in one answer. */
export async function similarImages(config: Config, url: string, limit: number): Promise<Image[]> {
  return images((await request(config, "lens", { url })).organic).slice(0, limit);
}
