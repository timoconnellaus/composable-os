// The rest of "Bring a friend" (stage 189), for the web: a visit to give a friend, what both get when
// a friend joins, the member's own link, and how far each friend who used it has got. Laid out as the
// drawing of the phone's (.kim/mockups/gym/guests/member-app.html, screen "friends"). A visit to give
// is not drawn: it sits under "For a visit", as the free guest visits do.
import {
  type FriendsHooks,
  friendBefore,
  friendErrorWords,
  friendStage,
  friendStays,
  type MyFriends,
  type MyRewards,
  rewardFor,
  rewardStands,
  type VisitToGive,
  visitLine,
} from "@composable-os/client";
import { useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { CopyLink } from "./copy-link.tsx";

/** A link: the one there is, or a button that makes it. */
function Link({
  url,
  label,
  make,
  button,
  lead = false,
}: {
  url: string | null;
  label: string;
  make: {
    mutateAsync: (input: Record<string, never>) => Promise<{ url: string }>;
    isPending: boolean;
  };
  button: string;
  lead?: boolean;
}) {
  const [made, setMade] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const link = made ?? url;
  if (link) return <CopyLink url={link} label={label} />;
  return (
    <div className="grid gap-2">
      <div>
        <Button
          type="button"
          variant={lead ? "default" : "outline"}
          className="max-md:h-11"
          disabled={make.isPending}
          onClick={() => {
            setProblem(null);
            make.mutateAsync({}).then(
              (one) => setMade(one.url),
              (error: unknown) => setProblem(friendErrorWords(error)),
            );
          }}
        >
          {button}
        </Button>
      </div>
      {problem ? <FieldError>{problem}</FieldError> : null}
    </div>
  );
}

export function GiveVisit({
  visit,
  friends,
  timezone,
}: {
  visit: VisitToGive;
  friends: FriendsHooks;
  timezone: string;
}) {
  const make = friends.useVisitLink();
  return (
    <div className="grid gap-3 rounded-md border p-3">
      <div className="grid gap-0.5">
        <span className="font-medium break-words">{visit.title}</span>
        <span className="text-sm text-muted-foreground">{visitLine(visit, timezone)}</span>
      </div>
      {visit.url || visit.left ? (
        <Link
          url={visit.url}
          label="Link for their visit"
          make={make}
          button="Give it to a friend"
        />
      ) : null}
    </div>
  );
}

export function FriendsWhoJoin({ data, friends }: { data: MyFriends; friends: FriendsHooks }) {
  const make = friends.useFriendLink();
  const id = useId();
  const { terms, invites } = data;
  return (
    <>
      {terms ? (
        <section className="grid gap-2" aria-labelledby={id}>
          <h3 id={id} className="font-medium">
            To join
          </h3>
          <div className="grid gap-3 rounded-md border p-3">
            <div className="grid gap-0.5">
              <span className="font-medium break-words">{terms.words}</span>
              <span className="text-sm text-muted-foreground">{friendStays(terms)}</span>
              <span className="text-sm text-muted-foreground">{friendBefore(terms)}</span>
              {data.most ? (
                <span className="text-sm text-muted-foreground">
                  {`${data.had} of ${data.most} had in the last 12 months.`}
                </span>
              ) : null}
            </div>
            <Link url={data.url} label="Your link" make={make} button="Get your link" lead />
          </div>
        </section>
      ) : null}
      {invites.length ? (
        <Lines
          heading="Your invites"
          lines={invites.map((one) => ({
            id: one.id,
            title: one.name,
            detail: friendStage(one, data.timezone),
          }))}
        />
      ) : null}
    </>
  );
}

/** What they were given for anything but a friend, who is among the invites. */
export function GivenToYou({ mine, timezone }: { mine: MyRewards; timezone: string }) {
  const given = mine.rewards.filter((one) => one.why !== "friend" && one.state !== "taken_back");
  if (!given.length) return null;
  return (
    <Lines
      heading="What you've been given"
      lines={given.map((one) => ({
        id: one.id,
        title: rewardFor(one),
        detail: rewardStands(one, timezone),
      }))}
    />
  );
}

function Lines({
  heading,
  lines,
}: {
  heading: string;
  lines: readonly { id: string; title: string; detail: string }[];
}) {
  const id = useId();
  return (
    <section className="grid gap-2" aria-labelledby={id}>
      <h3 id={id} className="font-medium">
        {heading}
      </h3>
      <ul className="divide-y rounded-md border">
        {lines.map((one) => (
          <li key={one.id} className="grid gap-0.5 p-3">
            <span className="font-medium break-words">{one.title}</span>
            <span className="text-sm text-muted-foreground">{one.detail}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
