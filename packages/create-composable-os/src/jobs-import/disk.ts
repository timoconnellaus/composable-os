// The trade folder off the disk (stage 132 step 2): each file's text by name, for
// `readTradeFolder` to check. A file whose name starts with a dot (the Finder's own) is not the
// business's and is passed over; any other file is named, so the checker can say it is not one
// the import reads. A file the import does not read is never opened.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { TRADE_FILES } from "./format.ts";

export function readTradeDisk(dir: string): Record<string, string> {
  const root = resolve(dir);
  if (!existsSync(root) || !statSync(root).isDirectory()) throw new Error(`${dir} is not a folder`);
  const files: Record<string, string> = {};
  for (const name of readdirSync(root).sort()) {
    if (name.startsWith(".")) continue;
    const known = (TRADE_FILES as readonly string[]).includes(name);
    if (!statSync(join(root, name)).isFile()) {
      // A folder inside is named like any file the import does not read; one with a known
      // file's name falls to the same message, never to an empty file.
      files[known ? `${name}/` : name] = "";
      continue;
    }
    files[name] = known ? readFileSync(join(root, name), "utf8") : "";
  }
  return files;
}
