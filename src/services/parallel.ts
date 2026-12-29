import { request } from "../request.ts";
import { day } from "../values.ts";
import { pages, type Service } from "./service.ts";

const name = "Parallel";

export const parallel: Service = {
  id: "parallel",
  name,
  baseUrl: "https://api.parallel.ai",
  async searchWeb({ baseUrl, apiKey }, query, limit) {
    const { results } = await request(`${baseUrl}/v1/search`, {
      service: name,
      headers: { "x-api-key": apiKey },
      // Without a mode, Parallel takes the slowest and most expensive one.
      body: {
        search_queries: [query],
        mode: "fast",
        advanced_settings: { max_results: limit },
      },
    });
    return pages(results, (entry) => ({
      url: entry.url,
      snippet: Array.isArray(entry.excerpts) ? entry.excerpts.join(" … ") : undefined,
      date: day(entry.publish_date),
    }));
  },
};
