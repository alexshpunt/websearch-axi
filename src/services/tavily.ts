import { request } from "../request.ts";
import { day } from "../values.ts";
import { pages, type Service } from "./service.ts";

const name = "Tavily";
const MOST_RESULTS = 20;

export const tavily: Service = {
  id: "tavily",
  name,
  baseUrl: "https://api.tavily.com",
  async searchWeb({ baseUrl, apiKey }, query, limit) {
    const { results } = await request(`${baseUrl}/search`, {
      service: name,
      headers: { Authorization: `Bearer ${apiKey}` },
      body: { query, max_results: Math.min(limit, MOST_RESULTS) },
    });
    return pages(results, (entry) => ({
      url: entry.url,
      snippet: entry.content,
      date: day(entry.published_date),
    }));
  },
};
