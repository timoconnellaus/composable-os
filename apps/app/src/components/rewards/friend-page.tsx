// What a member's friend sees from the link they were sent (stage 189): who sent it, what it gives, and
// who they are. The answer is the same for everybody who sends their details: an email says what is
// true for that address, so the page never says who is a member already. What is typed is in this
// page's memory only. A record page, narrow (ADR 1316). It had no drawing: it is laid out as the
// guest's (.kim/mockups/gym/guests/member-app.html, screen "friend").
import { friendStays } from "@composable-os/client";
import { formatDay } from "@composable-os/sdk/display";
import { BirthDate } from "@composable-os/ui/components/birth-date";
import { Button } from "@composable-os/ui/components/button";
import { Card, CardContent } from "@composable-os/ui/components/card";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { type ReactNode, useId, useState } from "react";
import { type FriendPage, friendJoin, friendVisit } from "../../lib/guest-api.ts";
import { PublicFrame } from "../customer-document/customer-document.tsx";

const FAILED = "We could not save this. Try again in a moment.";

export function FriendPageView({ code, page }: { code: string; page: FriendPage }) {
  const { business, join, visit } = page;
  const member = page.member ?? "Your friend";
  if (visit) return <ForAVisit code={code} page={page} visit={visit} member={member} />;
  if (!join) {
    return (
      <PublicFrame business={business} title={`${member} invited you to ${business}`}>
        <p>This offer has ended. You can still join.</p>
      </PublicFrame>
    );
  }
  return <ToJoin code={code} business={business} member={member} join={join} />;
}

function ToJoin({
  code,
  business,
  member,
  join,
}: {
  code: string;
  business: string;
  member: string;
  join: NonNullable<FriendPage["join"]>;
}) {
  const [typed, setTyped] = useState({ firstName: "", email: "", mobile: "" });
  const [sent, setSent] = useState(false);
  const { problem, sending, send } = useSend();
  if (sent) {
    return (
      <PublicFrame business={business} title="Check your email">
        <p role="status">
          {`We've written to ${typed.email.trim()} with what to do next. Join with that same address, so it counts for you and ${member}.`}
        </p>
      </PublicFrame>
    );
  }
  const type = (change: Partial<typeof typed>) => setTyped((was) => ({ ...was, ...change }));
  return (
    <PublicFrame
      business={business}
      title={`${member} invited you to ${business}`}
      sub={`${join.words} It's for people new to ${business}.`}
    >
      <Details
        label="Who you are"
        submit="Send it to me"
        problem={problem}
        sending={sending}
        note={`You have ${join.joinWithin} days to join. ${friendStays(join, "you")}`}
        onSubmit={() =>
          void send(async () => {
            const done = await friendJoin({
              data: {
                code,
                firstName: typed.firstName.trim(),
                email: typed.email.trim(),
                ...(typed.mobile.trim() ? { mobile: typed.mobile.trim() } : {}),
              },
            });
            if (done.ok) setSent(true);
            return done;
          })
        }
      >
        <Text
          label="First name"
          missing="Add your first name"
          autoComplete="given-name"
          value={typed.firstName}
          onChange={(firstName) => type({ firstName })}
        />
        <Text
          label="Email"
          missing="Add your email"
          type="email"
          autoComplete="email"
          value={typed.email}
          onChange={(email) => type({ email })}
        />
        <Text
          label="Mobile"
          type="tel"
          autoComplete="tel"
          value={typed.mobile}
          onChange={(mobile) => type({ mobile })}
        />
      </Details>
    </PublicFrame>
  );
}

function ForAVisit({
  code,
  page,
  visit,
  member,
}: {
  code: string;
  page: FriendPage;
  visit: NonNullable<FriendPage["visit"]>;
  member: string;
}) {
  const { business } = page;
  const [typed, setTyped] = useState({ firstName: "", lastName: "", email: "", mobile: "" });
  const [birthDate, setBirthDate] = useState<string | null>(null);
  const [given, setGiven] = useState(false);
  const { problem, sending, send, say } = useSend();
  const title = `${member} gave you a visit to ${business}`;
  if (given) {
    return (
      <PublicFrame business={business} title="It's yours">
        <p role="status">
          {`We've written to ${typed.email.trim()} with how to use your ${visit.title}.`}
        </p>
      </PublicFrame>
    );
  }
  if (visit.state !== "open") {
    return (
      <PublicFrame business={business} title={title}>
        <p>
          {visit.state === "used"
            ? "Somebody has used this one already. If it was you, look in your email."
            : `This one has run out. Ask ${member} for another.`}
        </p>
      </PublicFrame>
    );
  }
  const type = (change: Partial<typeof typed>) => setTyped((was) => ({ ...was, ...change }));
  return (
    <PublicFrame
      business={business}
      title={title}
      sub={`${visit.title}. Take it by ${formatDay(new Date(Date.parse(visit.until) - 1), { weekday: "short", year: false })}.`}
    >
      <Details
        label="Who you are"
        submit="Take the visit"
        problem={problem}
        sending={sending}
        note="It's for people who haven't been before, one each. Under 18, a parent or guardian arranges it at the desk."
        onSubmit={() => {
          if (!birthDate) return say("Choose the day, month and year you were born.");
          void send(async () => {
            const done = await friendVisit({
              data: {
                code,
                firstName: typed.firstName.trim(),
                lastName: typed.lastName.trim(),
                email: typed.email.trim(),
                mobile: typed.mobile.trim(),
                birthDate,
              },
            });
            if (done.ok) setGiven(true);
            return done;
          });
        }}
      >
        <Text
          label="First name"
          missing="Add your first name"
          autoComplete="given-name"
          value={typed.firstName}
          onChange={(firstName) => type({ firstName })}
        />
        <Text
          label="Last name"
          missing="Add your last name"
          autoComplete="family-name"
          value={typed.lastName}
          onChange={(lastName) => type({ lastName })}
        />
        <Text
          label="Email"
          missing="Add your email"
          type="email"
          autoComplete="email"
          value={typed.email}
          onChange={(email) => type({ email })}
        />
        <Text
          label="Mobile"
          missing="Add your mobile"
          type="tel"
          autoComplete="tel"
          value={typed.mobile}
          onChange={(mobile) => type({ mobile })}
        />
        <BirthDate label="Your date of birth" onChange={setBirthDate} />
      </Details>
    </PublicFrame>
  );
}

/** Sends once at a time, and says the host's words when it says no. */
function useSend() {
  const [problem, say] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  async function send(
    run: () => Promise<{ ok: true } | { ok: false; error: { message: string } }>,
  ) {
    say(null);
    setSending(true);
    const done = await run().catch(() => null);
    setSending(false);
    if (!done?.ok) say(done?.error.message ?? FAILED);
  }
  return { problem, sending, send, say };
}

function Details({
  label,
  submit,
  note,
  problem,
  sending,
  onSubmit,
  children,
}: {
  label: string;
  submit: string;
  note: string;
  problem: string | null;
  sending: boolean;
  onSubmit: () => void;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardContent>
        <Form
          className="grid gap-4"
          aria-label={label}
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
        >
          <h2 className="font-medium">{label}</h2>
          {children}
          {problem ? <FieldError>{problem}</FieldError> : null}
          <Button type="submit" className="justify-self-start max-md:h-11" disabled={sending}>
            {submit}
          </Button>
          <p className="text-sm text-muted-foreground">{note}</p>
        </Form>
      </CardContent>
    </Card>
  );
}

/** One line to type; optional where it has nothing to say when it is left out. */
function Text({
  label,
  missing,
  type = "text",
  autoComplete,
  value,
  onChange,
}: {
  label: string;
  missing?: string;
  type?: string;
  autoComplete: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const input = (
    <>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        type={type}
        autoComplete={autoComplete}
        maxLength={type === "email" ? 200 : type === "tel" ? 40 : 60}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </>
  );
  return missing ? (
    <Field need="required" missing={missing} className="gap-1">
      {input}
    </Field>
  ) : (
    <Field need="optional" className="gap-1">
      {input}
    </Field>
  );
}
