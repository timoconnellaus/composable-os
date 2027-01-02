// "Bring a friend" (stage 181), for the web: the free guest visits left and when they start again, who
// is coming and what they have still to do, and bringing somebody to a class or a room they have
// booked, or for a visit. With `friends` it also holds what a member gets when a friend joins, and a
// visit to give away (friends-part.tsx). Shown in My account when the host lists the section (`me.portal`), which it
// does for somebody whose plan lets them. Laid out as the drawing of the phone's
// (.kim/mockups/gym/guests/member-app.html, screens "friends" and "guest"). Who may come and what it
// costs are the host's answers.
import {
  type ComingGuest,
  type FriendsHooks,
  type GuestBrought,
  type GuestsHooks,
  type GuestTarget,
  guestBroughtLine,
  guestCostLine,
  guestDays,
  guestErrorWords,
  guestFreeAgain,
  guestRules,
  guestStands,
  guestWhen,
  useBringing,
} from "@composable-os/client";
import { type ReactNode, useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { RadioGroup, RadioGroupItem } from "../ui-radio-group/radio-group.tsx";
import { CopyLink } from "./copy-link.tsx";
import { FriendsWhoJoin, GivenToYou, GiveVisit } from "./friends-part.tsx";

export function YourGuests({
  guests,
  friends,
}: {
  guests: GuestsHooks;
  friends?: FriendsHooks | undefined;
}) {
  return friends ? <WithFriends guests={guests} friends={friends} /> : <Guests guests={guests} />;
}

function WithFriends({ guests, friends }: { guests: GuestsHooks; friends: FriendsHooks }) {
  const read = friends.useFriends();
  const given = friends.useRewards();
  const { data } = read;
  if (read.isPending) return <PageSkeleton inPage shape="list" label="your guests" />;
  return (
    <div className="grid gap-6">
      <Guests
        guests={guests}
        other={Boolean(data?.on || data?.visit)}
        visit={
          data?.visit ? (
            <GiveVisit visit={data.visit} friends={friends} timezone={data.timezone} />
          ) : null
        }
      />
      {data ? (
        <FriendsWhoJoin data={data} friends={friends} />
      ) : (
        <div className="grid gap-2">
          <FieldError>We could not load your invites.</FieldError>
          <div>
            <Button type="button" variant="outline" onClick={() => read.refetch?.()}>
              Try again
            </Button>
          </div>
        </div>
      )}
      {data && given.data ? <GivenToYou mine={given.data} timezone={data.timezone} /> : null}
    </div>
  );
}

function Guests({
  guests,
  other = false,
  visit = null,
}: {
  guests: GuestsHooks;
  /** There is something here besides guests: say nothing of a plan that has none. */
  other?: boolean;
  /** A visit to give away, with what else is for a visit. */
  visit?: ReactNode;
}) {
  const mine = guests.useGuests();
  const [bringing, setBringing] = useState(false);
  if (mine.isPending) return <PageSkeleton inPage shape="list" label="your guests" />;
  if (mine.error || !mine.data) {
    return (
      <div className="grid gap-2">
        <FieldError>We could not load your guests.</FieldError>
        <div>
          <Button type="button" variant="outline" onClick={() => mine.refetch?.()}>
            Try again
          </Button>
        </div>
      </div>
    );
  }
  const { free, coming, on } = mine.data;
  if (other && !on && !visit && !free.length && !coming.length) return null;
  return (
    <div className="grid gap-4">
      {other ? <h3 className="font-medium">For a visit</h3> : null}
      {free.length ? (
        <ul className="divide-y rounded-md border" aria-label="Free guest visits">
          {free.map((one) => (
            <li key={one.plan} className="flex items-baseline justify-between gap-4 p-3">
              <div className="grid min-w-0 gap-0.5">
                <span>
                  {free.length > 1 ? `Free guest visits, ${one.plan}` : "Free guest visits"}
                </span>
                <span className="text-sm text-muted-foreground">{guestFreeAgain(one.again)}</span>
              </div>
              <span className="shrink-0 tabular-nums">{one.left} left</span>
            </li>
          ))}
        </ul>
      ) : null}
      {bringing ? (
        <BringSomeone guests={guests} onClose={() => setBringing(false)} />
      ) : on ? (
        <div>
          <Button type="button" className="max-md:h-11" onClick={() => setBringing(true)}>
            Bring someone
          </Button>
        </div>
      ) : other ? null : (
        <p className="text-sm text-muted-foreground">Your plan doesn't let you bring a guest.</p>
      )}
      {visit}
      {coming.length ? (
        <section className="grid gap-2" aria-labelledby="guests-coming">
          <h3 id="guests-coming" className="font-medium">
            Coming with you
          </h3>
          <ul className="divide-y rounded-md border">
            {coming.map((guest) => (
              <OneGuest key={guest.id} guest={guest} guests={guests} onChanged={mine.refetch} />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

const sameTarget = (a: GuestTarget | null, b: string) => (a ? keyOf(a) === b : false);
const keyOf = (to: GuestTarget): string => ("day" in to ? to.day : to.id);

function BringSomeone({ guests, onClose }: { guests: GuestsHooks; onClose: () => void }) {
  const run = useBringing({ useState }, guests, null);
  const id = useId();
  const { data } = run.mine;
  if (run.done) return <Brought done={run.done} onClose={onClose} />;
  if (!data) return null;
  const choices: { key: string; to: GuestTarget; title: string; line: string | null }[] = [
    ...data.to.map((one) => ({
      key: one.to.id,
      to: one.to,
      title: one.title,
      line: guestWhen(one),
    })),
    ...(data.visits ? guestDays() : []).map(({ day, label }, i) => ({
      key: day,
      to: { day },
      title: `A visit, ${i < 2 ? label.toLowerCase() : label}`,
      line: null,
    })),
  ];
  const text = (
    name: "firstName" | "lastName" | "mobile" | "email",
    label: string,
    more: { missing?: string; type?: string; autoComplete?: string } = {},
  ) => {
    const input = (
      <>
        <FieldLabel htmlFor={`${id}-${name}`}>{label}</FieldLabel>
        <Input
          id={`${id}-${name}`}
          type={more.type ?? "text"}
          autoComplete="off"
          maxLength={name === "email" ? 200 : 60}
          value={run.typed[name]}
          onChange={(event) => run.type({ [name]: event.target.value })}
        />
      </>
    );
    return more.missing ? (
      <Field need="required" missing={more.missing} className="gap-1">
        {input}
      </Field>
    ) : (
      <Field need="optional" className="gap-1">
        {input}
      </Field>
    );
  };
  const rules = guestRules(data);
  return (
    <Form
      className="grid max-w-md gap-4 rounded-md border p-4"
      aria-label="Bring someone"
      onSubmit={(event) => {
        event.preventDefault();
        void run.book();
      }}
    >
      <h3 className="font-medium">Who are you bringing?</h3>
      {data.before.length ? (
        <Choices
          label="Who are you bringing?"
          value={run.before ?? "new"}
          onPick={(value) => run.pickBefore(value === "new" ? null : value)}
          items={[
            ...data.before.map((one) => ({ key: one.visitId, title: one.name, line: null })),
            { key: "new", title: "Someone new", line: null },
          ]}
        />
      ) : null}
      {run.before ? null : (
        <>
          {text("firstName", "First name", { missing: "Add their first name" })}
          {text("lastName", "Last name")}
          {text("mobile", "Mobile", { missing: "Add their mobile", type: "tel" })}
          {text("email", "Email, so we can send them the link", { type: "email" })}
        </>
      )}
      {choices.length ? (
        <div className="grid gap-2">
          <h3 className="font-medium">What for?</h3>
          <Choices
            label="What for?"
            value={choices.find((one) => sameTarget(run.to, one.key))?.key ?? ""}
            onPick={(value) => {
              const found = choices.find((one) => one.key === value);
              if (found) run.pick(found.to);
            }}
            items={choices}
          />
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Book a class first, then bring them to it.</p>
      )}
      {run.check ? <p className="text-sm">{guestCostLine(run.check.cost)}</p> : null}
      {rules ? <p className="text-sm text-muted-foreground">{rules}</p> : null}
      {run.problem ? <FieldError>{run.problem}</FieldError> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="max-md:h-11" disabled={run.busy || run.refused}>
          Book them and send the link
        </Button>
        <Button type="button" variant="outline" className="max-md:h-11" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </Form>
  );
}

function Choices({
  label,
  value,
  onPick,
  items,
}: {
  label: string;
  value: string;
  onPick: (value: string) => void;
  items: readonly { key: string; title: string; line: string | null }[];
}) {
  const id = useId();
  return (
    <RadioGroup
      aria-label={label}
      value={value}
      onValueChange={onPick}
      className="gap-0 divide-y rounded-md border"
    >
      {items.map((item) => (
        <FieldLabel
          key={item.key}
          htmlFor={`${id}-${item.key}`}
          className="flex min-h-11 w-full cursor-pointer items-center gap-3 px-3 py-2 font-normal"
        >
          <RadioGroupItem id={`${id}-${item.key}`} value={item.key} />
          <span className="grid">
            <span>{item.title}</span>
            {item.line ? <span className="text-sm text-muted-foreground">{item.line}</span> : null}
          </span>
        </FieldLabel>
      ))}
    </RadioGroup>
  );
}

function Brought({ done, onClose }: { done: GuestBrought; onClose: () => void }) {
  return (
    <div className="grid max-w-md gap-3 rounded-md border p-4">
      <h3 className="font-medium">{done.name} is coming</h3>
      <p role="status" className="text-sm">
        {guestBroughtLine(done)}
      </p>
      {done.link.url ? <CopyLink url={done.link.url} /> : null}
      <div>
        <Button
          type="button"
          variant={done.link.url ? "outline" : "default"}
          className="max-md:h-11"
          onClick={onClose}
        >
          Done
        </Button>
      </div>
    </div>
  );
}

function OneGuest({
  guest,
  guests,
  onChanged,
}: {
  guest: ComingGuest;
  guests: GuestsHooks;
  onChanged: (() => unknown) | undefined;
}) {
  const cancel = guests.useCancelGuest();
  const link = guests.useGuestLink();
  const [asking, setAsking] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const busy = cancel.isPending || link.isPending;

  async function act(run: () => Promise<void>) {
    setProblem(null);
    try {
      await run();
    } catch (error) {
      setProblem(guestErrorWords(error));
    }
  }
  const press = (
    label: string,
    onClick: () => void,
    look: "outline" | "destructive",
  ): ReactNode => (
    <Button
      type="button"
      size="sm"
      variant={look}
      className="max-md:h-11"
      disabled={busy}
      onClick={onClick}
    >
      {label}
    </Button>
  );
  return (
    <li className="grid gap-2 p-3" data-guest={guest.id}>
      <div className="grid gap-0.5">
        <span className="font-medium break-words">{guest.name}</span>
        <span className="text-sm text-muted-foreground">
          {guest.title ?? "A visit"}, {guestWhen(guest)}
        </span>
        <span className="text-sm">{said ?? guestStands(guest)}</span>
      </div>
      {url ? <CopyLink url={url} /> : null}
      {problem ? <FieldError>{problem}</FieldError> : null}
      {asking ? (
        <p className="text-sm">
          {guest.title
            ? `Cancel ${guest.name}'s place? You keep yours.`
            : `Cancel ${guest.name}'s visit?`}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {asking ? (
          <>
            {press(
              `Cancel for ${guest.name}`,
              () =>
                void act(async () => {
                  await cancel.mutateAsync({ id: guest.id });
                  onChanged?.();
                }),
              "destructive",
            )}
            {press("Keep it", () => setAsking(false), "outline")}
          </>
        ) : (
          <>
            {guest.ready || url
              ? null
              : press(
                  guest.emailed ? "Email the link again" : "Get a new link to send",
                  () =>
                    void act(async () => {
                      const made = await link.mutateAsync({ id: guest.id });
                      setUrl(made.url);
                      setSaid(
                        made.url
                          ? "Here is a new link. The one before it no longer works."
                          : made.sent === "email"
                            ? `We've emailed ${guest.name} again.`
                            : `${guest.name} gives their details at the desk.`,
                      );
                    }),
                  "outline",
                )}
            {press("They aren't coming", () => setAsking(true), "outline")}
          </>
        )}
      </div>
    </li>
  );
}
