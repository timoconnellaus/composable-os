// The app's config for one build, from product.ts (stage 63, ADR 0900): its name, store ids, URL
// scheme, icon, splash, colours and the host it talks to. Nothing here is written by hand: change
// product.ts (`mobile.app`, and `environments.<name>.mobile` for a staging app beside the live one).
//
//   COS_ENV            the environment this build talks to (staging, live); required when
//                      product.ts declares environments
//   COS_APP_BUILD      the build number, the same on both platforms in one CI run
//                      (`cos app build-info`); 1 when unset
//   COS_HOST_URL       local development only: a host other than the environment's own
//                      (http://localhost:8787). A store build never sets it; `cos app check`
//                      refuses an environment with no hostname in product.ts.
import { appBuild } from "@composable-os/product";
import type { ConfigContext, ExpoConfig } from "expo/config";
import { product } from "../../product.ts";
import pkg from "./package.json";

/** Inter's files, bundled into the app (nothing fetched): one per weight the screens draw. */
const INTER = [
  [400, "400Regular/Inter_400Regular.ttf"],
  [500, "500Medium/Inter_500Medium.ttf"],
  [600, "600SemiBold/Inter_600SemiBold.ttf"],
  [700, "700Bold/Inter_700Bold.ttf"],
  // The Gym brand's headings.
  [800, "800ExtraBold/Inter_800ExtraBold.ttf"],
] as const;
const interPath = (file: string) => `./node_modules/@expo-google-fonts/inter/${file}`;

/** What Android calls knowing where the phone is. */
const WHERE = [
  "android.permission.ACCESS_COARSE_LOCATION",
  "android.permission.ACCESS_FINE_LOCATION",
];

/**
 * What the phone says when it asks for its camera and photos, for a photo or a file such as a
 * doctor's letter (the native-photos block). Only an app that has Expo's modules for them asks:
 * `cos add` brings them with the block.
 */
const PHOTOS: NonNullable<ExpoConfig["plugins"]> = [
  [
    "expo-image-picker",
    {
      cameraPermission: "To take a photo you want to add.",
      photosPermission: "To choose a photo you want to add.",
      microphonePermission: false,
    },
  ],
  ["expo-media-library", { savePhotosPermission: "To save a photo to your phone." }],
];
const installed = (name: string) => name in pkg.dependencies;

/** A path from the root of the repo, as this folder sees it. */
function fromApp(path: string): string {
  const dir = product.mobile?.dir ?? "apps/mobile";
  if (path.startsWith(`${dir}/`)) return `./${path.slice(dir.length + 1)}`;
  return `${"../".repeat(dir.split("/").length)}${path}`;
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const build = appBuild(product, process.env.COS_ENV || undefined);
  const number = Number(process.env.COS_APP_BUILD || "1");
  if (!Number.isInteger(number) || number < 1) {
    throw new Error(`COS_APP_BUILD is a whole number from 1, not ${process.env.COS_APP_BUILD}`);
  }
  const store = build.store;
  return {
    ...config,
    name: build.name,
    slug: build.slug,
    scheme: build.scheme,
    version: build.version,
    orientation: "portrait",
    // The app says light or dark itself as it opens (App.tsx), whatever the phone is set to.
    userInterfaceStyle: "automatic",
    // Every screen is drawn in Inter, the family "Inter" (theme.font.family in
    // src/blocks/native-base/theme.ts), with fontWeight choosing among these files. A company's own
    // font replaces both.
    plugins: [
      ...(config.plugins ?? []),
      [
        "expo-font",
        {
          ios: { fonts: INTER.map(([, file]) => interPath(file)) },
          android: {
            fonts: [
              {
                fontFamily: "Inter",
                fontDefinitions: INTER.map(([weight, file]) => ({ path: interPath(file), weight })),
              },
            ],
          },
        },
      ],
      ...PHOTOS.filter(([name]) => typeof name === "string" && installed(name)),
      // The phone's own alerts, only in an app product.ts says takes them (`mobile.app.alerts`).
      ...(store?.alerts ? ["expo-notifications"] : []),
    ],
    ...(store
      ? {
          icon: fromApp(store.icon),
          primaryColor: store.colours.primary,
          backgroundColor: store.colours.background,
          splash: {
            image: fromApp(store.splash.image),
            backgroundColor: store.splash.background,
            resizeMode: "contain",
          },
          ios: {
            bundleIdentifier: store.ids.ios,
            buildNumber: String(number),
            supportsTablet: false,
            // The app uses only the platform's own encryption (HTTPS): no export paperwork.
            config: { usesNonExemptEncryption: false },
            // iOS 16 asks before the app opens the "new event" page (src/calendar.ts); the store
            // wants these words whichever iOS a phone runs.
            // The same for where the phone is (src/where.ts), which only an app with doors asks for.
            infoPlist: {
              NSCalendarsUsageDescription:
                "To put a booking in your calendar when you press Add to phone calendar.",
              NSLocationWhenInUseUsageDescription:
                "To check you are at the door when you press Open the door.",
            },
          },
          android: {
            package: store.ids.android,
            versionCode: number,
            // expo-location asks for these in every app that has it: taken out again unless
            // product.ts says the app opens doors (`mobile.app.doors`).
            ...(store.doors ? {} : { blockedPermissions: WHERE }),
            ...(store.alerts?.firebase
              ? { googleServicesFile: fromApp(store.alerts.firebase) }
              : {}),
            adaptiveIcon: {
              foregroundImage: fromApp(store.icon),
              backgroundColor: store.colours.background,
            },
          },
        }
      : {}),
    extra: {
      ...config.extra,
      environment: build.environment,
      build: number,
      alerts: Boolean(store?.alerts),
      doors: Boolean(store?.doors),
      hostUrl: process.env.COS_HOST_URL || build.hostUrl || "",
      websiteUrl: build.websiteUrl ?? "",
    },
  };
};
