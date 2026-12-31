// Getting in, on a person's page (stage 169, ADRs 2290 and 2291): whether they could come in now
// and what stops them, and when they came or were stopped. Built from
// .kim/mockups/gym/getting-in/index.html, screen door-5. Its choices for one person are not here:
// what one person may do is the hold's (stage 146).
import { formatDayTime } from "@composable-os/sdk/display";
import { Badge } from "@composable-os/ui/components/badge";
import { FieldError } from "@composable-os/ui/components/field";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { PersonGuests } from "#/components/guests/person-guests";
import { usePickedLocations } from "#/components/locations/location-pick";
import { useBusinessZone } from "#/components/people/hold-access";
import { PersonRewards } from "#/components/rewards/person-rewards";
import { errorMessage, useOp } from "#/lib/query";
import { PersonKeys } from "./linked-doors.tsx";
import { guestWords, HOW_WORDS, LetIn } from "./whos-in.tsx";

const MONTH_HOURS = 24 * 30;
const LINES = 8;

export function PersonGettingIn({ personId, name }: { personId: string; name: string }) {
  const zone = useBusinessZone();
  // Judged at their own location; named once there is more than one.
  const several = usePickedLocations().length > 0;
  const may = useOp("door.may", { personId });
  const visits = useOp("visit.list", { personId, hours: MONTH_HOURS, limit: LINES });
  const stopped = useOp("door.log", { personId, what: "stopped", limit: LINES });
  const error = may.error ?? visits.error ?? stopped.error;
  if (error) return <FieldError>{errorMessage(error)}</FieldError>;
  if (!may.data || !visits.data || !stopped.data) return <Skeleton className="h-24" />;
  const at = (when: string) => formatDayTime(when, zone ? { zone } : {});
  const lines = [
    ...visits.data.items.map((visit) => ({ key: visit.id, at: visit.at, visit, reason: null })),
    ...stopped.data.items.map((e) => ({ key: e.id, at: e.at, visit: null, reason: e.reason })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, LINES);
  const now = several ? `now at ${may.data.location.name}` : "now";
  return (
    <div className="grid gap-3">
      <p className="text-sm">
        {may.data.comeIn ? (
          `${name} can come in ${now}.`
        ) : (
          <>
            {name} can't come in {now}.{" "}
            {may.data.reason ? <Badge variant="warning">{may.data.reason.label}</Badge> : null}
          </>
        )}
      </p>
      {lines.length ? (
        <ul className="divide-y rounded-md border" aria-label={`When ${name} came`}>
          {lines.map((line) => (
            <li key={line.key} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
              <div className="min-w-0 flex-1 basis-48">
                <p className="text-sm font-medium">{at(line.at)}</p>
                <p className="text-sm text-muted-foreground">
                  {line.visit
                    ? [HOW_WORDS[line.visit.how], line.visit.title, guestWords(line.visit.guestOf)]
                        .filter(Boolean)
                        .join(", ")
                    : line.reason}
                </p>
                {line.visit ? <LetIn visit={line.visit} /> : null}
              </div>
              {line.visit ? null : <Badge variant="warning">Stopped</Badge>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Not seen in the last 30 days.</p>
      )}
      <PersonGuests personId={personId} name={name} zone={zone} />
      <PersonRewards personId={personId} name={name} zone={zone} />
      <PersonKeys personId={personId} name={name} />
    </div>
  );
}
