// The trade folder off the disk (stage 132 step 2): each file's text by name, for
// `readTradeFolder` to check. A file whose name starts with a dot (the Finder's own) is not the
// business's and is passed over; any other file is kept by name with no text, so the checker can count it as not one
// the import reads. A file the import does not read is never opened.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { TRADE_FILES } from "./format.ts";

export function readTradeDisk(dir: string): Record<string, string> {
  const root = resolve(dir);
  if (!existsSync(root) || !statSync(root).isDirectory()) throw new Error(`${dir} is not a folder`);
  // No prototype: a file may be named anything, `__proto__` included.
  const files: Record<string, string> = Object.create(null);
  for (const name of readdirSync(root).sort()) {
    if (name.startsWith(".")) continue;
    const known = (TRADE_FILES as readonly string[]).includes(name);
    // A link that leads nowhere has no stat: it is counted with what the import does not read.
    const isFile = statSync(join(root, name), { throwIfNoEntry: false })?.isFile() ?? false;
    if (known && isFile) files[name] = readFileSync(join(root, name), "utf8");
    // A folder with a known file's name is kept apart from the file it is not.
    else files[known ? `${name}/` : name] = "";
  }
  return files;
}
