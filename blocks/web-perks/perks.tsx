// "Perks" (stage 189), for the web: what businesses nearby give the members, each shown at the counter
// or with a code, which a press shows. Shown in My account when the host lists the section
// (`me.portal`). Laid out as the drawing of the phone's (.kim/mockups/gym/guests/member-app.html,
// screen "perks"). Who may have one is the host's answer.
import { friendErrorWords, type Perk, type PerksHooks } from "@composable-os/client";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";

export interface PerksParts {
  /** `createPerksHooks`. */
  hooks: PerksHooks;
  /** A picture of the host's media library, at a width. Without it a perk has no picture. */
  mediaUrl?: ((id: string, width: number) => string) | undefined;
}

export function YourPerks({ hooks, mediaUrl }: PerksParts) {
  const { data, isPending, refetch } = hooks.usePerks();
  if (isPending) return <PageSkeleton inPage shape="list" label="your perks" />;
  if (!data) {
    return (
      <div className="grid gap-2">
        <FieldError>We could not load your perks.</FieldError>
        <div>
          <Button type="button" variant="outline" onClick={() => refetch?.()}>
            Try again
          </Button>
        </div>
      </div>
    );
  }
  if (!data.items.length) {
    return (
      <p className="text-sm text-muted-foreground">There are no perks for you at the moment.</p>
    );
  }
  return (
    <ul className="divide-y rounded-md border">
      {data.items.map((perk) => (
        <OnePerk key={perk.id} perk={perk} hooks={hooks} mediaUrl={mediaUrl} />
      ))}
    </ul>
  );
}

function OnePerk({ perk, hooks, mediaUrl }: { perk: Perk } & PerksParts) {
  const ask = hooks.usePerkCode();
  const [code, setCode] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function show() {
    setProblem(null);
    try {
      setCode((await ask.mutateAsync({ id: perk.id })).code);
    } catch (error) {
      setProblem(friendErrorWords(error));
    }
  }
  return (
    <li className="grid gap-2 p-3">
      <div className="flex items-center gap-3">
        {perk.picture && mediaUrl ? (
          <img
            src={mediaUrl(perk.picture, 160)}
            alt=""
            className="size-10 shrink-0 rounded-full object-cover"
          />
        ) : null}
        <div className="grid min-w-0 flex-1 gap-0.5">
          <span className="font-medium break-words">{perk.words}</span>
          <span className="text-sm break-words text-muted-foreground">{perk.name}</span>
          {perk.code ? null : (
            <span className="text-sm text-muted-foreground">Show this at the counter</span>
          )}
        </div>
        {perk.code && !code ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="shrink-0 max-md:h-11"
            aria-label={`Show code for ${perk.name}`}
            disabled={ask.isPending}
            onClick={() => void show()}
          >
            Show code
          </Button>
        ) : null}
      </div>
      {code ? (
        <p role="status" className="font-mono text-lg font-medium select-all">
          {code}
        </p>
      ) : null}
      {problem ? <FieldError>{problem}</FieldError> : null}
    </li>
  );
}
