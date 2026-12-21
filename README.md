# 📝 0x00 Community Blogs

English | [简体中文](README.zh-CN.md)

Blog posts of the 0x00 Community, written in [MDX](https://mdxjs.com/).

## 📁 Layout

| Path | What lives there |
| --- | --- |
| `blogs/<slug>/index.<lang>.mdx` | One post per folder, one file per language (`index.en.mdx`, `index.zh-CN.mdx`); `<slug>` is kebab-case (`a-z`, `0-9`, `-`) |
| `blogs/<slug>/assets/` | Images / videos used by that post, referenced with relative paths |
| `blogs/<slug>/refs/` | Source files embedded in the post with Obsidian syntax: `![[refs/relay.rs]]` |
| `authors/<id>.yml` | One file per author: `name`, `github`, `bio`, and optionally `email` |
| `check/` | Check, build and sync scripts: run the check locally before merging |

## 👤 Authors

Before your first post, add `authors/<id>.yml` (see [`authors/jabberwocky238.yml`](authors/jabberwocky238.yml)):

```yaml
name: Your Name
email: you@example.com     # optional; or a list of addresses
github: https://github.com/your-github-id
bio: |
  A few words about yourself.
```

## ✍️ Writing a post

Create `blogs/my-post/index.en.mdx` (and `index.zh-CN.mdx` for a Chinese version):

```mdx
---
title: My post
date: 2026-11-24
authors: [your-author-id]  # must match authors/<id>.yml
tags: [rust, gc]          # optional
summary: One sentence shown in listings.
lang: en                  # en | zh-CN
status: draft             # draft | staged | release | archive
featured: true            # optional: among the featured articles on the home page
series: { slug: my-series, title: My series, order: 1 }  # optional: part 1 of a series
---

Markdown (with GFM tables, task lists…) plus JSX when you need it.
```

## ✅ Checking locally

```sh
cd check
bun install
bun run check
```

The check validates author files, that every post author exists, folder names, required frontmatter fields (including `status`), that post files are named `index.<lang>.mdx` with a matching `lang`,
that relative links, images and `![[refs/...]]` embeds exist inside the post folder, that every file in `refs/` is embedded, and that the MDX compiles.

## 🚀 Publishing

Posts reach [0x00.community/blog](https://0x00.community/blog/) through the **Sync** workflow; the site is not redeployed for a new post.

- `bun run build` (in `check/`) renders every post that is not a `draft` to static HTML in `out/`: components defined in the post run here, at build time, `![[refs/...]]` embeds become code blocks and `assets/` paths point to the site. Posts with `status` `staged`, `release` or `archive` are shown.
- `bun run sync` sends `out/` to a site (`BLOG_SYNC_URL`, `BLOG_SYNC_TOKEN`); the site then holds exactly these posts and images, and removes the ones deleted here.
- A pull request from a branch of this repository is synced to the staging site, and a comment links its posts there. Merging into `main` syncs the staging site and 0x00.community.
- A pull request from a fork gets no secrets: after reading it, a maintainer runs **Actions → Sync → Run workflow** with its number to preview it on the staging site.

To preview locally against a local site (`BLOG_SYNC_TOKEN` set in the site's `.dev.vars`):

```sh
cd check
bun run build
BLOG_SYNC_URL=http://localhost:5173 BLOG_SYNC_TOKEN=<token> bun run sync
```

## 🤝 Contributing

`main` is protected — open a pull request, and run the check locally before merging.
