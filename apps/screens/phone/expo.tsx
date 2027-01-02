// Expo's modules as a browser can stand in for them (vite.config.ts joins each import here): the
// secure store and the files are the page's own storage, a page opened in the phone's browser is a
// new tab, and what only a phone has answers as a phone whose owner said no. Nothing here is part
// of the app: a phone still has to be tried by a person.
import type { ReactNode } from "react";

// expo-constants
export default {
  deviceName: "Browser",
  expoConfig: {
    version: "1.0.0",
    extra: {
      hostUrl: location.origin,
      websiteUrl: `${location.origin}/website`,
      alerts: false,
      doors: false,
    },
  },
};

// expo-secure-store
export const getItem = (key: string) => localStorage.getItem(key);
export const getItemAsync = async (key: string) => localStorage.getItem(key);
export const setItemAsync = async (key: string, value: string) => localStorage.setItem(key, value);
export const deleteItemAsync = async (key: string) => localStorage.removeItem(key);

// expo-crypto
export const CryptoDigestAlgorithm = { SHA256: "SHA-256" } as const;
export const getRandomBytes = (n: number) => crypto.getRandomValues(new Uint8Array(n));
export const digest = (algorithm: string, data: BufferSource) =>
  crypto.subtle.digest(algorithm, data);

// expo-file-system: a folder is a start of a key in the page's storage.
const PREFIX = "file:";
type Part = string | { uri: string };
const join = (parts: readonly Part[]) =>
  parts.map((part) => (typeof part === "string" ? part : part.uri)).join("/");
export const Paths = { cache: { uri: "cache" }, document: { uri: "document" } };
export class Directory {
  readonly uri: string;
  constructor(...parts: Part[]) {
    this.uri = join(parts);
  }
  private keys() {
    return Object.keys(localStorage).filter((key) => key.startsWith(`${PREFIX}${this.uri}/`));
  }
  get exists() {
    return this.keys().length > 0;
  }
  create() {}
  delete() {
    for (const key of this.keys()) localStorage.removeItem(key);
  }
}
export class File {
  readonly uri: string;
  constructor(...parts: Part[]) {
    this.uri = join(parts);
  }
  get exists() {
    return localStorage.getItem(PREFIX + this.uri) !== null;
  }
  async text() {
    return localStorage.getItem(PREFIX + this.uri) ?? "";
  }
  create() {}
  write(value: string) {
    localStorage.setItem(PREFIX + this.uri, value);
  }
  delete() {
    localStorage.removeItem(PREFIX + this.uri);
  }
  /** Fetched as the phone fetches it, with the session's headers; its size is what is kept. */
  static async downloadFileAsync(url: string, to: File, options: RequestInit = {}) {
    const answer = await fetch(url, options);
    if (!answer.ok) throw new Error(`The file could not be fetched: ${answer.status}`);
    to.write(`${answer.headers.get("content-type")} ${(await answer.blob()).size}`);
    return to;
  }
}

// expo-sharing: says what the phone's share sheet was given, for a test to read.
export const shareAsync = async (uri: string) => {
  document.body.dataset.shared = localStorage.getItem(PREFIX + uri) ?? "";
};

// expo-web-browser: the pay page opens in a tab, and the sheet is closed when the tab is.
export const openBrowserAsync = async (url: string) => {
  const tab = window.open(url, "_blank");
  await new Promise<void>((done) => {
    const watch = setInterval(() => {
      if (tab && !tab.closed) return;
      clearInterval(watch);
      done();
    }, 200);
  });
};
export const dismissBrowser = async () => undefined;

// expo-image-picker, expo-document-picker and expo-media-library: the browser's own file picker.
const chooseFile = (accept: string) =>
  new Promise<globalThis.File | null>((done) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.style.display = "none";
    input.onchange = () => {
      done(input.files?.[0] ?? null);
      input.remove();
    };
    input.oncancel = () => done(null);
    document.body.append(input);
    input.click();
  });
async function pick(accept: string) {
  const file = await chooseFile(accept);
  if (!file) return { canceled: true as const, assets: [] };
  const uri = URL.createObjectURL(file);
  const asset = { uri, fileName: file.name, name: file.name, mimeType: file.type };
  return { canceled: false as const, assets: [{ ...asset, fileSize: file.size, size: file.size }] };
}
export const launchCameraAsync = () => pick("image/*");
export const launchImageLibraryAsync = () => pick("image/*");
export const getDocumentAsync = () => pick("image/*,application/pdf");
export const requestCameraPermissionsAsync = async () => ({ granted: true });
export const requestPermissionsAsync = async () => ({ granted: false });
export const Asset = { create: async () => undefined };

// expo-location, expo-calendar and expo-notifications: a phone whose owner said no.
export const requestForegroundPermissionsAsync = async () => ({ granted: false });
export const Accuracy = { Balanced: 3, High: 4 };
export const getLastKnownPositionAsync = async () => null;
export const getCurrentPositionAsync = async () => null;
export const requestCalendarPermissionsAsync = async () => ({ granted: false });
export const createEventInCalendarAsync = async () => ({ action: "canceled" });
export const AndroidImportance = { HIGH: 4 };
export const AndroidNotificationVisibility = { PRIVATE: 0 };

// react-native-safe-area-context: a screen with no notch.
export const SafeAreaProvider = ({ children }: { children: ReactNode }) => children;
export const useSafeAreaInsets = () => ({ top: 0, bottom: 0, left: 0, right: 0 });
