import { request } from "../request.ts";
import { day } from "../values.ts";
import { pages, type Service } from "./service.ts";

const name = "Exa";

export const exa: Service = {
  id: "exa",
  name,
  baseUrl: "https://api.exa.ai",
  async searchWeb({ baseUrl, apiKey }, query, limit) {
    const { results } = await request(`${baseUrl}/search`, {
      service: name,
      headers: { "x-api-key": apiKey },
      body: { query, numResults: limit, contents: { highlights: true } },
    });
    return pages(results, (entry) => ({
      url: entry.url,
      snippet: Array.isArray(entry.highlights) ? entry.highlights.join(" … ") : undefined,
      date: day(entry.publishedDate),
    }));
  },
};
