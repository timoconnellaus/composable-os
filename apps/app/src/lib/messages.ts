// The words a screen shows (stage 86 Part H): `useMessages("shop")` returns a typed `t(key,
// params)` over that area's message file (the app's, core's or a pack's `messages/en.ts`), with
// glossary terms in the product's words. The glossary comes with `places.mine`'s answer (a small,
// cached object); until it has come, or on a host that does not send one, the platform's neutral
// words are used.
import { type Translate, translator } from "@composable-os/client";
import { useMemo } from "react";
import { glossaryOf, MESSAGES, type MessageArea, rememberGlossary } from "../../messages/index.ts";
import { useMyPlaces } from "./places.ts";

export {
  currentGlossary,
  errorWords,
  glossaryOf,
  MESSAGES,
  type MessageArea,
} from "../../messages/index.ts";

/** `t` for one area's words, in the product's glossary. */
export function useMessages<A extends MessageArea>(area: A): Translate<(typeof MESSAGES)[A]> {
  const mine = useMyPlaces();
  const glossary = useMemo(() => {
    const read = glossaryOf(mine.data);
    rememberGlossary(read);
    return read;
  }, [mine.data]);
  return useMemo(
    () => translator<(typeof MESSAGES)[A]>(MESSAGES[area], { glossary }),
    [area, glossary],
  );
}
