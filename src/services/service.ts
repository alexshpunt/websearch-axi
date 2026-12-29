import type { Image, Page } from "../results.ts";
import { isWebUrl, records, text } from "../values.ts";

export interface Access {
  apiKey: string;
  /** The address of the API without a slash at the end. */
  baseUrl: string;
}

export interface Service {
  id: string;
  name: string;
  baseUrl: string;
  searchWeb(access: Access, query: string, limit: number): Promise<Page[]>;
  searchImages?(access: Access, query: string, limit: number): Promise<Image[]>;
  similarImages?(access: Access, url: string, limit: number): Promise<Image[]>;
}

/** Some services give whole paragraphs of a page. */
const MOST_LETTERS = 500;

function short(value: string | undefined): string | undefined {
  if (!value || value.length <= MOST_LETTERS) return value;
  return `${value.slice(0, MOST_LETTERS).trimEnd()}…`;
}

/** Leaves out the results without an address of the web. */
export function pages(
  value: unknown,
  read: (entry: Record<string, unknown>) => { url: unknown; snippet: unknown; date: unknown },
): Page[] {
  return records(value).flatMap((entry) => {
    const { url: address, snippet, date } = read(entry);
    const url = text(address);
    if (!url || !isWebUrl(url)) return [];
    return [
      { title: text(entry.title) ?? url, url, snippet: short(text(snippet)), date: text(date) },
    ];
  });
}

/** Leaves out the pictures without an address of the web. */
export function images(
  value: unknown,
  read: (entry: Record<string, unknown>) => { url: unknown; page: unknown; size?: string },
): Image[] {
  return records(value).flatMap((entry) => {
    const { url: address, page, size } = read(entry);
    const url = text(address);
    if (!url || !isWebUrl(url)) return [];
    return [{ title: text(entry.title) ?? url, url, page: text(page), size }];
  });
}
