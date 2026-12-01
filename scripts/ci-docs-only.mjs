#!/usr/bin/env node
// CI's fast lane for documents. Reads the changed file paths, one per line, on stdin and prints
// `true` when every one of them is a document, so the workflow can skip the slow jobs. With
// `--site` it prints whether any of them is the docs site's (apps/docs/), whose own checks the
// documents job then runs too.
//
// A document is anything under docs/, a Markdown file at the repository root (README.md,
// AGENTS.md, CONTEXT.md), or anything of the docs site, apps/docs/ (ADR 0930): its pages, its
// generator and its build, which nothing else in the repository imports. Nothing else counts:
// skills/ is read by the version guard, other Markdown under apps/ can be built into a site,
// package READMEs sit beside code, and a pack's docs/overview.md lives in the pack. An empty list
// is not documents only: with nothing to judge by, run everything.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const DOCUMENT = /^(docs\/.+|apps\/docs\/.+|[^/]+\.md)$/;
const SITE = /^apps\/docs\/.+$/;

const clean = (paths) => paths.map((path) => path.trim()).filter(Boolean);

/** Whether `paths` is a non-empty list of documents and nothing else. */
export function docsOnly(paths) {
  const changed = clean(paths);
  return changed.length > 0 && changed.every((path) => DOCUMENT.test(path));
}

/** Whether any of `paths` is the docs site's (its checks and build then run). */
export function touchesSite(paths) {
  return clean(paths).some((path) => SITE.test(path));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const paths = readFileSync(0, "utf8").split("\n");
  const answer = process.argv.includes("--site") ? touchesSite(paths) : docsOnly(paths);
  process.stdout.write(`${answer}\n`);
}
