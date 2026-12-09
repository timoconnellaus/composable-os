// A part written into a block (blocks/<name>/, packs/<id>/blocks/<name>/): a client app copies a
// block and has no packages/ui, so the block imports the web base layer's blocks beside it
// (blocks/web-base.mjs writes them from packages/ui), as the packs' own blocks do:
// "../ui-button/button.tsx", never "@composable-os/ui/components/button". A pack's blocks and the
// base layer's are side by side in a client app, and in the pack's tsconfig (rootDirs).
import { COMPONENTS } from "../../../blocks/web-base.mjs";

/** Whether a file is a web block's: in a blocks folder, and not the phone's base layer. */
export function inBlock(out) {
  return Boolean(
    out && /(?:^|\/)blocks\/[^/]+\/[^/]+$/.test(out) && !/(?:^|\/)blocks\/native-/.test(out),
  );
}

/**
 * A file of the phone's base layer as a pack's block imports it: the base layer is beside the
 * pack's blocks in a client app (and in the pack's tsconfig, rootDirs), so "../native-base/x.tsx".
 */
export function nativeBaseImport(out, rel) {
  const inPack = /(?:^|\/)packs\/[^/]+\/blocks\/[^/]+\/[^/]+$/.test(out ?? "");
  const file = /(?:^|\/)blocks\/native-base\/([^/]+)$/.exec(rel)?.[1];
  return inPack && file ? `../native-base/${file}` : rel;
}

/** An import as the file written takes it: packages/ui's as the base layer's block in a block. */
export function blockImport(ctx, from, spec = {}, components = COMPONENTS) {
  if (ctx.platform === "native" || !inBlock(spec.out ?? ctx.opts?.out)) return from;
  if (from === "@composable-os/ui/lib/utils") return "../ui-utils/utils.ts";
  // A part of the app (#/components/…) is no part a client app has.
  if (from.startsWith("#/"))
    ctx.faults.push({
      kind: "not-in-base-layer",
      id: spec.id,
      path: spec.out ?? ctx.opts?.out,
      message: `imports ${from}, the app's own part: a block takes only packages/ui's parts, so move the part there first`,
    });
  const name = /^@composable-os\/ui\/components\/([a-z0-9-]+)$/.exec(from)?.[1];
  if (!name) return from;
  if (!components.includes(name))
    ctx.faults.push({
      kind: "not-in-base-layer",
      id: spec.id,
      path: spec.out ?? ctx.opts?.out,
      message: `imports ${from}, which is not in the web base layer: add "${name}" to COMPONENTS in blocks/web-base.mjs`,
    });
  return `../ui-${name}/${name}.tsx`;
}
