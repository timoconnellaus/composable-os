import { Button } from "../../../blocks/ui-button/button.tsx";
import { SalePage } from "../../../blocks/ui-sale-page/sale-page.tsx";

export const width = 1100;

// An online program's page as a visitor reads it. No reviews: a page shows only what members
// wrote, so sample data has none and the heading is left out.
export default function Preview() {
  return (
    <SalePage
      title="First pull-up"
      kicker="Online program"
      summary="From hanging to your first strict pull-up in eight weeks."
      facts={["8 weeks", "3 sessions a week", "40 minutes a session", "A pull-up bar and a band"]}
      whoFor="Anyone who can hang from a bar for ten seconds and wants their first pull-up."
      byTheEnd={[
        "One strict pull-up, chin over the bar",
        "A 45 second dead hang",
        "Five slow negatives in a row",
      ]}
      sample={{
        title: "Week 1 · Pull",
        lines: ["Dead hang, 3 × 20 s", "Ring row, 3 × 8", "Negative pull-up, 4 × 3"],
      }}
      coach={{ name: "Mia Rossi", about: "Head coach, strength and gymnastics" }}
      inside={[
        {
          key: "week-1",
          title: "Week 1",
          lines: [
            { key: "w1-s1", title: "Pull", detail: "Dead hang, Ring row, Negative pull-up" },
            { key: "w1-s2", title: "Push and core", detail: "Push-up, Hollow hold, Plank" },
            { key: "w1-s3", title: "Hang and grip", detail: "Dead hang, Scapular pull-up" },
          ],
        },
        {
          key: "week-2",
          title: "Week 2",
          lines: [
            { key: "w2-s1", title: "Pull", detail: "Dead hang, Ring row, Negative pull-up" },
            { key: "w2-s2", title: "Push and core", detail: "Push-up, Hollow hold, Plank" },
          ],
        },
      ]}
      offer={
        <div className="grid gap-2">
          <span className="text-3xl font-bold phone:text-2xl">$89.00</span>
          <Button>Buy</Button>
        </div>
      }
      labels={{
        whoFor: "Who it's for",
        byTheEnd: "By the end",
        sample: "Try a session",
        coach: "Your coach",
        inside: "What's inside",
        reviews: "Reviews",
        stars: (n) => `${n} out of 5`,
      }}
    />
  );
}
