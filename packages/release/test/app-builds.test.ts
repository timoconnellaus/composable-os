// The app's builds (stage 63, ADR 0901) through the deployment's database (a deployment database in
// memory here; postgres-database.test.ts runs the same store's SQL on Postgres): `cos app record`
// writes core_app_build as the deploy path writes core_install, and refuses a changed store id or
// a used build number; a host without the table (stage 63 step 4) has nothing recorded and records
// nothing.
import { describe, expect, it } from "vitest";
import {
  type AppBuildRecord,
  AppBuildRefused,
  appBuilds,
  nextBuildNumber,
  recordAppBuild,
} from "../src/index.ts";
import { memoryDeployment } from "../src/testing/index.ts";

const build = (over: Partial<AppBuildRecord> = {}): AppBuildRecord => ({
  environment: "staging",
  platform: "ios",
  app_version: "1.0.0",
  build_number: 1,
  api_version: "v1",
  app_id: "com.example.gym.staging",
  commit_sha: "a".repeat(40),
  uploaded_at: "2026-11-24T00:00:00.000Z",
  supported: 1,
  ...over,
});

function withTable() {
  const database = memoryDeployment();
  database.builds = [];
  return database.appBuilds();
}

describe("core_app_build", () => {
  it("records each platform's build, and the next number is the highest plus one", async () => {
    const db = withTable();
    expect(nextBuildNumber((await appBuilds(db, "staging")) ?? [])).toBe(1);
    expect(await recordAppBuild(db, build())).toBe("recorded");
    expect(await recordAppBuild(db, build({ platform: "android", build_number: 1 }))).toBe(
      "recorded",
    );
    expect(await recordAppBuild(db, build({ build_number: 4 }))).toBe("recorded");
    const builds = (await appBuilds(db, "staging")) ?? [];
    expect(builds.map((b) => `${b.platform}/${b.build_number}`)).toEqual([
      "ios/4",
      "android/1",
      "ios/1",
    ]);
    expect(nextBuildNumber(builds)).toBe(5);
    // Another environment's builds are its own.
    expect(await appBuilds(db, "live")).toEqual([]);
  });

  it("re-recording a build is a no-op; a used or lower number and a changed id are refused", async () => {
    const db = withTable();
    await recordAppBuild(db, build({ build_number: 3 }));
    expect(await recordAppBuild(db, build({ build_number: 3 }))).toBe("already");
    await expect(
      recordAppBuild(db, build({ build_number: 3, commit_sha: "b".repeat(40) })),
    ).rejects.toThrow(/ios build 3 is already recorded/);
    await expect(recordAppBuild(db, build({ build_number: 2 }))).rejects.toThrow(
      /lower than build 3/,
    );
    await expect(
      recordAppBuild(db, build({ build_number: 4, app_id: "com.example.other" })),
    ).rejects.toBeInstanceOf(AppBuildRefused);
    expect((await appBuilds(db, "staging"))?.length).toBe(1);
  });

  it("a host without core_app_build has nothing recorded, and records nothing", async () => {
    const db = memoryDeployment().appBuilds();
    expect(await appBuilds(db, "staging")).toBeNull();
    await expect(recordAppBuild(db, build())).rejects.toThrow(/has no core_app_build yet/);
  });
});
