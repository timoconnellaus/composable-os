// The person's texts at the foot of their card: the shared conversation (blocks/web-conversation),
// the one place a text is written. Somebody who may not read them gets no conversation at all.
import type { TextsHooks } from "@composable-os/client";
import { refusalOf } from "@composable-os/pack-pipelines/client";
import { useEffect, useRef } from "react";
import { PersonTexts } from "../web-conversation/person-texts.tsx";

export function CardTexts({
  texts,
  personId,
  onNew,
}: {
  texts: TextsHooks;
  personId: string;
  /** A text was sent or came in while the card was open: the card reads again. */
  onNew: () => void;
}) {
  const thread = texts.useThread(personId);
  const last = thread.data ? (thread.data.items.at(-1)?.id ?? "") : null;
  const seen = useRef<string | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new text is what reads it again.
  useEffect(() => {
    if (last !== null && seen.current !== null && seen.current !== last) onNew();
    if (last !== null) seen.current = last;
  }, [last]);
  const code = refusalOf(thread.error)?.code;
  if (code === "forbidden" || code === "not_found") return null;
  return (
    <div
      className="-mx-4 flex min-h-64 flex-1 flex-col border-t"
      data-cos="part:pipelines.card.texts"
    >
      <PersonTexts className="min-h-0 flex-1" texts={texts} personId={personId} head={false} />
    </div>
  );
}
