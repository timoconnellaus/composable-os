// The sandbox function's package (stage 69; the release packages it, stage 70 step 2): the
// function's entry bundled for Lambda's Node runtime into dist/function/:
//   index.mjs   the handler (`index.handler`): the function's own process (src/function/handler.ts)
//   run.mjs     a run's process, one per run of a client's code (src/function/run-child.ts)
//   package.json  { "type": "module" }
// and zips them into dist/sandbox.zip, the package the release carries as sandbox/sandbox.zip
// (package.json's `cos.sandboxPackage`, read by scripts/release/deployables.ts). The zip is
// deterministic (sorted entries, a fixed date, fixed modes), so two builds of one commit make the
// same bytes and `cos release build` can compare them.
// Nothing else goes in: the SDK and the extension's modules arrive as data, through the door.
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateRawSync } from "node:zlib";
import { build } from "esbuild";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "..", "dist", "function");
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
const common = {
  bundle: true,
  format: "esm",
  platform: "node",
  // Lambda's nodejs24.x, the Node the host runs (stage 69: "the Node version the host does").
  target: "node24",
  legalComments: "none",
  logLevel: "warning",
};
await build({
  ...common,
  entryPoints: [join(here, "..", "src", "function", "handler.ts")],
  outfile: join(out, "index.mjs"),
});
await build({
  ...common,
  entryPoints: [join(here, "..", "src", "function", "run-child.ts")],
  outfile: join(out, "run.mjs"),
});
await writeFile(join(out, "package.json"), `${JSON.stringify({ type: "module" })}\n`);
const names = ["index.mjs", "package.json", "run.mjs"];
const files = await Promise.all(
  names.map(async (name) => ({ name, bytes: await readFile(join(out, name)) })),
);
const zip = join(here, "..", "dist", "sandbox.zip");
await writeFile(zip, zipOf(files));
console.log(`built the sandbox function into ${out} and its package ${zip}`);

/**
 * A zip of `files`, deflated, every entry dated 1980-01-01 00:00 with mode 0644, in the order
 * given. Just what Lambda reads: no extra fields, no zip64.
 * @param {{ name: string, bytes: Uint8Array }[]} files
 */
function zipOf(files) {
  const DOS_DATE = (0 << 9) | (1 << 5) | 1; // 1980-01-01
  const local = [];
  const central = [];
  let offset = 0;
  for (const { name, bytes } of files) {
    const nameBytes = Buffer.from(name, "utf8");
    const data = deflateRawSync(bytes, { level: 9 });
    const crc = crc32(bytes);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(20, 4); // version needed
    head.writeUInt16LE(0x0800, 6); // UTF-8 names
    head.writeUInt16LE(8, 8); // deflate
    head.writeUInt16LE(0, 10); // time
    head.writeUInt16LE(DOS_DATE, 12);
    head.writeUInt32LE(crc, 14);
    head.writeUInt32LE(data.length, 18);
    head.writeUInt32LE(bytes.length, 22);
    head.writeUInt16LE(nameBytes.length, 26);
    head.writeUInt16LE(0, 28);
    local.push(head, nameBytes, data);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE((3 << 8) | 20, 4); // made by: Unix
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(0x0800, 8);
    entry.writeUInt16LE(8, 10);
    entry.writeUInt16LE(0, 12);
    entry.writeUInt16LE(DOS_DATE, 14);
    entry.writeUInt32LE(crc, 16);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt32LE(bytes.length, 24);
    entry.writeUInt16LE(nameBytes.length, 28);
    entry.writeUInt32LE((0o100644 << 16) >>> 0, 38); // external attributes: a 0644 file
    entry.writeUInt32LE(offset, 42);
    central.push(entry, nameBytes);
    offset += head.length + nameBytes.length + data.length;
  }
  const centralBytes = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralBytes.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, centralBytes, end]);
}
