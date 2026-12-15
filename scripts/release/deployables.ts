// What a release carries for a fleet on AWS beside its bundle (stage 70 step 2): the host image's
// record, the checks image's record (stage 69 step 8, `readChecksRecord`) and the sandbox
// function's package.
//
// - **The image** is built and pushed before the bundle (build-image.ts, run by release.yml and by
//   `cos release build`), which writes its record (registry, repository, the index's digest, each
//   platform's digest) to a JSON file. The bundle's build reads it with `--image-file`, so the two
//   builds `cos release build` compares name the same image, and a bundle's bytes never depend on a
//   push.
// - **The sandbox package** (stage 69) comes from the workspace package that declares it in its
//   package.json, `"cos": { "sandboxPackage": "<path of the zip after its build>" }`: the seam
//   stage 69's package fills. `--sandbox-package <zip>` names one directly (tests, and a build of a
//   package made elsewhere). With neither, the release carries none, and the deploy leaves the
//   sandbox functions as they are.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  deployableProblems,
  type ManifestImage,
  type ReleaseManifest,
} from "@composable-os/release";

/** Reads and checks an image record written by build-image.ts. */
export function readImageRecord(file: string): ManifestImage {
  const parsed = JSON.parse(readFileSync(file, "utf8")) as ManifestImage;
  const image: ManifestImage = {
    registry: parsed.registry,
    repository: parsed.repository,
    digest: parsed.digest,
    platforms: { ...parsed.platforms },
  };
  const problems = deployableProblems({ image } as ReleaseManifest);
  if (problems.length) throw new Error(`${file}: ${problems.join("; ")}`);
  return image;
}

/**
 * Reads and checks the checks image's record (stage 69 step 8), written by
 * apps/checks/scripts/build-image.mjs after it pushed the image: the manifest's `checks`.
 */
export function readChecksRecord(file: string): NonNullable<ReleaseManifest["checks"]> {
  const parsed = JSON.parse(readFileSync(file, "utf8")) as {
    repository?: unknown;
    digest?: unknown;
  };
  const checks = { repository: String(parsed.repository), digest: String(parsed.digest) };
  const problems = deployableProblems({ checks } as ReleaseManifest);
  if (problems.length) throw new Error(`${file}: ${problems.join("; ")}`);
  return checks;
}

/** A sandbox package found: its file name in the release and its bytes. */
export interface SandboxPackage {
  file: string;
  bytes: Uint8Array;
  /** Where it was read from, for the build's log. */
  from: string;
}

/** The workspace packages that declare a sandbox package: `[dir, path of the zip]`. */
export function declaredSandboxPackages(root: string): [string, string][] {
  const out: [string, string][] = [];
  for (const parent of ["apps", "packages"]) {
    const dir = join(root, parent);
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir).sort()) {
      const file = join(dir, name, "package.json");
      if (!existsSync(file)) continue;
      const pkg = JSON.parse(readFileSync(file, "utf8")) as { cos?: { sandboxPackage?: unknown } };
      const declared = pkg.cos?.sandboxPackage;
      if (typeof declared === "string" && declared) out.push([`${parent}/${name}`, declared]);
    }
  }
  return out;
}

/**
 * The sandbox package the release carries: `given` (`--sandbox-package`), else the one workspace
 * package that declares one, read after the build. Null when none is declared. Refuses two
 * declarations, and a declared package whose zip the build did not make.
 */
export function findSandboxPackage(root: string, given?: string): SandboxPackage | null {
  if (given) {
    if (!given.endsWith(".zip")) throw new Error(`--sandbox-package ${given} is not a .zip`);
    return { file: "sandbox.zip", bytes: new Uint8Array(readFileSync(given)), from: given };
  }
  const declared = declaredSandboxPackages(root);
  if (declared.length > 1) {
    throw new Error(
      `more than one package declares the sandbox package: ${declared.map(([d]) => d).join(", ")}`,
    );
  }
  const [only] = declared;
  if (!only) return null;
  const [dir, path] = only;
  const zip = join(root, dir, path);
  if (!zip.endsWith(".zip")) throw new Error(`${dir} declares ${path}, not a .zip`);
  if (!existsSync(zip)) {
    throw new Error(`${dir} declares the sandbox package ${path}, but the build made no such file`);
  }
  return {
    file: "sandbox.zip",
    bytes: new Uint8Array(readFileSync(zip)),
    from: `${dir}/${path}`,
  };
}
