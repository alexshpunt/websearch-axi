import { brave } from "./brave.ts";
import { exa } from "./exa.ts";
import { parallel } from "./parallel.ts";
import { serper } from "./serper.ts";
import type { Service } from "./service.ts";
import { tavily } from "./tavily.ts";

export const SERVICES: Service[] = [serper, brave, tavily, exa, parallel];
