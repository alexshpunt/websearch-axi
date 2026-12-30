import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { SERVICES } from "./services/index.ts";
import type { Access, Service } from "./services/service.ts";
import { isRecord, records, text } from "./values.ts";

/** A service with a key. */
export interface Source {
  service: Service;
  access: Access;
}

export interface Config {
  /** The service that the user chose is the first one. The others help with the pictures. */
  sources: [Source, ...Source[]];
  /** With the hash of a Catbox account, the uploaded copy of a picture can be deleted. */
  catboxUserhash?: string;
}

function configFile(): string {
  const folder = process.env.PI_CODING_AGENT_DIR ?? path.join(homedir(), ".pi", "agent");
  return process.env.WEBSEARCH_CONFIG ?? path.join(folder, "websearch.json");
}

function readConfig(file: string): Record<string, unknown> {
  let content: string;
  try {
    content = readFileSync(file, "utf8");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return {};
    throw error;
  }
  let value: unknown;
  try {
    // Some editors on Windows put a byte order mark before the text.
    value = JSON.parse(content.replace(/^\uFEFF/u, ""));
  } catch {
    // The message of JSON.parse can quote the file, and the file holds keys.
    throw new Error(`${file} is not valid JSON.`);
  }
  if (!isRecord(value)) throw new Error(`${file} must hold a JSON object.`);
  return value;
}

export const keyVariable = ({ id }: Service) => `${id.toUpperCase()}_API_KEY`;

/** A key of the environment has priority over the one in the file. */
export function loadConfig(): Config {
  const file = configFile();
  const config = readConfig(file);
  const entries = records(config.providers).filter(({ enabled }) => enabled !== false);
  const known = SERVICES.flatMap((service) => {
    const place = entries.findIndex(({ provider }) => provider === service.id);
    const entry = entries[place];
    const apiKey = text(process.env[keyVariable(service)]) ?? text(entry?.apiKey);
    if (!apiKey) return [];
    const baseUrl = (text(entry?.baseUrl) ?? service.baseUrl).replace(/\/(search)?$/u, "");
    // The file names the services in the order that the user wants.
    return [{ service, access: { apiKey, baseUrl }, place: place < 0 ? entries.length : place }];
  });
  const chosen = text(process.env.WEBSEARCH_SERVICE) ?? text(config.service);
  if (chosen && !known.some(({ service }) => service.id === chosen))
    throw new Error(
      SERVICES.some(({ id }) => id === chosen)
        ? `There is no key for the chosen service ${chosen}.`
        : `There is no service ${chosen}. Choose one of ${SERVICES.map(({ id }) => id).join(", ")}.`,
    );
  const [first, ...others] = known.sort(
    (one, other) =>
      Number(other.service.id === chosen) - Number(one.service.id === chosen) ||
      one.place - other.place,
  );
  if (!first) {
    // A program that brings this one can have a place of its own for the keys.
    const place =
      text(process.env.WEBSEARCH_KEY_HINT) ??
      `set one of ${SERVICES.map(keyVariable).join(", ")}, or write {"providers": [{"provider": "serper", "apiKey": "..."}]} to ${file}`;
    throw new Error(`No key for a search service: ${place}.`);
  }
  const catboxUserhash = text(process.env.CATBOX_USERHASH) ?? text(config.catboxUserhash);
  return { sources: [first, ...others], ...(catboxUserhash && { catboxUserhash }) };
}
