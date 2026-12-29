import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, beforeEach, test } from "node:test";

type Answer = { status?: number; body: unknown };
type Request = { path: string; key: string | undefined; body: Record<string, unknown> };

const command = path.join(import.meta.dirname, "..", "bin", "websearch-axi");
const requests: Request[] = [];
let answer: (request: Request) => Answer = () => ({ body: {} });
let folder = "";

const server = createServer(async (request, response) => {
  let body = "";
  for await (const part of request) body += part;
  const key = request.headers["x-api-key"];
  const received: Request = { path: request.url ?? "", key: String(key), body: JSON.parse(body) };
  requests.push(received);
  const { status = 200, body: result } = answer(received);
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(typeof result === "string" ? result : JSON.stringify(result));
});

before(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "websearch-axi-"));
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  await writeConfig({ provider: "serper", apiKey: "file-key" });
});
after(async () => {
  server.close();
  await rm(folder, { recursive: true, force: true });
});
beforeEach(() => {
  requests.length = 0;
});

function writeConfig(entry: Record<string, unknown>): Promise<void> {
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}/search`;
  const content = JSON.stringify({ providers: [{ baseUrl, ...entry }] });
  return writeFile(path.join(folder, "websearch.json"), content);
}

function run(args: string[], config = path.join(folder, "websearch.json")) {
  const env = { ...process.env, WEBSEARCH_CONFIG: config, SERPER_API_KEY: "" };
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
  const broken = path.join(folder, "broken.json");
  await writeFile(broken, '{"apiKey": secret-value');
  const { code, stderr } = await run(["pi"], broken);
  assert.equal(code, 1);
  assert.doesNotMatch(stderr, /secret-value/u);
});

test("the texts show the name that another program gave", async () => {
  process.env.WEBSEARCH_COMMAND = "hc websearch";
  try {
    const { stdout } = await run(["--help"]);
    assert.match(stdout, /hc websearch images/u);
    assert.doesNotMatch(stdout, /websearch-axi/u);
    assert.match((await run(["images"])).stderr, /^hc websearch: /u);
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
