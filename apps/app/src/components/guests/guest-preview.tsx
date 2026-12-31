// What a member sees of bringing a guest with the rules as they are, on their phone (stage 181).
import { guestRules } from "@composable-os/client";
import { type GuestRules, sameWords } from "./words.ts";

export function GuestPreview({ settings, title }: { settings: GuestRules; title: string }) {
  const first = settings.choices.plans
    .filter((p) => !p.pass)
    .map((p) => settings.plans.find((rule) => rule.plan === p.plan))
    .find((rule) => rule?.may && rule.free);
  const often = sameWords(settings.same);
  return (
    <aside
      aria-label={title}
      className="dark w-full shrink-0 rounded-[1.625rem] border bg-background px-4 py-4.5 text-foreground lg:max-w-80"
    >
      <p className="mb-3 text-[13px] text-muted-foreground">{title}</p>
      <p className="mb-3 text-xl font-bold">Bring a friend</p>
      {settings.on ? (
        <div className="grid gap-3 text-sm">
          {first ? (
            <p className="flex justify-between gap-3 rounded-lg bg-muted px-3 py-2.5 font-medium">
              <span>Free guest visits</span>
              <span className="tabular-nums">{first.free} left</span>
            </p>
          ) : null}
          <div className="grid gap-0.5 rounded-lg bg-muted px-3 py-2.5">
            <span className="font-medium">Nia Roberts</span>
            <span className="text-muted-foreground">Ready to come</span>
          </div>
          <p className="text-muted-foreground">
            {[guestRules(settings), often ? `The same person can come ${often}.` : ""]
              .filter(Boolean)
              .join(" ")}
          </p>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Nothing, until you turn it on.</p>
      )}
    </aside>
  );
}
