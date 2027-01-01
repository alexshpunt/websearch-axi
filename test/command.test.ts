import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, beforeEach, test } from "node:test";

type Answer = { status?: number; body: unknown };
type Request = { path: string; key: string | undefined; body: Record<string, unknown> };
type Entry = Record<string, unknown>;

const command = path.join(import.meta.dirname, "..", "bin", "websearch-axi");
const requests: Request[] = [];
let answer: (request: Request) => Answer = () => ({ body: {} });
let folder = "";

const server = createServer(async (request, response) => {
  let body = "";
  for await (const part of request) body += part;
  const { "x-api-key": plain, "x-subscription-token": token, authorization } = request.headers;
  const key = String(plain ?? token ?? authorization);
  const received: Request = { path: request.url ?? "", key, body: JSON.parse(body || "{}") };
  requests.push(received);
  const { status = 200, body: result } = answer(received);
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(typeof result === "string" ? result : JSON.stringify(result));
});

before(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "websearch-axi-"));
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
});
after(async () => {
  server.close();
  await rm(folder, { recursive: true, force: true });
});
beforeEach(async () => {
  requests.length = 0;
  await writeConfig({ provider: "serper", apiKey: "file-key" });
});

function writeConfig(...entries: Entry[]): Promise<void> {
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}/search`;
  const content = JSON.stringify({ providers: entries.map((entry) => ({ baseUrl, ...entry })) });
  return writeFile(path.join(folder, "websearch.json"), content);
}

const NO_KEYS = Object.fromEntries(
  ["SERPER", "BRAVE", "TAVILY", "EXA", "PARALLEL"].map((name) => [`${name}_API_KEY`, ""]),
);

function run(
  args: string[],
  config = path.join(folder, "websearch.json"),
  more: Record<string, string> = {},
) {
  const env = { ...process.env, WEBSEARCH_CONFIG: config, ...NO_KEYS, ...more };
  return new Promise<{ code: number; stdout: string; stderr: string }>((done) => {
    execFile(process.execPath, [command, ...args], { env }, (error, stdout, stderr) => {
      done({ code: error ? Number(error.code) : 0, stdout, stderr });
    });
  });
}

/** Ten results on each page, as Serper gives them. */
function page(request: Request): Answer {
  const first = (Number(request.body.page) - 1) * 10;
  const organic = Array.from({ length: 10 }, (_, index) => ({
    title: `Result ${first + index + 1}`,
    link: `https://example.com/${first + index + 1}`,
    snippet: "Some\n text",
  }));
  return { body: { organic } };
}

test("a search uses the key of the file and gives the results", async () => {
  answer = page;
  const { code, stdout } = await run(["pi", "extensions", "--limit", "2"]);
  assert.equal(code, 0);
  assert.deepEqual(requests, [
    { path: "/search", key: "file-key", body: { q: "pi extensions", page: 1 } },
  ]);
  assert.equal(
    stdout,
    "Result 1\nhttps://example.com/1\nSome text\n\nResult 2\nhttps://example.com/2\nSome text\n",
  );
});

test("a large limit reads more pages and stops when Serper has no more", async () => {
  answer = (request) => (Number(request.body.page) > 2 ? { body: { organic: [] } } : page(request));
  const { stdout } = await run(["pi", "--limit", "50", "--json"]);
  assert.equal(JSON.parse(stdout).length, 20);
  assert.equal(requests.length, 3);
});

test("a page that repeats its results does not run without end", async () => {
  answer = () => page({ path: "", key: "", body: { page: 1 } });
  const { stdout } = await run(["pi", "--limit", "50", "--json"]);
  assert.equal(JSON.parse(stdout).length, 10);
  assert.equal(requests.length, 2);
});

test("pictures come with their size and page", async () => {
  const image = { title: "Tower", imageUrl: "https://example.com/a.png" };
  const link = "https://example.com/page";
  answer = () => ({ body: { images: [{ ...image, link, imageWidth: 20, imageHeight: 10 }] } });
  const { stdout } = await run(["images", "tower", "--json", "--limit", "1"]);
  assert.deepEqual(JSON.parse(stdout), [
    { title: "Tower", url: "https://example.com/a.png", page: link, size: "20x10" },
  ]);
  assert.equal(requests[0]?.path, "/images");
});

test("similar pictures of an address need no upload", async () => {
  answer = () => ({
    body: { organic: [{ title: "Same", imageUrl: "https://example.com/b.png" }] },
  });
  const { stdout } = await run(["images", "--like", "https://example.com/a.png"]);
  assert.match(stdout, /https:\/\/example\.com\/b\.png/u);
  assert.deepEqual(
    requests.map(({ path, body }) => [path, body]),
    [["/lens", { url: "https://example.com/a.png" }]],
  );
});

test("a file that is not a picture is not uploaded", async () => {
  const { code, stdout, stderr } = await run([
    "images",
    "--like",
    path.join(folder, "websearch.json"),
  ]);
  assert.equal(code, 1);
  assert.equal(stdout, "");
  assert.match(stderr, /websearch\.json/u);
  assert.equal(requests.length, 0);
});

test("an error of Serper reaches the agent", async () => {
  answer = () => ({ status: 403, body: { message: "Unauthorized." } });
  const { code, stdout, stderr } = await run(["pi"]);
  assert.equal(code, 1);
  assert.equal(stdout, "");
  assert.match(stderr, /403.*Unauthorized/u);
});

test("a missing key and a broken file give an error without the content of the file", async () => {
  const missing = await run(["pi"], path.join(folder, "none.json"));
  assert.equal(missing.code, 1);
  assert.match(missing.stderr, /SERPER_API_KEY/u);
  const place = { WEBSEARCH_KEY_HINT: "see the settings" };
  assert.match(
    (await run(["pi"], path.join(folder, "none.json"), place)).stderr,
    /see the settings/u,
  );
  const broken = path.join(folder, "broken.json");
  await writeFile(broken, '{"apiKey": secret-value');
  const { code, stderr } = await run(["pi"], broken);
  assert.equal(code, 1);
  assert.doesNotMatch(stderr, /secret-value/u);
});

test("the texts show the name that another program gave", async () => {
  process.env.WEBSEARCH_COMMAND = "circus websearch";
  try {
    const { stdout } = await run(["--help"]);
    assert.match(stdout, /circus websearch images/u);
    assert.doesNotMatch(stdout, /websearch-axi/u);
    assert.match((await run(["images"])).stderr, /^circus websearch: /u);
  } finally {
    delete process.env.WEBSEARCH_COMMAND;
  }
});

test("a wrong call gives the exit code 2 and sends nothing", async () => {
  for (const args of [
    ["pi", "--limit", "0"],
    ["pi", "--like", "a.png"],
    ["images"],
    ["pi", "--no"],
  ])
    assert.equal((await run(args)).code, 2, args.join(" "));
  assert.equal(requests.length, 0);
});

const config = () => path.join(folder, "websearch.json");
const url = "https://example.com/1";
const FOUND = { title: "One", url, snippet: "Some text", date: "2026-11-06" };
const OTHERS: { id: string; path: RegExp; key: string; body: unknown }[] = [
  {
    id: "brave",
    path: /^\/web\/search\?q=pi&/u,
    key: "own",
    body: {
      web: {
        results: [{ title: "One", url, description: "Some text", page_age: "2026-11-06T12:28:05" }],
      },
    },
  },
  {
    id: "tavily",
    path: /^\/search$/u,
    key: "Bearer own",
    body: { results: [{ title: "One", url, content: "Some\ntext", published_date: "2026-11-06" }] },
  },
  {
    id: "exa",
    path: /^\/search$/u,
    key: "own",
    body: {
      results: [
        { title: "One", url, highlights: ["Some text"], publishedDate: "2026-11-06T00:00:00Z" },
      ],
    },
  },
  {
    id: "parallel",
    path: /^\/v1\/search$/u,
    key: "own",
    body: { results: [{ title: "One", url, excerpts: ["Some text"], publish_date: "2026-11-06" }] },
  },
];

for (const { id, path: place, key, body } of OTHERS)
  test(`${id} gives its results in the same form`, async () => {
    await writeConfig({ provider: id, apiKey: "own" });
    answer = () => ({ body });
    const { stdout, stderr } = await run(["pi", "--json", "--limit", "1"]);
    assert.equal(stderr, "");
    assert.deepEqual(JSON.parse(stdout), [FOUND]);
    assert.match(requests[0]?.path ?? "", place);
    assert.equal(requests[0]?.key, key);
  });

test("the texts of Brave come without the signs of HTML", async () => {
  await writeConfig({ provider: "brave", apiKey: "own" });
  const entry = { title: "A &amp; B", url, description: "project&#x27;s &#39;own&#39; &lt;b&gt;" };
  answer = () => ({ body: { web: { results: [entry] } } });
  const { stdout } = await run(["pi", "--limit", "1"]);
  assert.equal(stdout, `A & B\n${url}\nproject's 'own' <b>\n`);
});

test("the environment chooses the service and has priority with its key", async () => {
  await writeConfig({ provider: "serper", apiKey: "a" }, { provider: "exa", apiKey: "old" });
  answer = () => ({ body: { results: [{ title: "One", url }] } });
  await run(["pi"], config(), { WEBSEARCH_SERVICE: "exa", EXA_API_KEY: "new" });
  assert.deepEqual(
    requests.map(({ key }) => key),
    ["new"],
  );
});

test("a service without a key or without a name we know is an error", async () => {
  for (const service of ["tavily", "other"]) {
    const { code, stderr } = await run(["pi"], config(), { WEBSEARCH_SERVICE: service });
    assert.equal(code, 1);
    assert.match(stderr, new RegExp(service, "u"));
  }
  assert.equal(requests.length, 0);
});

test("pictures come from another service if the chosen one has none", async () => {
  await writeConfig(
    { provider: "exa", apiKey: "exa-key" },
    { provider: "brave", apiKey: "brave-key" },
  );
  const properties = { url: "https://example.com/a.png", width: 20, height: 10 };
  answer = () => ({ body: { results: [{ title: "Tower", url, properties }] } });
  const { stdout } = await run(["images", "tower", "--json"]);
  assert.deepEqual(JSON.parse(stdout), [
    { title: "Tower", url: "https://example.com/a.png", page: url, size: "20x10" },
  ]);
  assert.equal(requests[0]?.key, "brave-key");
  const alike = await run(["images", "--like", "https://example.com/a.png"]);
  assert.equal(alike.code, 1);
  assert.match(alike.stderr, /Serper/u);
});

test("the text of a page is not longer than some sentences", async () => {
  await writeConfig({ provider: "parallel", apiKey: "own" });
  answer = () => ({ body: { results: [{ title: "One", url, excerpts: ["word ".repeat(2000)] }] } });
  const { stdout } = await run(["pi", "--json"]);
  assert.ok(JSON.parse(stdout)[0].snippet.length <= 501);
});

test("a file with a byte order mark works, as an editor on Windows writes it", async () => {
  const file = path.join(folder, "мои ключи.json");
  await writeFile(file, `\uFEFF${await readFile(path.join(folder, "websearch.json"), "utf8")}`);
  answer = page;
  const { code, stderr } = await run(["погода", "--limit", "1"], file);
  assert.equal(code, 0, stderr);
  assert.equal(requests[0]?.body.q, "погода");
});
