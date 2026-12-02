#!/usr/bin/env node
// Masks Cloudflare account ids in a failure report before it is uploaded (install-test.yml): the
// report of a run against the real test account (upgrade.log, Playwright's report and traces) is
// an artifact of a public repository, and GitHub masks secrets in logs only, never in artifacts.
//
//   node scripts/mask-report.mjs <file or folder>...
//
// Masked: the account id in CLOUDFLARE_ACCOUNT_ID (or --account-id), and anything shaped like
// one (32 hex digits standing alone), in every file under the paths given: inside zip files
// (Playwright's traces, nested too) and inside the zip the HTML report carries as base64. The
// files are rewritten in place, then scanned again; the exit code is 1 if anything is left, or if
// a file could not be read (a zip it cannot open), so the workflow uploads nothing then.
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { crc32, deflateRawSync, inflateRawSync } from "node:zlib";

export const MASK = "[masked]";
const HEX32 = /(?<![0-9A-Fa-f])[0-9A-Fa-f]{32}(?![0-9A-Fa-f])/g;
const BASE64_ZIP = /(data:application\/zip;base64,)([A-Za-z0-9+/=]+)/g;
const ZIP_MAGIC = [0x50, 0x4b, 0x03, 0x04];
const EMPTY_ZIP_MAGIC = [0x50, 0x4b, 0x05, 0x06];

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function startsWith(bytes, magic) {
  return bytes.length >= magic.length && magic.every((b, i) => bytes[i] === b);
}

export function isZip(bytes) {
  return startsWith(bytes, ZIP_MAGIC) || startsWith(bytes, EMPTY_ZIP_MAGIC);
}

/** Masks text (any bytes read as latin1, which keeps every other byte as it was). */
export function maskText(text, accountIds = []) {
  let out = text;
  for (const id of accountIds) {
    if (id) out = out.replace(new RegExp(escapeRegExp(id), "gi"), MASK);
  }
  out = out.replace(HEX32, MASK);
  // The HTML report carries its data as a base64 zip: masked inside, encoded again.
  return out.replace(BASE64_ZIP, (_all, prefix, data) => {
    const bytes = Buffer.from(data, "base64");
    if (!isZip(bytes)) return `${prefix}${data}`;
    return `${prefix}${maskZip(bytes, accountIds).toString("base64")}`;
  });
}

/** Masks one file's bytes: a zip entry by entry, anything else as text. */
export function maskBytes(bytes, accountIds = []) {
  if (isZip(bytes)) return maskZip(bytes, accountIds);
  return Buffer.from(maskText(Buffer.from(bytes).toString("latin1"), accountIds), "latin1");
}

/** The entries of a zip: name and content. Refuses what it cannot read (fails closed). */
export function readZip(bytes) {
  const buf = Buffer.from(bytes);
  let end = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new Error("not a zip: no end of central directory");
  const count = buf.readUInt16LE(end + 10);
  let at = buf.readUInt32LE(end + 16);
  if (count === 0xffff || at === 0xffffffff) throw new Error("zip64 is not supported");
  const entries = [];
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(at) !== 0x02014b50) throw new Error("bad central directory entry");
    const method = buf.readUInt16LE(at + 10);
    const compressed = buf.readUInt32LE(at + 20);
    const nameLength = buf.readUInt16LE(at + 28);
    const extraLength = buf.readUInt16LE(at + 30);
    const commentLength = buf.readUInt16LE(at + 32);
    const local = buf.readUInt32LE(at + 42);
    const name = buf.subarray(at + 46, at + 46 + nameLength).toString("utf8");
    if (buf.readUInt32LE(local) !== 0x04034b50) throw new Error(`bad local header: ${name}`);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(start, start + compressed);
    let data;
    if (method === 0) data = Buffer.from(raw);
    else if (method === 8) data = inflateRawSync(raw);
    else throw new Error(`zip method ${method} is not supported: ${name}`);
    entries.push({ name, data });
    at += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

/** A zip of these entries, each deflated. */
export function writeZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBytes = Buffer.from(name, "utf8");
    const compressed = deflateRawSync(data);
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // utf-8 names
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, nameBytes, compressed);
    centrals.push(central, nameBytes);
    offset += local.length + nameBytes.length + compressed.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

/** A zip with every entry masked (zips inside it too). */
export function maskZip(bytes, accountIds = []) {
  return writeZip(
    readZip(bytes).map(({ name, data }) => ({ name, data: maskBytes(data, accountIds) })),
  );
}

/** What is still unmasked in these bytes, looking inside zips: a list of where. */
export function findUnmasked(bytes, accountIds = [], where = "") {
  if (isZip(bytes)) {
    return readZip(bytes).flatMap(({ name, data }) =>
      findUnmasked(data, accountIds, `${where}!${name}`),
    );
  }
  const text = Buffer.from(bytes).toString("latin1");
  const found = [];
  if (new RegExp(HEX32.source).test(text)) found.push(`${where}: a 32-hex id`);
  for (const id of accountIds) {
    if (id && text.toLowerCase().includes(id.toLowerCase())) found.push(`${where}: the account id`);
  }
  for (const [, , data] of text.matchAll(BASE64_ZIP)) {
    const inner = Buffer.from(data, "base64");
    if (isZip(inner)) found.push(...findUnmasked(inner, accountIds, `${where}#base64`));
  }
  return found;
}

function filesUnder(path) {
  let stat;
  try {
    stat = statSync(path);
  } catch {
    return [];
  }
  if (stat.isFile()) return [path];
  if (!stat.isDirectory()) return [];
  return readdirSync(path).flatMap((name) => filesUnder(join(path, name)));
}

/** Masks every file under `paths` in place; returns what is left unmasked (empty when clean). */
export function maskPaths(paths, accountIds = []) {
  const left = [];
  for (const file of paths.flatMap(filesUnder)) {
    const before = readFileSync(file);
    const after = maskBytes(before, accountIds);
    if (!after.equals(before)) writeFileSync(file, after);
    left.push(...findUnmasked(after, accountIds, file));
  }
  return left;
}

function main(argv) {
  const ids = [process.env.CLOUDFLARE_ACCOUNT_ID ?? ""];
  const paths = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--account-id") ids.push(argv[++i] ?? "");
    else paths.push(argv[i]);
  }
  if (!paths.length) {
    console.error("usage: node scripts/mask-report.mjs [--account-id <id>] <file or folder>...");
    return 2;
  }
  let left;
  try {
    left = maskPaths(paths, ids.filter(Boolean));
  } catch (error) {
    console.error(`mask-report: ${error.message}`);
    return 1;
  }
  if (left.length) {
    console.error(`mask-report: still unmasked:\n${left.join("\n")}`);
    return 1;
  }
  console.log(`mask-report: masked ${paths.join(", ")}`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  process.exit(main(process.argv.slice(2)));
