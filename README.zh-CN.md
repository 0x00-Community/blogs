# 📝 0x00 社区博客

[English](README.md) | 简体中文

0x00 社区的博客文章，统一使用 [MDX](https://mdxjs.com/) 编写。

## 📁 目录结构

| 路径 | 内容 |
| --- | --- |
| `blogs/<slug>/index.<lang>.mdx` | 一篇文章一个文件夹，每种语言一个文件（`index.zh-CN.mdx`、`index.en.mdx`）；`<slug>` 用短横线小写（`a-z`、`0-9`、`-`） |
| `blogs/<slug>/assets/` | 该文章用到的图片 / 视频，用相对路径引用 |
| `blogs/<slug>/refs/` | 文章引用的源码文件，用 Obsidian 语法嵌入：`![[refs/relay.rs]]` |
| `authors/<id>.yml` | 一位作者一个文件：`name`、`github`、`bio`，`email` 可选 |
| `check/` | 检查、编译与同步脚本；合并前在本地运行检查 |

## 👤 作者

第一次投稿前先新建 `authors/<id>.yml`（样例见 [`authors/jabberwocky238.yml`](authors/jabberwocky238.yml)）：

```yaml
name: 你的名字
email: you@example.com     # 可选；多个邮箱写成列表
github: https://github.com/你的-github-id
bio: |
  一段自我介绍。
```

## ✍️ 写一篇文章

新建 `blogs/my-post/index.zh-CN.mdx`（英文版另建 `index.en.mdx`）：

```mdx
---
title: 文章标题
date: 2026-11-24
authors: [你的作者-id]    # 对应 authors/<id>.yml
tags: [rust, gc]          # 可选
summary: 列表里显示的一句话简介。
lang: zh-CN               # en | zh-CN
status: draft             # draft | staged | release | archive
featured: true            # 可选：放进网站首页的精选文章
series: { slug: my-series, title: 系列标题, order: 1 }  # 可选：系列的第 1 篇
---

正文是 Markdown（支持 GFM 表格、任务列表等），需要时可以写 JSX。
```

## ✅ 本地检查

```sh
cd check
bun install
bun run check
```

检查内容：作者文件格式、文章作者必须在 authors/ 中存在、文件夹命名、frontmatter 必填字段（含 `status`）、文章文件名必须是 `index.<lang>.mdx` 且与 `lang` 一致、相对链接、图片和 `![[refs/...]]` 嵌入都在文章文件夹内且存在、`refs/` 里每个文件都被引用、MDX 能正常编译。

## 🚀 发布

文章经 **Sync** 工作流到达 [0x00.community/blog](https://0x00.community/zh-CN/blog/)，发新文章不需要重新部署网站。

- `bun run build`（在 `check/` 下）把所有不是 `draft` 的文章渲染成静态 HTML 写进 `out/`：文章里定义的组件在这里、在编译时运行，`![[refs/...]]` 嵌入展开成代码块，`assets/` 路径改写为网站上的地址。`status` 为 `staged`、`release`、`archive` 的文章会显示。
- `bun run sync` 把 `out/` 发给网站（`BLOG_SYNC_URL`、`BLOG_SYNC_TOKEN`）；网站随后只保留这些文章和图片，这里删掉的也会删掉。
- 本仓库分支发起的 PR 同步到预发布站，并在 PR 里留言给出文章链接；合并到 `main` 后同步到预发布站和 0x00.community。
- fork 发起的 PR 拿不到机密：维护者看过之后，在 **Actions → Sync → Run workflow** 填入 PR 号，同步到预发布站预览。

在本地对着本地网站预览（网站的 `.dev.vars` 里设了 `BLOG_SYNC_TOKEN`）：

```sh
cd check
bun run build
BLOG_SYNC_URL=http://localhost:5173 BLOG_SYNC_TOKEN=<令牌> bun run sync
```

## 🤝 参与贡献

`main` 分支受保护，请提交 PR；合并前在本地运行检查。
