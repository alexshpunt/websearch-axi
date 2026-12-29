import { collect, request } from "../request.ts";
import { day, isRecord, records, size, text } from "../values.ts";
import { type Access, images, pages, type Service } from "./service.ts";

const name = "Brave";
const PAGES_ON_A_PAGE = 20;
const MOST_PAGES = 10;

const ask = (
  { baseUrl, apiKey }: Access,
  search: "web" | "images",
  facts: Record<string, string>,
) =>
  request(`${baseUrl}/${search}/search?${new URLSearchParams(facts)}`, {
    service: name,
    headers: { "X-Subscription-Token": apiKey },
  });

const SIGNS: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

/** Brave writes its texts for a page of HTML, such as `project&#x27;s`. */
function plain(value: unknown): string | undefined {
  return text(value)?.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/giu, (all, hex, decimal, name) => {
    if (name) return SIGNS[name] ?? all;
    return String.fromCodePoint(hex ? Number.parseInt(hex, 16) : Number(decimal));
  });
}

const withPlainTitles = (value: unknown) =>
  records(value).map((entry) => ({ ...entry, title: plain(entry.title) }));

export const brave: Service = {
  id: "brave",
  name,
  baseUrl: "https://api.search.brave.com/res/v1",
  searchWeb: (access, query, limit) =>
    collect(limit, async (page) => {
      if (page > MOST_PAGES) return [];
      const { web } = await ask(access, "web", {
        q: query,
        count: String(PAGES_ON_A_PAGE),
        offset: String(page - 1),
        result_filter: "web",
        text_decorations: "false",
      });
      return pages(withPlainTitles(isRecord(web) ? web.results : []), (entry) => ({
        url: entry.url,
        snippet: plain(entry.description),
        date: day(entry.page_age),
      }));
    }),
  /** One answer has up to 200 pictures, and there is no second one. */
  searchImages: async (access, query, limit) =>
    images(
      withPlainTitles((await ask(access, "images", { q: query, count: "100" })).results),
      (entry) => {
        const { url, width, height } = isRecord(entry.properties) ? entry.properties : {};
        return { url, page: entry.url, size: size(width, height) };
      },
    ).slice(0, limit),
};
