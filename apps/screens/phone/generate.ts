// What the phone app's own generated files are for the Gym product, as `cos create --with-mobile`
// and `cos add` write them in a client's repository: its typed client (only the operations a member
// may call, so a screen that calls another fails here as it would on a phone), and the sections its
// packs add to Account. vite.config.ts runs it at the start.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { toManifest } from "@composable-os/sdk";
import { productContract, renderClient } from "../../../packages/client-gen/src/index.ts";
import { gym } from "../../../products/gym/product.ts";

const packs = import.meta.glob<{ default: Parameters<typeof toManifest>[0] }>(
  "../../../packs/*/index.ts",
  { eager: true },
);

/** The file of a folder that exports `name`. */
function fileExporting(folder: string, name: RegExp): string | undefined {
  return readdirSync(folder).find(
    (file) => /\.tsx?$/.test(file) && name.test(readFileSync(join(folder, file), "utf8")),
  );
}

export function generate(root: string, out: string): void {
  const loaded = gym.packs.map((id) => {
    const pack = packs[`../../../packs/${id}/index.ts`];
    if (!pack) throw new Error(`No pack named ${id}`);
    return { id, extension: pack.default };
  });
  mkdirSync(out, { recursive: true });
  const files = renderClient(productContract(loaded.map((p) => p.extension)), {
    product: gym.id,
    glossary: gym.glossary,
  });
  writeFileSync(join(out, "customer.ts"), files["customer.ts"] ?? "");

  const sections = loaded
    .flatMap(({ id, extension }) =>
      Object.entries(toManifest(extension).portal ?? {}).flatMap(([key, section]) => {
        if (!section.native) return [];
        const { block, export: name } = section.native;
        const folder = join(root, "packs", id, "blocks", block);
        const file = fileExporting(folder, new RegExp(`export (?:function|const) ${name}\\b`));
        if (!file) throw new Error(`${block} exports no ${name}`);
        const hooks = `create${id[0]?.toUpperCase()}${id.slice(1)}Hooks`;
        return [
          {
            id,
            key,
            label: section.label,
            order: section.order,
            name,
            hooks,
            path: join(folder, file),
          },
        ];
      }),
    )
    .sort((a, b) => a.order - b.order);
  const factories = new Map(sections.map((s) => [s.hooks, s.id]));
  writeFileSync(
    join(out, "account-sections.ts"),
    [
      ...[...factories].map(
        ([hooks, id]) => `import { ${hooks} } from "@composable-os/pack-${id}/client";`,
      ),
      ...sections.map((s) => `import { ${s.name} } from ${JSON.stringify(s.path)};`),
      "export const ACCOUNT_SECTIONS = [",
      ...sections.map(
        (s) =>
          `  { key: "${s.id}.${s.key}", pack: "${s.id}", label: ${JSON.stringify(s.label)}, order: ${s.order}, component: ${s.name}, hooks: ${s.hooks} },`,
      ),
      "];",
      "",
    ].join("\n"),
  );
}
