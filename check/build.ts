import { evaluate } from "@mdx-js/mdx";
import rehypeShiki from "@shikijs/rehype";
import type { Element, Root } from "hast";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as runtime from "react/jsx-runtime";
import rehypeSlug from "rehype-slug";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import { visit } from "unist-util-visit";
import { VFile } from "vfile";
import { parse as parseYaml } from "yaml";
import { copyFile, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, extname, join, resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");
const BLOGS = join(ROOT, "blogs");
const AUTHORS = join(ROOT, "authors");
export const OUT = join(ROOT, "out");
const ENTRY = /^index\.([A-Za-z-]+)\.mdx$/;
const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/;
/** An Obsidian embed on a line of its own: ![[refs/relay.rs]], or a line range of it: ![[refs/relay.rs#L10-L20]] */
const EMBED = /^!\[\[(refs\/[^\]|#]+)(?:#L(\d+)-L(\d+))?\]\]$/gm;
const FENCE_LANG: Record<string, string> = {
  ".rs": "rust",
  ".go": "go",
  ".py": "python",
  ".ts": "ts",
  ".js": "js",
  ".sh": "sh",
};
/** A relative address of a post's own file in the rendered HTML: assets/x.svg or ./assets/x.svg */
const LOCAL = /(\s(?:src|href|poster)=")(?:\.\/)?(assets\/[^"]+)"/g;

export interface Author {
  id: string;
  name: string;
  github: string;
  bio: string;
}

export interface Heading {
  depth: 2 | 3;
  id: string;
  text: string;
}

/** One post in one language, as the site stores it. */
export interface Post {
  slug: string;
  lang: string;
  title: string;
  summary: string;
  date: string;
  authors: Author[];
  tags: string[];
  status: "staged" | "release" | "archive";
  featured: boolean;
  series?: { slug: string; title: string; order: number };
  html: string;
  toc: Heading[];
}

/** Lines `from`..=`to` (1-based) with their common indentation removed. */
const excerpt = (code: string, from: number, to: number) => {
  const lines = code.split("\n").slice(from - 1, to);
  const indent = Math.min(...lines.filter((l) => l.trim()).map((l) => l.match(/^[ \t]*/)![0].length));
  return lines.map((l) => l.slice(indent)).join("\n");
};

/** A fenced code block that cannot be closed early by backticks inside `code`. */
const fence = (code: string, lang: string) => {
  const ticks = "`".repeat(Math.max(3, ...[...code.matchAll(/`+/g)].map((m) => m[0].length + 1)));
  return `${ticks}${lang}\n${code.replace(/\n$/, "")}\n${ticks}`;
};

/** The body without its frontmatter and its own top-level heading (the site prints the title), embeds expanded. */
async function source(file: string, raw: string) {
  const body = raw.replace(FRONTMATTER, "").replace(/^# .*\n/m, "");
  const refs = [...body.matchAll(EMBED)];
  const code = await Promise.all(refs.map(([, ref]) => readFile(join(dirname(file), ref!), "utf8")));
  let i = 0;
  return body.replace(EMBED, (_, ref: string, from?: string, to?: string) => {
    const text = code[i++]!;
    return fence(from && to ? excerpt(text, Number(from), Number(to)) : text, FENCE_LANG[extname(ref)] ?? "");
  });
}

const textOf = (node: Element | Root): string =>
  node.children.map((c) => (c.type === "text" ? c.value : c.type === "element" ? textOf(c) : "")).join("");

/** Collects the second- and third-level headings, after rehype-slug gave them their ids, into `file.data.toc`. */
const rehypeToc = () => (tree: Root, file: VFile) => {
  const toc: Heading[] = [];
  visit(tree, "element", (node) => {
    if ((node.tagName === "h2" || node.tagName === "h3") && typeof node.properties.id === "string")
      toc.push({ depth: node.tagName === "h2" ? 2 : 3, id: node.properties.id, text: textOf(node) });
  });
  file.data.toc = toc;
};

/** The post rendered once to static HTML: its components run here, at build time, and nowhere else. */
async function render(file: string, slug: string, raw: string) {
  const vfile = new VFile({ path: file, value: await source(file, raw) });
  const { default: Content } = await evaluate(vfile, {
    ...runtime,
    remarkPlugins: [remarkFrontmatter, remarkGfm],
    rehypePlugins: [rehypeSlug, rehypeToc, [rehypeShiki, { theme: "github-dark" }]],
  });
  const html = renderToStaticMarkup(createElement(Content)).replace(LOCAL, `$1/blog/${slug}/$2"`);
  return { html, toc: vfile.data.toc as Heading[] };
}

async function authors(): Promise<Map<string, Author>> {
  const all = new Map<string, Author>();
  for (const name of await readdir(AUTHORS)) {
    if (!name.endsWith(".yml")) continue;
    const id = name.slice(0, -".yml".length);
    const a = parseYaml(await readFile(join(AUTHORS, name), "utf8"));
    all.set(id, { id, name: a.name, github: a.github, bio: String(a.bio ?? "").trim() });
  }
  return all;
}

/** Every post that is not a draft, in every language it is written in, and the files under its assets/. */
export async function build(): Promise<{ posts: Post[]; assets: string[] }> {
  const people = await authors();
  const posts: Post[] = [];
  const assets: string[] = [];
  const slugs = (await readdir(BLOGS, { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => e.name);
  for (const slug of slugs) {
    const dir = join(BLOGS, slug);
    const files = await readdir(dir, { recursive: true });
    let published = false;
    for (const name of files.filter((f) => ENTRY.test(f))) {
      const file = join(dir, name);
      const raw = await readFile(file, "utf8");
      const fm = parseYaml(raw.match(FRONTMATTER)![1]!);
      if (fm.status === "draft") continue;
      published = true;
      const date = fm.date instanceof Date ? fm.date.toISOString().slice(0, 10) : String(fm.date);
      posts.push({
        slug,
        lang: fm.lang,
        title: fm.title,
        summary: fm.summary,
        date,
        authors: fm.authors.map((id: string) => people.get(id)!),
        tags: fm.tags ?? [],
        status: fm.status,
        featured: fm.featured === true,
        ...(fm.series ? { series: { slug: fm.series.slug, title: fm.series.title, order: fm.series.order } } : {}),
        ...(await render(file, slug, raw)),
      });
    }
    if (!published) continue;
    assets.push(...files.filter((f) => f.startsWith("assets/") && extname(f)).map((f) => `${slug}/${f}`));
  }
  return { posts, assets };
}

/** out/posts/<slug>.<lang>.json and out/assets/<slug>/assets/<file>: what the sync sends to the site. */
async function write({ posts, assets }: { posts: Post[]; assets: string[] }) {
  await rm(OUT, { recursive: true, force: true });
  await mkdir(join(OUT, "posts"), { recursive: true });
  for (const p of posts) await writeFile(join(OUT, "posts", `${p.slug}.${p.lang}.json`), JSON.stringify(p));
  for (const a of assets) {
    await mkdir(dirname(join(OUT, "assets", a)), { recursive: true });
    await copyFile(join(BLOGS, a), join(OUT, "assets", a));
  }
  console.log(`✓ built ${posts.length} post(s) and ${assets.length} asset(s) into ${OUT}`);
}

if (import.meta.main) await write(await build());
