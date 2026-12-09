#!/usr/bin/env node
// The TV app's build and its install over ADB (stage 83 step 6), from the repo's root:
//
//   pnpm tv:build     ./gradlew assembleDebug, and assembleRelease when keystore.properties is
//                     here (a signed release build)
//   pnpm tv:install   adb install -r: the signed release build if there is one, else the debug
//                     build, on the TV adb is connected to (`adb connect <tv>:5555` first; with
//                     several devices, ANDROID_SERIAL=<tv>:5555 names it)
//
// COS_ENV picks the environment when product.ts declares several (as for the phone app). See
// README.md for the whole runbook.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir, platform } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outputs = join(here, "app", "build", "outputs", "apk");

/** Runs a command here, its output shown; exits with its code when it fails. */
function run(command, args, env = process.env) {
  const result = spawnSync(command, args, { cwd: here, stdio: "inherit", env });
  if (result.error) {
    console.error(`${command}: ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) process.exit(result.status ?? 1);
}

/** The Java Gradle runs on: JAVA_HOME, else Android Studio's own on a Mac. */
function javaEnv() {
  if (process.env.JAVA_HOME) return process.env;
  const studio = "/Applications/Android Studio.app/Contents/jbr/Contents/Home";
  return existsSync(studio) ? { ...process.env, JAVA_HOME: studio } : process.env;
}

/** adb: on the PATH, else in the Android SDK. */
function adb() {
  const sdk =
    process.env.ANDROID_HOME ??
    process.env.ANDROID_SDK_ROOT ??
    (platform() === "darwin" ? join(homedir(), "Library", "Android", "sdk") : undefined);
  const inSdk = sdk
    ? join(sdk, "platform-tools", platform() === "win32" ? "adb.exe" : "adb")
    : null;
  const onPath = spawnSync("adb", ["version"], { stdio: "ignore" }).status === 0;
  if (onPath) return "adb";
  if (inSdk && existsSync(inSdk)) return inSdk;
  console.error("adb is not installed: install Android Studio's platform tools (README.md).");
  process.exit(1);
}

function build() {
  const gradlew = platform() === "win32" ? "gradlew.bat" : "./gradlew";
  const tasks = ["assembleDebug"];
  if (existsSync(join(here, "keystore.properties"))) tasks.push("assembleRelease");
  else console.log("No keystore.properties: the debug build only (README.md, Release build).");
  run(gradlew, tasks, javaEnv());
  console.log(
    `Built: ${tasks.map((t) => apkFor(t === "assembleDebug" ? "debug" : "release")).join(", ")}`,
  );
}

function apkFor(kind) {
  return join(outputs, kind, `app-${kind}.apk`);
}

function install() {
  const release = apkFor("release");
  const apk = existsSync(release) ? release : apkFor("debug");
  if (!existsSync(apk)) {
    console.error("There is no build to install: pnpm tv:build first.");
    process.exit(1);
  }
  console.log(`Installing ${apk}`);
  run(adb(), ["install", "-r", apk]);
}

const command = process.argv[2];
if (command === "build") build();
else if (command === "install") install();
else {
  console.error("Usage: node tv.mjs build|install");
  process.exit(1);
}
