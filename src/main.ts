import { parseArgs } from "node:util";
import { type Config, loadConfig, type Source } from "./config.ts";
import { withPublicImage } from "./public-image.ts";
import type { Image, Page } from "./results.ts";
import { SERVICES } from "./services/index.ts";
import type { Service } from "./services/service.ts";

/** A program that brings this one can give it a name of its own. The texts show it, so that an agent can copy them. */
const NAME = process.env.WEBSEARCH_COMMAND || "websearch-axi";

const HELP = `Search the web.

  ${NAME} "words"                 pages: title, address, date and a part of the text
  ${NAME} images "words"          pictures: address, size, title and the page that shows it
  ${NAME} images --like IMAGE     pictures that look like an address or a local file

  --limit N   number of results, up to 100 (pages: 10, pictures: 30)
  --json      the results as JSON

A local file is uploaded to a public file host for the search. Do not use a private picture.
`;

class UsageError extends Error {}

function pageText({ title, url, snippet, date }: Page): string {
  return [title, url, [date, snippet].filter(Boolean).join(" - ")].filter(Boolean).join("\n");
}

function imageText({ title, url, page, size }: Image): string {
  return [[url, size].filter(Boolean).join(" "), title, page && `on ${page}`]
    .filter(Boolean)
    .join("\n");
}

function readArguments() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        limit: { type: "string" },
        like: { type: "string" },
        json: { type: "boolean" },
        help: { type: "boolean", short: "h" },
      },
    });
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error));
  }
}

function readLimit(value: string | undefined, usual: number): number {
  const limit = value === undefined ? usual : Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100)
    throw new UsageError("--limit must be a number from 1 to 100.");
  return limit;
}

/** Not each service has pictures. Then another one that has a key does this search. */
function sourceWith<Search extends "searchImages" | "similarImages">(
  { sources }: Config,
  search: Search,
): Source & { service: Required<Pick<Service, Search>> } {
  const able = (source: Source): source is ReturnType<typeof sourceWith<Search>> =>
    source.service[search] !== undefined;
  const source = sources.find(able);
  if (source) return source;
  const names = SERVICES.filter((service) => service[search]).map(({ name }) => name);
  const kind = search === "searchImages" ? "pictures" : "pictures that look alike";
  throw new Error(
    `${sources[0].service.name} does not find ${kind}. It needs a key for ${names.join(" or ")}.`,
  );
}

async function run(): Promise<string> {
  const { values, positionals } = readArguments();
  if (values.help || (positionals.length === 0 && values.like === undefined)) return HELP;
  const forImages = positionals[0] === "images";
  const query = positionals
    .slice(forImages ? 1 : 0)
    .join(" ")
    .trim();
  const { like } = values;
  if (like !== undefined && !forImages) throw new UsageError("--like works only with images.");
  if (!query === !like)
    throw new UsageError(like ? "Give words or --like, not both." : "Give words to search for.");
  const limit = readLimit(values.limit, forImages ? 30 : 10);
  const config = loadConfig();
  const print = <T>(results: T[], asText: (result: T) => string): string => {
    if (values.json) return `${JSON.stringify(results, null, 2)}\n`;
    return results.length ? `${results.map(asText).join("\n\n")}\n` : "No results.\n";
  };
  if (!forImages) {
    const [{ service, access }] = config.sources;
    return print(await service.searchWeb(access, query, limit), pageText);
  }
  if (!like) {
    const { service, access } = sourceWith(config, "searchImages");
    return print(await service.searchImages(access, query, limit), imageText);
  }
  const { service, access } = sourceWith(config, "similarImages");
  const found = await withPublicImage(
    like,
    config.catboxUserhash,
    (url) => service.similarImages(access, url, limit),
    (message) => console.error(message),
  );
  return print(found, imageText);
}

try {
  process.stdout.write(await run());
} catch (error) {
  console.error(`${NAME}: ${error instanceof Error ? error.message : String(error)}`);
  if (error instanceof UsageError) console.error(`See ${NAME} --help.`);
  process.exitCode = error instanceof UsageError ? 2 : 1;
}
