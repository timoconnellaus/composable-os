// The mobile app's builds a host knows (stage 63, ADR 0901): `core_app_build`, one row per build
// sent to a store's testing track, written by `cos app record` through the deployment's database,
// as the deploy path writes core_install (database.ts). No operation writes it, and it holds no
// personal data. The table is core migration 1370 (stage 63 step 4): a host without it has nothing
// recorded yet, and records nothing.

export const APP_PLATFORMS = ["ios", "android"] as const;
export type AppPlatform = (typeof APP_PLATFORMS)[number];

/** One row of core_app_build. */
export interface AppBuildRecord {
  environment: string;
  platform: AppPlatform;
  /** The version people see (`mobile.app.version`). */
  app_version: string;
  /** The build number, the same on both platforms in one CI run. */
  build_number: number;
  /** The API version the build's generated client calls (`v1`). */
  api_version: string;
  /** The bundle identifier (iOS) or package name (Android) it was built with. */
  app_id: string;
  commit_sha: string | null;
  uploaded_at: string;
  /** 1 until the minimum build for its platform passes it (stage 63 step 4). */
  supported: number;
}

export const APP_BUILD_COLUMNS = [
  "environment",
  "platform",
  "app_version",
  "build_number",
  "api_version",
  "app_id",
  "commit_sha",
  "uploaded_at",
  "supported",
] as const satisfies readonly (keyof AppBuildRecord)[];

/** A record refused: the reason is for the person running the command. */
export class AppBuildRefused extends Error {}

/** Where an environment's builds are read and a new one written: the deployment's database. */
export interface AppBuildStore {
  /**
   * The environment's recorded builds, the highest build first (at most `limit`), or null when the
   * host has no core_app_build yet.
   */
  read(environment: string, limit: number): Promise<AppBuildRecord[] | null>;
  insert(record: AppBuildRecord): Promise<void>;
}

/**
 * An environment's recorded builds, the highest build first (at most `limit`), or null when the
 * host has no core_app_build yet (stage 63 step 4).
 */
export function appBuilds(
  store: AppBuildStore,
  environment: string,
  limit = 200,
): Promise<AppBuildRecord[] | null> {
  return store.read(environment, Math.max(1, Math.min(1000, limit)));
}

/** The next build number: the highest recorded, across both platforms, plus one. */
export function nextBuildNumber(builds: readonly AppBuildRecord[]): number {
  return builds.reduce((max, b) => Math.max(max, Number(b.build_number)), 0) + 1;
}

/**
 * Why `appId` may not be built for `platform`: the latest recorded build there has another id. A
 * store id never changes once published (a new id is a new app in the store).
 */
export function recordedIdProblem(
  builds: readonly AppBuildRecord[],
  platform: AppPlatform,
  appId: string,
): string | null {
  const latest = builds.find((b) => b.platform === platform);
  if (!latest || latest.app_id === appId) return null;
  return `the ${platform} app was recorded as ${latest.app_id} (build ${latest.build_number}); product.ts now says ${appId}. A store id never changes once published: put it back, or make a new app in the store on purpose and say so in an ADR`;
}

/**
 * Records one build (`cos app record`). Re-recording the same build of the same commit is a no-op
 * ("already"); a build number already used or lower than the platform's highest, or an id that
 * differs from the recorded one, is refused.
 */
export async function recordAppBuild(
  store: AppBuildStore,
  record: AppBuildRecord,
): Promise<"recorded" | "already"> {
  const builds = await appBuilds(store, record.environment, 1000);
  if (builds === null) {
    throw new AppBuildRefused(
      "the host has no core_app_build yet: it is on a release from before the app's builds were recorded (stage 63). Upgrade the host first (cos deploy), then record the build",
    );
  }
  const same = builds.find(
    (b) => b.platform === record.platform && Number(b.build_number) === record.build_number,
  );
  if (same) {
    if (same.commit_sha === record.commit_sha && same.app_id === record.app_id) return "already";
    throw new AppBuildRefused(
      `${record.platform} build ${record.build_number} is already recorded (commit ${same.commit_sha ?? "none"}): each build number is used once`,
    );
  }
  const problem = recordedIdProblem(builds, record.platform, record.app_id);
  if (problem) throw new AppBuildRefused(problem);
  const highest = builds.find((b) => b.platform === record.platform);
  if (highest && Number(highest.build_number) > record.build_number) {
    throw new AppBuildRefused(
      `${record.platform} build ${record.build_number} is lower than build ${highest.build_number}, already recorded: the stores take only a higher one`,
    );
  }
  await store.insert(record);
  return "recorded";
}
