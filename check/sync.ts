import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { OUT, type Post } from "./build";

/**
 * Sends what build.ts wrote to out/ to the site: PUT /api/blog/sync with every post and the hash of every asset.
 * The site answers 409 with the assets it does not hold yet; they are uploaded one by one and the posts sent again.
 * The site then holds exactly these posts and assets, and removes the rest.
 *
 *   BLOG_SYNC_URL=https://dev.0x00.community BLOG_SYNC_TOKEN=… bun run sync.ts
 */
const TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
};

const site = process.env.BLOG_SYNC_URL?.replace(/\/$/, "");
const token = process.env.BLOG_SYNC_TOKEN;
if (!site || !token) throw new Error("set BLOG_SYNC_URL and BLOG_SYNC_TOKEN");
const auth = { authorization: `Bearer ${token}` };

const posts: Post[] = await Promise.all(
  (await readdir(join(OUT, "posts"))).map(async (f) => JSON.parse(await readFile(join(OUT, "posts", f), "utf8"))),
);
const paths = (await readdir(join(OUT, "assets"), { recursive: true }).catch(() => [])).filter((p) => extname(p));
const bytes = new Map(await Promise.all(paths.map(async (p) => [p, await readFile(join(OUT, "assets", p))] as const)));
const assets = paths.map((path) => ({ path, sha256: createHash("sha256").update(bytes.get(path)!).digest("hex") }));

async function send(): Promise<Response> {
  return fetch(`${site}/api/blog/sync`, {
    method: "PUT",
    headers: { ...auth, "content-type": "application/json" },
    body: JSON.stringify({ posts, assets }),
  });
}

async function upload(path: string) {
  const res = await fetch(`${site}/api/blog/sync/${path}`, {
    method: "PUT",
    headers: { ...auth, "content-type": TYPES[extname(path).toLowerCase()]! },
    body: bytes.get(path)!,
  });
  if (!res.ok) throw new Error(`uploading ${path}: ${res.status} ${await res.text()}`);
}

let res = await send();
if (res.status === 409) {
  const { missing } = (await res.json()) as { missing: string[] };
  for (const path of missing) await upload(path);
  console.log(`↑ uploaded ${missing.length} asset(s)`);
  res = await send();
}
if (!res.ok) throw new Error(`sync: ${res.status} ${await res.text()}`);
console.log(`✓ synced to ${site}:`, await res.json());
