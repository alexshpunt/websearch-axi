import { readFile } from "node:fs/promises";
import path from "node:path";
import { isWebUrl } from "./values.ts";

const TEMPORARY_HOST = "https://litterbox.catbox.moe/resources/internals/api.php";
const ACCOUNT_HOST = "https://catbox.moe/user/api.php";
const TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".bmp": "image/bmp",
  ".avif": "image/avif",
  ".tif": "image/tiff",
  ".tiff": "image/tiff",
};

async function send(host: string, fields: Record<string, string | File>): Promise<string> {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  const response = await fetch(host, {
    method: "POST",
    body: form,
    signal: AbortSignal.timeout(60_000),
  });
  const answer = (await response.text()).trim();
  if (!response.ok)
    throw new Error(`The file host answered HTTP ${response.status}: ${answer.slice(0, 200)}`);
  return answer;
}

/**
 * Gives the search a public address of a picture. A local file goes to a file host: to the Catbox
 * account, which deletes it after the search, or to a host that deletes it after one hour.
 */
export async function withPublicImage<T>(
  image: string,
  userhash: string | undefined,
  search: (url: string) => Promise<T>,
  warn: (message: string) => void,
): Promise<T> {
  if (isWebUrl(image)) return search(image);
  const name = path.basename(image);
  const type = TYPES[path.extname(image).toLowerCase()];
  if (!type) throw new Error(`${image} is not a picture (${Object.keys(TYPES).join(", ")}).`);
  const file = new File([await readFile(image)], name, { type });
  const url = userhash
    ? await send(ACCOUNT_HOST, { reqtype: "fileupload", userhash, fileToUpload: file })
    : await send(TEMPORARY_HOST, { reqtype: "fileupload", time: "1h", fileToUpload: file });
  if (!isWebUrl(url)) throw new Error(`The file host refused the picture: ${url.slice(0, 200)}`);
  try {
    return await search(url);
  } finally {
    if (userhash) {
      const files = path.posix.basename(new URL(url).pathname);
      await send(ACCOUNT_HOST, { reqtype: "deletefiles", userhash, files }).catch(() =>
        warn(`The copy ${url} is still in the Catbox account.`),
      );
    }
  }
}
