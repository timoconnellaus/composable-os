// A shout-out on Home when somebody reaches a milestone (stage 189, ADR 2493), such as "100 visits.
// Well done, Aroha N!". The host picks who: only somebody who said yes to shout-outs in What others
// see and is grown, by first name and last initial. Each is given to this pack once.
import { defineAutomation } from "@composable-os/sdk";
import { postAsBusiness } from "./gym-posts.ts";

interface Next {
  next: { id: string; name: string; unit: "visits" | "years"; reached: number } | null;
}

/** The most posted in one hour; the rest go the next. */
const MOST = 10;

/** What the post says: "50 visits. Well done, Aroha N!" */
export function shoutOutWords({ name, unit, reached }: NonNullable<Next["next"]>): string {
  if (unit === "visits")
    return `${reached} ${reached === 1 ? "visit" : "visits"}. Well done, ${name}!`;
  return `${reached} ${reached === 1 ? "year" : "years"} with us. Thank you, ${name}!`;
}

export const shoutOut = defineAutomation({
  label: "Post a shout-out for a milestone",
  description:
    "Each hour in the day, where Rewards has milestones with a shout-out, posts one on Home for " +
    "each person who reached one, said yes to shout-outs and is 18 or over.",
  trigger: { type: "schedule", cron: "5 6-22 * * *" },
  steps: [
    {
      name: "post",
      label: "Post them",
      writes: [{ object: "community.post", action: "create", count: MOST }],
      calls: ["reward.shoutOut", "settings.get"],
    },
  ],
  async run(_event, step, ctx) {
    return step.do("post", async () => {
      let posted = 0;
      while (posted < MOST) {
        const { next } = await ctx.ops.call<Next>("reward.shoutOut", {});
        if (!next) break;
        await postAsBusiness(ctx, { words: shoutOutWords(next) });
        posted++;
      }
      return { posted };
    });
  },
});
