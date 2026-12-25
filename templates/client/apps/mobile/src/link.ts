// A link into the app (`<scheme>://calendar/<booking id>`, from an email or a notification): the tab
// it opens, and there the thing with that id.
import { useEffect, useState } from "react";
import { Linking } from "react-native";
import type { AppLink } from "./blocks/native-app/app-shell.tsx";

/** Where an address goes among the app's tabs; null for one that names none of them. */
export function linkOf<K extends string>(url: string, tabs: readonly K[]): AppLink<K> | null {
  const [, name, id] =
    /^[a-z][a-z0-9+.-]*:\/\/([a-z]+)(?:\/([\w-]+))?\/?(?:[?#].*)?$/i.exec(url) ?? [];
  const tab = tabs.find((key) => key === name);
  if (!tab) return null;
  return id ? { tab, at: id } : { tab };
}

/**
 * The link the app was opened with, then each one that comes while it is open. `tabs`: the keys of
 * the app's tabs, made once.
 */
export function useAppLink<K extends string>(tabs: readonly K[]): AppLink<K> | null {
  const [link, setLink] = useState<AppLink<K> | null>(null);
  useEffect(() => {
    let live = true;
    const follow = (url: string | null | undefined) => {
      const to = live && url ? linkOf(url, tabs) : null;
      if (to) setLink(to);
    };
    Linking.getInitialURL().then(follow, () => undefined);
    const later = Linking.addEventListener("url", ({ url }) => follow(url));
    return () => {
      live = false;
      later.remove();
    };
  }, [tabs]);
  return link;
}
