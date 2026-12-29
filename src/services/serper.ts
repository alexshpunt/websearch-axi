import { collect, request } from "../request.ts";
import { size } from "../values.ts";
import { type Access, images, pages, type Service } from "./service.ts";

const name = "Serper";
const IMAGES_ON_A_PAGE = 100;

const ask = (
  { baseUrl, apiKey }: Access,
  search: "search" | "images" | "lens",
  body: Record<string, unknown>,
) => request(`${baseUrl}/${search}`, { service: name, headers: { "X-API-KEY": apiKey }, body });

const found = (value: unknown) =>
  images(value, ({ imageUrl, link, imageWidth, imageHeight }) => ({
    url: imageUrl,
    page: link,
    size: size(imageWidth, imageHeight),
  }));

export const serper: Service = {
  id: "serper",
  name,
  baseUrl: "https://google.serper.dev",
  searchWeb: (access, query, limit) =>
    collect(limit, async (page) =>
      pages((await ask(access, "search", { q: query, page })).organic, (entry) => ({
        url: entry.link,
        snippet: entry.snippet,
        date: entry.date,
      })),
    ),
  searchImages: (access, query, limit) =>
    collect(limit, async (page) =>
      found((await ask(access, "images", { q: query, num: IMAGES_ON_A_PAGE, page })).images),
    ),
  /** Serper gives all pictures that look like this one in one answer. */
  similarImages: async (access, url, limit) =>
    found((await ask(access, "lens", { url })).organic).slice(0, limit),
};
