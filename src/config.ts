import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { isRecord, text } from "./values.ts";

export interface Config {
  apiKey: string;
  /** The address of the Serper API without the name of the search. */
  baseUrl: string;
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
    value = JSON.parse(content);
  } catch {
    // The message of JSON.parse can quote the file, and the file holds keys.
    throw new Error(`${file} is not valid JSON.`);
  }
  if (!isRecord(value)) throw new Error(`${file} must hold a JSON object.`);
  return value;
}

export function loadConfig(): Config {
  const file = configFile();
  const config = readConfig(file);
  const providers = Array.isArray(config.providers) ? config.providers.filter(isRecord) : [];
  const serper = providers.find(
    (entry) => entry.provider === "serper" && entry.enabled !== false && text(entry.apiKey),
  );
  const apiKey = text(serper?.apiKey) ?? text(process.env.SERPER_API_KEY);
  if (!apiKey)
    throw new Error(
      `No Serper key. Set SERPER_API_KEY, or write {"providers": [{"provider": "serper", "apiKey": "..."}]} to ${file}.`,
    );
  const baseUrl = text(serper?.baseUrl) ?? "https://google.serper.dev";
  const catboxUserhash = text(process.env.CATBOX_USERHASH) ?? text(config.catboxUserhash);
  return {
    apiKey,
    baseUrl: baseUrl.replace(/\/(search)?$/u, ""),
    ...(catboxUserhash && { catboxUserhash }),
  };
}
