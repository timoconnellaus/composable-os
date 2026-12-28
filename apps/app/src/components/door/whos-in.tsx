// Who's in now (stage 169, ADR 2290): one of core's own staff screens, where someone on the desk
// checks a person in, with or without something booked, sees who came in the last three hours, and
// who was stopped at the door. The host decides who may come in and says why not; staff may let
// someone past with a reason, which is kept. Members are never told how busy it is. The drawings
// have no screen for it: it is made of the same parts as .kim/mockups/gym/getting-in/index.html,
// screen door-5.
import type { CoreInput, CoreOutput } from "@composable-os/core";
import { formatClock } from "@composable-os/sdk/display";
import { Alert, AlertDescription } from "@composable-os/ui/components/alert";
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@composable-os/ui/components/card";
import { FieldError } from "@composable-os/ui/components/field";
import { LetPast } from "@composable-os/ui/components/let-past";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { GuestsToday } from "#/components/guests/guests-today";
import { LocationPick, usePickedLocations } from "#/components/locations/location-pick";
import { useBusinessZone } from "#/components/people/hold-access";
import { RecordSearch } from "#/components/record-picker";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";
import { DoorsCard, useOpenDoors } from "./linked-doors.tsx";

type Visit = CoreOutput<"visit.list">["items"][number];
type Rule = NonNullable<CoreInput<"visit.checkIn">["anyway"]>["rules"][number];

export const HOW_WORDS: Record<Visit["how"], string> = {
  staff: "Checked in by staff",
  tablet: "Checked in on the tablet",
  code: "Looked at the door code",
  door: "Opened the door",
  class: "Ticked on the class list",
};

export function WhosInScreen() {
  // One location at a time: whoever is at the desk picks theirs once.
  const [location, setLocation] = useState<string | null>(null);
  const zone = usePickedLocations().find((l) => l.id === location)?.timezone;
  const at = location ? { location } : {};
  return (
    <div className="flex flex-col gap-4">
      <LocationPick value={location} onChange={setLocation} />
      <CheckSomeoneIn key={location} at={at} zone={zone} />
      <DoorsCard at={at} />
      <InNow at={at} zone={zone} />
      <Stopped at={at} zone={zone} />
    </div>
  );
}

/** The location the screen is about; empty for the main one. */
type At = { location?: string };

/** Someone the host stopped, and every reason staff were shown for them. */
interface Refused {
  personId: string;
  name: string;
  rules: Rule[];
  label: string;
}

/** Find someone, press their name, and they are in; or what stops them. */
function CheckSomeoneIn({ at, zone: own }: { at: At; zone: string | undefined }) {
  const usual = useBusinessZone();
  const stays = useOp("guest.settings", {}).data?.memberThere ?? false;
  const checkIn = useOpMutation("visit.checkIn", {
    invalidates: ["visit.", "door.", "record.", "guest."],
  });
  const [refused, setRefused] = useState<Refused | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // What to do now they are in, kept on the screen until the next person.
  const [look, setLook] = useState<string[]>([]);
  // Drawn again, empty, for the next person.
  const [turn, setTurn] = useState(0);

  async function tryIn(personId: string, name: string, past?: { rules: Rule[]; reason: string }) {
    setProblem(null);
    setLook([]);
    try {
      const answer = await checkIn.mutateAsync({
        personId,
        ...at,
        ...(past ? { anyway: past } : {}),
      });
      if (answer.result === "refused" && answer.reason) {
        setRefused({
          personId,
          name,
          rules: [...(past?.rules ?? []), answer.reason.code],
          label: answer.reason.label,
        });
        return;
      }
      toast.success(
        answer.result === "already"
          ? `${name} is already in`
          : answer.ticked
            ? `${name} is in, and ticked for ${answer.ticked.title}`
            : `${name} is in`,
      );
      setLook(lookFor(name, answer, stays));
      setRefused(null);
      setTurn((n) => n + 1);
    } catch (error) {
      setProblem(errorMessage(error));
    }
  }

  const card = (
    <Card>
      <CardHeader>
        <CardTitle>Check someone in</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {refused ? (
          <>
            <LetPast
              // What stops them next asks for its own look.
              key={refused.rules.length}
              message={`${refused.name}: ${refused.label.toLowerCase()}`}
              action="Let them in"
              reasonNeeded
              problem={problem}
              busy={checkIn.isPending}
              onLetPast={(reason) =>
                void tryIn(refused.personId, refused.name, { rules: refused.rules, reason })
              }
            />
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" className="max-md:h-11" asChild>
                <Link to="/people/$id" params={{ id: refused.personId }}>
                  Open their page
                </Link>
              </Button>
              <Button
                variant="ghost"
                className="max-md:h-11"
                onClick={() => {
                  setRefused(null);
                  setProblem(null);
                }}
              >
                Someone else
              </Button>
            </div>
          </>
        ) : (
          <>
            <RecordSearch
              key={turn}
              object="person"
              label="Find someone to check in"
              onSelect={(person) => void tryIn(person.id, person.title)}
            />
            {checkIn.isPending ? <p className="text-sm">Checking them in…</p> : null}
            {problem ? <FieldError>{problem}</FieldError> : null}
            {look.length ? (
              <Alert role="status">
                <AlertDescription>
                  {look.map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                </AlertDescription>
              </Alert>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
  return (
    <>
      {card}
      <GuestsToday
        at={at}
        zone={own ?? usual}
        busy={checkIn.isPending}
        onCheckIn={(personId, name) => void tryIn(personId, name)}
      />
    </>
  );
}

type CheckedIn = CoreOutput<"visit.checkIn">;

/** What whoever is at the desk does next: look at an ID, and who comes and goes with whom. */
export function lookFor(
  name: string,
  { checkId, guestOf, guests }: Pick<CheckedIn, "checkId" | "guestOf" | "guests">,
  /** A guest is in only while whoever brought them is. */
  together: boolean,
): string[] {
  return [
    ...(checkId ? [`There's no photo of ${name}. Check their ID.`] : []),
    ...(guestOf
      ? [`${name} is ${guestOf}'s guest${together ? `, and leaves when ${guestOf} does` : ""}.`]
      : []),
    ...(guests.length
      ? [
          `${name} is bringing ${listWords(guests)}.${together ? ` They can come in now, and leave when ${name} does.` : ""}`,
        ]
      : []),
  ];
}

const listWords = (names: readonly string[]) =>
  names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

function InNow({ at, zone: own }: { at: At; zone: string | undefined }) {
  const usual = useBusinessZone();
  const zone = own ?? usual;
  const visits = useOp("visit.list", at, { refetchInterval: 30_000 });
  const undo = useOpMutation("visit.undo", { invalidates: ["visit."] });
  return (
    <Card>
      <CardHeader>
        <CardTitle>Who's in now{visits.data?.total ? ` (${visits.data.total})` : ""}</CardTitle>
        <CardDescription>Everyone who came in the last 3 hours.</CardDescription>
      </CardHeader>
      <CardContent>
        {visits.isError ? (
          <FieldError>{errorMessage(visits.error)}</FieldError>
        ) : !visits.data ? (
          <Skeleton className="h-24 w-full" />
        ) : visits.data.items.length ? (
          <ul className="divide-y" aria-label="Who's in now">
            {visits.data.items.map((visit) => (
              <li key={visit.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                <div className="min-w-0 flex-1 basis-48">
                  <Link
                    to="/people/$id"
                    params={{ id: visit.personId }}
                    className="text-sm font-medium wrap-break-word hover:underline"
                  >
                    {visit.name}
                  </Link>
                  <p className="text-sm text-muted-foreground">
                    {[visit.title ?? HOW_WORDS[visit.how], guestWords(visit.guestOf)]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                  <LetIn visit={visit} />
                </div>
                <span className="text-sm text-muted-foreground">{formatClock(visit.at, zone)}</span>
                {visit.how === "class" ? null : (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="max-md:min-h-11"
                    disabled={undo.isPending}
                    aria-label={`Undo ${visit.name}'s check-in`}
                    onClick={() =>
                      undo.mutate(
                        { id: visit.id },
                        {
                          onSuccess: () => toast.success(`${visit.name}'s check-in was undone`),
                          onError: (error) => toast.error(errorMessage(error)),
                        },
                      )
                    }
                  >
                    Undo
                  </Button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Nobody has come in yet.</p>
        )}
      </CardContent>
    </Card>
  );
}

/** "guest of Priya", for somebody's guest. */
export const guestWords = (guestOf: string | null) => (guestOf ? `guest of ${guestOf}` : null);

/** Who let them past what, and why; nothing for anyone who came in as usual. */
export function LetIn({ visit }: { visit: Visit }) {
  if (!visit.passed) return null;
  return (
    <p className="text-sm text-warning-foreground">
      {visit.by ? `Let in by ${visit.by}` : "Let in by staff"}: {visit.passed.toLowerCase()}
      {visit.reason ? `. "${visit.reason}"` : ""}
    </p>
  );
}

const DAY_MS = 86_400_000;

function Stopped({ at, zone: own }: { at: At; zone: string | undefined }) {
  const usual = useBusinessZone();
  const zone = own ?? usual;
  const log = useOp("door.log", { ...at, what: "stopped", limit: 20 }, { refetchInterval: 30_000 });
  const doors = useOpenDoors(at).length > 0;
  const today = (log.data?.items ?? []).filter((e) => Date.now() - Date.parse(e.at) < DAY_MS);
  if (!today.length) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Couldn't get in</CardTitle>
        <CardDescription>
          In the last day, on their phone{doors ? ", at a door" : ""} or at the tablet.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="divide-y" aria-label="Couldn't get in">
          {today.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
              <div className="min-w-0 flex-1 basis-48">
                <Link
                  to="/people/$id"
                  params={{ id: e.personId }}
                  className="text-sm font-medium wrap-break-word hover:underline"
                >
                  {e.name}
                </Link>
                <p className="text-sm text-muted-foreground">
                  {formatClock(e.at, zone)},{" "}
                  {e.tablet
                    ? "at the tablet"
                    : doors
                      ? "at a door or on their phone"
                      : "on their phone"}
                </p>
              </div>
              {e.reason ? <Badge variant="warning">{e.reason}</Badge> : null}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
