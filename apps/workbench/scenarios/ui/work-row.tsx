import { Button } from "@composable-os/ui/components/button";
import { Thumbs } from "@composable-os/ui/components/thumbs";
import { Tick } from "@composable-os/ui/components/tick";
import {
  WorkFlag,
  WorkGroup,
  WorkList,
  WorkRow,
  WorkSummary,
} from "@composable-os/ui/components/work-row";
import { PackageIcon } from "lucide-react";
import { useState } from "react";
import { definePart } from "../../src/define.ts";

// WorkRow and stage 86's QueueRow (ui/queue) draw much the same row: they may become one part.
const open = () => {};

const picture = (fill: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="${fill}"/><circle cx="20" cy="17" r="8" fill="#fff" opacity=".7"/></svg>`,
  )}`;

function Roll() {
  const [here, setHere] = useState<string[]>(["jess"]);
  const people = [
    { key: "jess", name: "Jess Tan", detail: "Unlimited membership" },
    { key: "sam", name: "Sam Okafor", detail: <WorkFlag>Health note</WorkFlag> },
    { key: "priya", name: "Priya Raman", detail: "10-class pack · 3 left" },
  ];
  return (
    <WorkList>
      {people.map((p) => {
        const ticked = here.includes(p.key);
        return (
          <WorkRow
            key={p.key}
            title={p.name}
            detail={p.detail}
            control={
              <Tick
                checked={ticked}
                label={`Check in ${p.name}`}
                onCheckedChange={(on) =>
                  setHere((h) => (on ? [...h, p.key] : h.filter((k) => k !== p.key)))
                }
              />
            }
            onOpen={open}
          />
        );
      })}
    </WorkList>
  );
}

export default definePart({
  name: "WorkRow",
  source: "packages/ui/src/components/work-row.tsx",
  category: "Day's work",
  scenarios: {
    "A coach's day": {
      render: () => (
        <div className="max-w-2xl">
          <WorkGroup title="Now" count={1}>
            <WorkList>
              <WorkRow
                leading={<span className="w-16 text-sm tabular-nums">9:30 am</span>}
                title="HIIT"
                detail="Sam · Studio 1"
                meta="12 / 16"
                action={<Button size="sm">Roll</Button>}
                onOpen={open}
              />
            </WorkList>
          </WorkGroup>
          <WorkGroup title="Next" count={2}>
            <WorkList>
              <WorkRow
                leading={<span className="w-16 text-sm tabular-nums">12:15 pm</span>}
                title="Mobility"
                detail="Priya · Studio 2"
                meta="6 / 12"
                onOpen={open}
              />
              <WorkRow
                leading={<span className="w-16 text-sm tabular-nums">5:30 pm</span>}
                title="Strength"
                detail={
                  <>
                    Sam · Studio 1 · <WorkFlag>Full</WorkFlag>
                  </>
                }
                meta="16 / 16"
                onOpen={open}
              />
            </WorkList>
          </WorkGroup>
          <WorkGroup title="Earlier" count={1} quiet>
            <WorkList>
              <WorkRow
                leading={<span className="w-16 text-sm tabular-nums">6:00 am</span>}
                title="Strength"
                detail="Sam · Studio 1"
                meta="14 / 16"
                quiet
                onOpen={open}
              />
            </WorkList>
          </WorkGroup>
        </div>
      ),
      note: "Groups by time; what is over is quieter.",
    },
    "Orders to send": () => (
      <div className="max-w-2xl">
        <WorkSummary
          title="6 to send"
          detail="The oldest has waited 3 days"
          action={
            <Button variant="outline" size="sm">
              All orders
            </Button>
          }
        />
        <WorkList>
          <WorkRow
            leading={
              <Thumbs
                images={[
                  { src: picture("#3f6ea3"), key: "tee" },
                  { src: picture("#a35b3f"), key: "shaker" },
                  { src: picture("#4f8a52"), key: "band" },
                ]}
                fallback={<PackageIcon />}
              />
            }
            title="#1042 · Jess Tan"
            detail="Club tee (M), Shaker, Resistance band, Chalk bag, Lifting straps"
            wrap
            meta="3 days"
            action={<Button size="sm">Mark sent</Button>}
            onOpen={open}
          />
          <WorkRow
            leading={<Thumbs images={[]} fallback={<PackageIcon />} />}
            title="#1043 · Sam Okafor"
            detail="Gift card"
            meta="1 day"
            action={<Button size="sm">Mark sent</Button>}
            onOpen={open}
          />
          <WorkRow
            leading={<Thumbs images={[{ src: picture("#8a7a4f"), key: "cap" }]} />}
            title="#1041 · Priya Raman"
            detail="Cap"
            struck
            action={
              <Button size="sm" variant="ghost">
                Undo
              </Button>
            }
            onOpen={open}
          />
        </WorkList>
      </div>
    ),
    "A roll, ticked in place": {
      render: () => <Roll />,
      note: "Tick and untick: the row stays where it is.",
    },
    "Long words": () => (
      <WorkList>
        <WorkRow
          title="Bartholomew Alexander-Fitzgerald Montgomery-Smythe"
          detail="Olympic lifting fundamentals for returning members · Studio 1 and the outdoor yard"
          meta="16 / 16"
          action={<Button size="sm">Book someone in</Button>}
          onOpen={open}
        />
        <WorkRow
          title="Bartholomew Alexander-Fitzgerald Montgomery-Smythe"
          detail="Olympic lifting fundamentals for returning members · Studio 1 and the outdoor yard"
          wrap
          meta="16 / 16"
          onOpen={open}
        />
      </WorkList>
    ),
    "Read, not pressed": () => (
      <WorkList>
        <WorkRow title="Strength" detail="Sam · Studio 1" meta="14 / 16" />
        <WorkRow title="Mobility" detail="Priya · Studio 2" />
      </WorkList>
    ),
    "Summary alone": () => (
      <div className="grid gap-2">
        <WorkSummary title="Nothing to send" />
        <WorkSummary title="1 to send" detail="It has waited 2 hours" />
      </div>
    ),
  },
});
