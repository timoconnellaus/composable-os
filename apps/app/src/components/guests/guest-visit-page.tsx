// What a guest sees of their visit (stage 181, ADR 2412): who is bringing them, to what, when and
// where; who they are; what to read and sign; then that they are set, with a map and the door's code
// where the business has one. Drawn in .kim/mockups/gym/guests/member-app.html (screen "friend").
// Whether they may come is the host's answer: what is typed is in this page's memory only, and it is
// all sent once, at the end. A record page, narrow (ADR 1316).
import { type AgreeInput, guestWhen } from "@composable-os/client";
import type { CoreInput } from "@composable-os/core";
import { Alert, AlertDescription } from "@composable-os/ui/components/alert";
import { BirthDate } from "@composable-os/ui/components/birth-date";
import { Button } from "@composable-os/ui/components/button";
import { Card, CardContent } from "@composable-os/ui/components/card";
import {
  Field,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
  Form,
} from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { RadioGroup, RadioGroupItem } from "@composable-os/ui/components/radio-group";
import { type ReactNode, useEffect, useId, useState } from "react";
import { Agree } from "../../../../../blocks/web-agree/agree.tsx";
import { type GuestVisit, guestComing, guestDoorCode } from "../../lib/guest-api.ts";
import { PublicFrame } from "../customer-document/customer-document.tsx";

interface Link {
  id: string;
  token: string;
}
interface Typed {
  firstName: string;
  lastName: string;
  email: string;
  birthDate: string | null;
  news: "yes" | "no" | null;
  contact: Contact;
}
type Contact = NonNullable<CoreInput<"guest.visit.confirm">["contact"]>;

const NOBODY = { firstName: "", lastName: "", relation: "", phone: "" };
const CONTACT = [
  {
    key: "firstName",
    label: "Their first name",
    missing: "Add their first name",
    type: "text",
    most: 60,
  },
  {
    key: "lastName",
    label: "Their last name",
    missing: "Add their last name",
    type: "text",
    most: 60,
  },
  {
    key: "relation",
    label: "Who they are to you",
    missing: "Add who they are to you",
    type: "text",
    most: 80,
  },
  { key: "phone", label: "Their phone", missing: "Add their phone number", type: "tel", most: 40 },
] as const;

const FAILED = "We could not save this. Try again in a moment.";

/** How old somebody is today, by this device's day: the host judges it again. */
export function ageToday(birthDate: string, now = new Date()): number {
  const [year = 0, month = 1, day = 1] = birthDate.split("-").map(Number);
  const had = now.getMonth() + 1 > month || (now.getMonth() + 1 === month && now.getDate() >= day);
  return now.getFullYear() - year - (had ? 0 : 1);
}

const mapUrl = (address: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

export function GuestVisitPage({
  link,
  visit,
  onChanged,
}: {
  link: Link;
  visit: GuestVisit;
  /** They are set, or the link has changed meanwhile: read it again. */
  onChanged: () => void;
}) {
  const [typed, setTyped] = useState<Typed>({
    firstName: visit.firstName,
    lastName: visit.lastName ?? "",
    email: "",
    birthDate: null,
    news: null,
    contact: NOBODY,
  });
  // Which document is being read; null: who they are.
  const [reading, setReading] = useState<number | null>(null);
  const [agreed, setAgreed] = useState<AgreeInput[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const { documents, business } = visit;
  const title = `${visit.member ?? "Somebody"} is bringing you to ${visit.title ?? business}`;
  if (visit.ready) return <AllSet link={link} visit={visit} />;

  /** A child reads nothing here: a parent or guardian signs at the desk. */
  const child =
    visit.parentSigns || (typed.birthDate !== null && ageToday(typed.birthDate) < visit.signingAge);
  const toSign = child ? [] : documents;
  const newsWording = `News and offers from ${business} by text?`;

  /** Sends it all, once; the words to show when the host refuses it. */
  async function send(agreements: AgreeInput[]): Promise<string | null> {
    const result = await guestComing({
      data: {
        ...link,
        firstName: typed.firstName.trim(),
        lastName: typed.lastName.trim() || null,
        ...(visit.asks.email ? { email: typed.email.trim() } : {}),
        ...(visit.asks.birthDate ? { birthDate: typed.birthDate } : {}),
        ...(visit.asks.contact && Object.values(typed.contact).some((value) => value?.trim())
          ? { contact: typed.contact }
          : {}),
        ...(visit.asks.news && typed.news
          ? { news: { yes: typed.news === "yes", wording: newsWording } }
          : {}),
        ...(agreements.length
          ? {
              typedName: agreements.at(-1)?.typedName ?? "",
              agreements: agreements.map((a) => ({
                versionId: a.versionId,
                ...(a.signature ? { signature: a.signature } : {}),
                ...(a.answers ? { answers: a.answers } : {}),
              })),
            }
          : {}),
      },
    }).catch(() => null);
    if (result?.ok) {
      onChanged();
      return null;
    }
    // Cancelled, done in another tab, or the link ended meanwhile: show what it is now.
    if (result?.error.code === "not_found") onChanged();
    return result?.error.message ?? FAILED;
  }

  async function next() {
    if (visit.asks.birthDate) {
      if (!typed.birthDate) return setProblem("Choose the day, month and year you were born.");
      if (visit.youngest !== null && ageToday(typed.birthDate) < visit.youngest) {
        return setProblem(`Guests are ${visit.youngest} and over.`);
      }
    }
    setProblem(null);
    if (toSign.length) return setReading(0);
    setSending(true);
    const refused = await send([]);
    setSending(false);
    setProblem(refused);
  }

  const document = reading === null ? undefined : toSign[reading];
  if (reading !== null && document) {
    const last = reading === toSign.length - 1;
    return (
      <PublicFrame
        business={business}
        title={title}
        sub={toSign.length > 1 ? `Document ${reading + 1} of ${toSign.length}` : undefined}
      >
        <Card>
          <CardContent>
            <Agree
              key={document.id}
              version={document as Parameters<typeof Agree>[0]["version"]}
              submitLabel={last ? "Sign, I'm coming" : "Agree and continue"}
              secondary={{ label: "Back", onClick: () => setReading(reading ? reading - 1 : null) }}
              onAgree={async (input) => {
                const given = [...agreed.filter((a) => a.versionId !== input.versionId), input];
                setAgreed(given);
                if (!last) return setReading(reading + 1);
                const refused = await send(given);
                if (refused) throw new Error(refused);
              }}
            />
          </CardContent>
        </Card>
      </PublicFrame>
    );
  }

  return (
    <PublicFrame business={business} title={title} sub={guestWhen(visit)}>
      <Facts visit={visit} />
      <Card>
        <CardContent>
          <WhoYouAre
            visit={visit}
            typed={typed}
            onType={(change) => setTyped((was) => ({ ...was, ...change }))}
            newsWording={newsWording}
            child={child}
            problem={problem}
            sending={sending}
            submitLabel={toSign.length ? "Next, read and sign" : "I'm coming"}
            onNext={() => void next()}
          />
        </CardContent>
      </Card>
    </PublicFrame>
  );
}

/** Where, what to bring, and how they get in. */
function Facts({ visit }: { visit: GuestVisit }) {
  const { location, bring } = visit;
  const facts: [string, ReactNode][] = [
    [
      "Where",
      location.address ? (
        <>
          {location.name}, {location.address}.{" "}
          <a
            className="underline underline-offset-4"
            href={mapUrl(location.address)}
            target="_blank"
            rel="noreferrer noopener"
          >
            Open the map
          </a>
        </>
      ) : (
        location.name
      ),
    ],
    ...(bring.length ? ([["Bring", bring.join(", ")]] as [string, string][]) : []),
    ...(visit.memberThere
      ? ([
          [
            "Getting in",
            `Come in with ${visit.member ?? "them"}, after they check in. Leave when they do.`,
          ],
        ] as [string, string][])
      : []),
  ];
  return (
    <dl className="grid gap-3">
      {facts.map(([label, value]) => (
        <div key={label} className="grid gap-0.5">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function WhoYouAre({
  visit,
  typed,
  onType,
  newsWording,
  child,
  problem,
  sending,
  submitLabel,
  onNext,
}: {
  visit: GuestVisit;
  typed: Typed;
  onType: (change: Partial<Typed>) => void;
  newsWording: string;
  child: boolean;
  problem: string | null;
  sending: boolean;
  submitLabel: string;
  onNext: () => void;
}) {
  const id = useId();
  return (
    <Form
      className="grid gap-4"
      aria-label="Before you come"
      onSubmit={(event) => {
        event.preventDefault();
        onNext();
      }}
    >
      <h2 className="font-medium">Before you come</h2>
      <Field need="required" missing="Add your first name" className="gap-1">
        <FieldLabel htmlFor={`${id}-first`}>First name</FieldLabel>
        <Input
          id={`${id}-first`}
          autoComplete="given-name"
          maxLength={60}
          value={typed.firstName}
          onChange={(event) => onType({ firstName: event.target.value })}
        />
      </Field>
      <Field need="required" missing="Add your last name" className="gap-1">
        <FieldLabel htmlFor={`${id}-last`}>Last name</FieldLabel>
        <Input
          id={`${id}-last`}
          autoComplete="family-name"
          maxLength={60}
          value={typed.lastName}
          onChange={(event) => onType({ lastName: event.target.value })}
        />
      </Field>
      {visit.asks.email ? (
        <Field need="required" missing="Add your email" className="gap-1">
          <FieldLabel htmlFor={`${id}-email`}>Email</FieldLabel>
          <Input
            id={`${id}-email`}
            type="email"
            autoComplete="email"
            maxLength={200}
            value={typed.email}
            onChange={(event) => onType({ email: event.target.value })}
          />
        </Field>
      ) : null}
      {visit.asks.birthDate ? (
        <BirthDate label="Your date of birth" onChange={(birthDate) => onType({ birthDate })} />
      ) : null}
      {visit.asks.contact ? (
        <WhoToCall
          needed={visit.asks.contact === "needed"}
          contact={typed.contact}
          onType={(contact) => onType({ contact })}
        />
      ) : null}
      {visit.asks.news && !child ? (
        <FieldSet className="gap-1.5">
          <FieldLegend variant="label">{newsWording}</FieldLegend>
          <RadioGroup
            aria-label={newsWording}
            value={typed.news ?? ""}
            onValueChange={(news) => onType({ news: news as "yes" | "no" })}
            className="flex gap-6"
          >
            {(["yes", "no"] as const).map((value) => (
              <FieldLabel
                key={value}
                htmlFor={`${id}-${value}`}
                className="flex min-h-11 cursor-pointer items-center gap-2 font-normal"
              >
                <RadioGroupItem id={`${id}-${value}`} value={value} />
                {value === "yes" ? "Yes" : "No"}
              </FieldLabel>
            ))}
          </RadioGroup>
        </FieldSet>
      ) : null}
      {child && visit.documents.length ? (
        <p className="text-sm">
          You're under {visit.signingAge}, so a parent or guardian signs for you at the desk.
        </p>
      ) : null}
      {problem ? <FieldError>{problem}</FieldError> : null}
      <Button type="submit" className="justify-self-start max-md:h-11" disabled={sending}>
        {submitLabel}
      </Button>
    </Form>
  );
}

/** Whom to call for them in an emergency: all of it, or none where the business only asks. */
function WhoToCall({
  needed,
  contact,
  onType,
}: {
  needed: boolean;
  contact: Contact;
  onType: (contact: Contact) => void;
}) {
  const id = useId();
  const some = needed || Object.values(contact).some((value) => value?.trim());
  return (
    <FieldSet className="gap-3">
      <FieldLegend variant="label">In an emergency, call</FieldLegend>
      {CONTACT.map(({ key, label, missing, type, most }) => (
        <Field
          key={key}
          need={some && key !== "lastName" ? "required" : "optional"}
          missing={missing}
          className="gap-1"
        >
          <FieldLabel htmlFor={`${id}-${key}`}>{label}</FieldLabel>
          <Input
            id={`${id}-${key}`}
            type={type}
            autoComplete="off"
            maxLength={most}
            placeholder={key === "relation" ? "Mother, partner, friend" : undefined}
            value={contact[key] ?? ""}
            onChange={(event) => onType({ ...contact, [key]: event.target.value })}
          />
        </Field>
      ))}
    </FieldSet>
  );
}

/** Nothing left to do: when, where, and the door. */
function AllSet({ link, visit }: { link: Link; visit: GuestVisit }) {
  return (
    <PublicFrame
      business={visit.business}
      title={`You're set for ${guestWhen(visit)}`}
      sub={visit.title ?? undefined}
    >
      {visit.parentSigns ? (
        <Alert>
          <AlertDescription>
            Come with a parent or guardian, who signs for you at the desk.
          </AlertDescription>
        </Alert>
      ) : null}
      <Facts visit={visit} />
      {visit.code ? <DoorCode link={link} /> : null}
    </PublicFrame>
  );
}

/** The door's code, asked for at the door: shown for as long as the host says, then gone. */
function DoorCode({ link }: { link: Link }) {
  const [asking, setAsking] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [why, setWhy] = useState<string | null>(null);
  const [showFor, setShowFor] = useState(0);
  useEffect(() => {
    if (!code) return;
    const timer = setTimeout(() => setCode(null), showFor * 1000);
    return () => clearTimeout(timer);
  }, [code, showFor]);

  async function ask() {
    setAsking(true);
    setWhy(null);
    const result = await guestDoorCode({ data: link }).catch(() => null);
    setAsking(false);
    if (!result?.ok)
      return setWhy(result?.error.message ?? "We could not get the code. Try again.");
    setShowFor(result.data.showFor ?? 0);
    setCode(result.data.code);
    setWhy(result.data.reason);
  }
  return (
    <Card>
      <CardContent className="grid justify-items-start gap-3">
        <h2 className="font-medium">The door</h2>
        <div role="status">
          {code ? (
            <p className="font-heading text-4xl tracking-widest tabular-nums">{code}</p>
          ) : (
            <p className="text-sm">{why ?? "When you're at the door, get the code here."}</p>
          )}
        </div>
        {code ? null : (
          <Button
            type="button"
            className="max-md:h-11"
            disabled={asking}
            onClick={() => void ask()}
          >
            Show the door code
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
