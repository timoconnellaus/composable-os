// What a member sees of friends, a milestone and perks with the settings as they are, on their phone
// (stage 189).
import { friendStays } from "@composable-os/client";
import { milestoneName, type RewardSettings } from "./words";

export function RewardsPreview({ settings, title }: { settings: RewardSettings; title: string }) {
  const { friends, milestones, perks } = settings;
  const posted = settings.milestonesOn
    ? [...milestones].filter((m) => m.shoutOut).sort((a, b) => b.at - a.at)[0]
    : undefined;
  const nothing = !friends.on && !settings.visit.pass && !posted && !perks.length;
  return (
    <aside
      aria-label={title}
      className="dark w-full shrink-0 rounded-[1.625rem] border bg-background px-4 py-4.5 text-foreground lg:max-w-80"
    >
      <p className="mb-3 text-[13px] text-muted-foreground">{title}</p>
      {nothing ? (
        <p className="text-sm text-muted-foreground">
          Nothing, until you turn something on or add a perk.
        </p>
      ) : (
        <div className="grid gap-3 text-sm">
          {posted ? (
            <div className="grid gap-0.5 rounded-lg bg-muted px-3 py-2.5">
              <span className="font-medium">{milestoneName(posted)}</span>
              <span className="text-muted-foreground">Well done, Aroha N!</span>
            </div>
          ) : null}
          {friends.on ? (
            <div className="grid gap-0.5 rounded-lg bg-muted px-3 py-2.5">
              <span className="text-muted-foreground">Bring a friend</span>
              <span className="font-medium">{settings.words}</span>
              <span className="text-muted-foreground">{friendStays(friends)}</span>
            </div>
          ) : null}
          {settings.visit.pass ? (
            <div className="grid gap-0.5 rounded-lg bg-muted px-3 py-2.5">
              <span className="font-medium">A free visit to give a friend</span>
              <span className="text-muted-foreground">
                {settings.visit.every === "month" ? "One each month" : "One to give"}
              </span>
            </div>
          ) : null}
          {perks.slice(0, 3).map((perk) => (
            <div key={perk.id} className="grid gap-0.5 rounded-lg bg-muted px-3 py-2.5">
              <span className="font-medium break-words">{perk.words}</span>
              <span className="break-words text-muted-foreground">{perk.name}</span>
            </div>
          ))}
        </div>
      )}
    </aside>
  );
}
