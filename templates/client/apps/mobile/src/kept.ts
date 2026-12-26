// What the app keeps on the phone to show with no signal: the last calendar read (stage 142) and the
// last posts on Home (stage 156). The app signs in one person at a time, and App.tsx takes it all
// away when they sign out and before the next one's first read. In the phone's cache, so no backup
// of the phone holds it, and never a photo.
import type { DeviceKeep } from "@composable-os/client";
import { Directory, File, Paths } from "expo-file-system";

const folder = () => new Directory(Paths.cache, "kept");
const file = (key: string) => new File(folder(), `${key}.json`);

/** Keeps one answer under a name of its own. */
export const keptAs = (key: string): DeviceKeep => ({
  key,
  storage: {
    getItem: async (name) => (file(name).exists ? await file(name).text() : null),
    setItem: (name, value) => {
      if (!folder().exists) folder().create();
      file(name).write(value);
    },
    removeItem: (name) => {
      if (file(name).exists) file(name).delete();
    },
  },
});

/** Takes everything kept off the phone. */
export function forgetKept(): void {
  if (folder().exists) folder().delete();
}
