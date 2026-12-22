// The library's pictures on a screen (issue #851): a slide names a picture by its address on the
// host (`/api/media/<id>`), but its frame is sandboxed (no same origin) and so carries no screen
// credential: the picture would never load. The screen's page fetches each picture once, as the
// screen (`screen.picture`), keeps its own copy (a `data:` address, which the slide's policy
// allows), and draws each slide with the copy in place of the host's address, after the slide's
// own check (`withScreenPictures`, slide-html.ts). Shared logic, no markup; the page owns the
// fetching and the copies.
import { PICTURE_ADDRESS } from "../slide-html.ts";

/** Every picture id a view's data names, in any string at any depth, once each. */
export function pictureIds(data: unknown): string[] {
  const found = new Set<string>();
  const walk = (value: unknown, depth: number) => {
    if (depth > 20) return;
    if (typeof value === "string") {
      for (const m of value.matchAll(PICTURE_ADDRESS)) if (m[1]) found.add(m[1]);
    } else if (Array.isArray(value)) {
      for (const item of value) walk(item, depth + 1);
    } else if (value && typeof value === "object") {
      for (const item of Object.values(value)) walk(item, depth + 1);
    }
  };
  walk(data, 0);
  return [...found];
}

/** The page's copy of a picture `screen.picture` answered: a `data:` address. */
export function pictureAddress(answer: { type: string; data: string }): string {
  return `data:${answer.type};base64,${answer.data}`;
}
