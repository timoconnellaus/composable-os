// The Bookings staff screens' words (stage 86 Part H, U32): the pack's English (`messages`, from
// its `client/`), the client app's own words over it (`../../messages/bookings.ts`), and the
// product's glossary, which the admin gives a screen (`glossary`), so "class" and "member" read
// as the business says them.
import { type Glossary, type Translate, translator } from "@composable-os/client";
import { messages } from "@composable-os/pack-bookings/client";
import { useEffect, useMemo, useState } from "react";
import overrides from "../../messages/bookings.ts";

export type Words = Translate<typeof messages>;
export type { Glossary };

/** `t` for the Bookings screens, in the product's glossary. */
export function useWords(glossary?: Glossary): Words {
  return useMemo(
    () => translator(messages, { overrides, ...(glossary ? { glossary } : {}) }),
    [glossary],
  );
}

/** The time now, read again every half minute: a class moves from Next to Now on its own. */
export function useNow(everyMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}
