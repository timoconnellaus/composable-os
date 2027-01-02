// A free first class on a business's site (stage 187, ADR 2470): somebody who has never been picks a
// class, says who they are, and is booked. No card is asked for. Which classes, how many places go
// free, who is new and the booking are the host's: this shows its answers. What a visitor types is
// held in memory until it is sent, and nowhere after.
//
// Mock-up: .kim/mockups/gym/members-website/free-class-phone.html. A visitor's Turnstile token comes
// from the widget the app passes as `Turnstile` (the block loads no script of its own).
import { forgetAfter, purchaseErrorWords } from "@composable-os/client";
import type { BookingsHooks, FreeClasses } from "@composable-os/pack-bookings/client";
import {
  byDay,
  classTime,
  coachOf,
  placesLabel,
  timeAndTitle,
} from "@composable-os/pack-bookings/client";
import { type ComponentType, type FormEvent, useRef, useState } from "react";
import { BirthDate } from "../ui-birth-date/birth-date.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldError, FieldLabel, FieldLegend, FieldSet, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { RadioGroup, RadioGroupItem } from "../ui-radio-group/radio-group.tsx";

type FreeClassItem = FreeClasses["classes"][number];
type Hooks = Pick<BookingsHooks, "useFreeClasses" | "useBookFree">;
type TurnstileWidget = ComponentType<{ onToken: (token: string | null) => void }>;

/** Why a class can't be had any more: another is picked, and nothing typed is lost. */
const GONE = new Set(["none_left", "again", "full", "closed", "not_open", "class_not_open"]);
/** They have been before: what is next is a pass or a membership. */
const BEEN = new Set(["had", "first_visit"]);

export interface FreeClassProps {
  bookings: Hooks;
  /** A signed-in customer books as themselves: only what isn't known of them is asked. */
  signedIn: boolean;
  /** Where the passes and memberships are, for someone who has been before. */
  plansUrl?: string;
  /** Where the timetable is, from the page that says they are booked. */
  timetableUrl?: string;
  /** Only this location's classes. */
  location?: string;
  Turnstile?: TurnstileWidget;
}

export function FreeClass({
  bookings,
  signedIn,
  plansUrl,
  timetableUrl,
  location,
  Turnstile,
}: FreeClassProps) {
  const free = bookings.useFreeClasses(location ? { location } : {});
  const [chosen, setChosen] = useState<FreeClassItem | null>(null);
  const [booked, setBooked] = useState<{ klass: FreeClassItem; name: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);

  if (booked) return <Booked {...booked} timetableUrl={timetableUrl} />;
  if (free.isPending) return <PageSkeleton inPage shape="list" label="the free classes" />;
  if (free.error || !free.data) {
    return <FieldError>We could not load the classes. Try again soon.</FieldError>;
  }
  const { data } = free;
  if (!data.on) return <EmptyState title="There are no free classes just now." />;
  if (!data.mine) return <Been plansUrl={plansUrl} />;
  if (chosen) {
    return (
      <Details
        klass={chosen}
        asked={data}
        bookings={bookings}
        signedIn={signedIn}
        plansUrl={plansUrl}
        Turnstile={Turnstile}
        draft={draft}
        onDraft={setDraft}
        onBack={() => setChosen(null)}
        onGone={(said) => {
          setChosen(null);
          setNotice(said);
          void free.refetch?.();
        }}
        onBooked={() => {
          setBooked({ klass: chosen, name: draft.firstName.trim() });
          setDraft(EMPTY);
        }}
      />
    );
  }
  return (
    <section className="mx-auto grid w-full max-w-xl gap-5">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold">Try a class for free</h1>
        <p className="text-muted-foreground">Pick a class. No card needed.</p>
      </div>
      {notice ? (
        <p role="status" className="rounded-md border p-3">
          {notice}
        </p>
      ) : null}
      {data.classes.length === 0 ? (
        <EmptyState title="No free places in the next two weeks. Check back soon, or contact us." />
      ) : null}
      {byDay(data.classes).map((day) => (
        <div key={day.date} className="grid gap-2">
          <h2 className="font-semibold">{day.label}</h2>
          <ul className="grid gap-2">
            {day.items.map((klass) => (
              <li
                key={klass.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3"
              >
                <div className="grid gap-1">
                  <strong>{timeAndTitle(klass)}</strong>
                  <span className="text-muted-foreground text-sm">
                    {[klass.ages, coachOf(klass), klass.location?.name, placesLabel(klass.places)]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </div>
                <Button
                  variant="outline"
                  className="max-md:h-11"
                  aria-label={`Choose ${timeAndTitle(klass)}, ${day.label}`}
                  onClick={() => {
                    setNotice(null);
                    setChosen(klass);
                  }}
                >
                  Choose
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

/**
 * The free class as an offer on another page (under a form's thank-you): one button to the page
 * that has `FreeClass`. Nothing at all unless a class can be had: free classes off, none with a
 * place, someone who has had theirs, still loading or an answer that did not come.
 */
export function FreeClassOffer({
  bookings,
  url,
  picture,
}: {
  bookings: Pick<Hooks, "useFreeClasses">;
  /** Where `FreeClass` is. */
  url: string;
  /** Drawn on a phone; on a computer the page it is on already has its picture beside it. */
  picture?: string | null;
}) {
  const { data } = bookings.useFreeClasses({});
  if (!data?.on || !data.mine || !data.classes.length) return null;
  return (
    <section className="grid gap-4 rounded-2xl bg-muted p-5" aria-labelledby="free-class-offer">
      <div className="grid gap-1">
        <h2 id="free-class-offer" className="text-xl font-semibold">
          Want to try a class first?
        </h2>
        {/* Kept to some postcodes, it may not be free for them: the free class's page asks. */}
        {data.asks.postcode ? null : <p>Your first one is free. No card needed.</p>}
      </div>
      {picture ? (
        <img
          src={picture}
          alt=""
          className="aspect-3/2 w-full rounded-lg object-cover lg:hidden"
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
        />
      ) : null}
      <Button asChild className="h-12 w-full text-base">
        <a href={url}>Pick a free class</a>
      </Button>
    </section>
  );
}

/** They have had theirs. */
function Been({ plansUrl }: { plansUrl: string | undefined }) {
  return (
    <section className="mx-auto grid w-full max-w-xl gap-4">
      <h1 className="text-2xl font-semibold">You've had your free class. Here's what's next.</h1>
      <PlansLink plansUrl={plansUrl} />
    </section>
  );
}

const PlansLink = ({ plansUrl }: { plansUrl: string | undefined }) =>
  plansUrl ? (
    <div>
      <Button asChild className="max-md:h-11">
        <a href={plansUrl}>See passes and memberships</a>
      </Button>
    </div>
  ) : null;

interface Draft {
  firstName: string;
  lastName: string;
  email: string;
  mobile: string;
  postcode: string;
}
const EMPTY: Draft = { firstName: "", lastName: "", email: "", mobile: "", postcode: "" };

function Details({
  klass,
  asked,
  bookings,
  signedIn,
  plansUrl,
  Turnstile,
  draft,
  onDraft,
  onBack,
  onGone,
  onBooked,
}: {
  klass: FreeClassItem;
  asked: FreeClasses;
  bookings: Pick<Hooks, "useBookFree">;
  signedIn: boolean;
  plansUrl: string | undefined;
  Turnstile: TurnstileWidget | undefined;
  draft: Draft;
  onDraft: (draft: Draft) => void;
  onBack: () => void;
  onGone: (said: string) => void;
  onBooked: () => void;
}) {
  const book = bookings.useBookFree();
  const [birthDate, setBirthDate] = useState<string | null>(null);
  const [offers, setOffers] = useState<string>("");
  const [problem, setProblem] = useState<{ field: string | null; message: string } | null>(null);
  const [been, setBeen] = useState(false);
  const [busy, setBusy] = useState(false);
  // A token is good for one try: the widget is drawn again after a refusal.
  const [tried, setTried] = useState(0);
  const [token, setToken] = useState<string | null>(null);
  const website = useRef<HTMLInputElement>(null);
  const checks = asked.turnstile;
  const set = (part: Partial<Draft>) => onDraft({ ...draft, ...part });
  const wrong = (field: string) =>
    problem?.field === field ? <FieldError>{problem.message}</FieldError> : null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setProblem(null);
    setBusy(true);
    try {
      const answer = await forgetAfter(book, {
        classId: klass.id,
        ...(signedIn
          ? {}
          : {
              name: `${draft.firstName.trim()} ${draft.lastName.trim()}`,
              email: draft.email,
              mobile: draft.mobile,
              offers: offers === "yes",
            }),
        ...(birthDate ? { birthDate } : {}),
        ...(asked.asks.postcode ? { postcode: draft.postcode } : {}),
        ...(checks && token ? { turnstileToken: token } : {}),
        ...(asked.shown ? { shown: asked.shown } : {}),
        website: website.current?.value ?? "",
      });
      if (answer.result === "booked") {
        onBooked();
        return;
      }
      if (GONE.has(answer.reason)) {
        onGone(answer.message);
        return;
      }
      setBeen(BEEN.has(answer.reason));
      setProblem({ field: answer.field, message: answer.message });
    } catch (error) {
      setProblem({
        field: null,
        message: purchaseErrorWords(error) ?? "We could not book it just now. Try again soon.",
      });
    } finally {
      setBusy(false);
      setToken(null);
      setTried((n) => n + 1);
    }
  }

  const text = (
    field: keyof Draft,
    label: string,
    missing: string,
    input: { type?: string; autoComplete: string; inputMode?: "tel" | "email" },
  ) => (
    <Field need="required" missing={missing} className="gap-1">
      <FieldLabel htmlFor={`free-class-${field}`}>{label}</FieldLabel>
      <Input
        id={`free-class-${field}`}
        value={draft[field]}
        onChange={(event) => set({ [field]: event.target.value })}
        {...input}
      />
      {wrong(field === "firstName" ? "name" : field)}
    </Field>
  );
  const shownBelow = new Set(["name", "email", "mobile", "postcode", "birthDate"]);

  return (
    <Form
      onSubmit={submit}
      className="mx-auto grid w-full max-w-xl gap-5"
      aria-label="Book your free class"
    >
      <h1 className="text-2xl font-semibold">Book your free class</h1>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
        <div className="grid gap-1">
          <strong>{klass.title ?? "Class"}</strong>
          <span>{classTime(klass)}</span>
        </div>
        <Button type="button" variant="outline" className="max-md:h-11" onClick={onBack}>
          Change
        </Button>
      </div>
      {signedIn ? null : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            {text("firstName", "First name", "Add your first name", {
              autoComplete: "given-name",
            })}
            {text("lastName", "Last name", "Add your last name", { autoComplete: "family-name" })}
          </div>
          {text("mobile", "Mobile number", "Add your mobile number", {
            type: "tel",
            inputMode: "tel",
            autoComplete: "tel",
          })}
          {text("email", "Email", "Add your email", {
            type: "email",
            inputMode: "email",
            autoComplete: "email",
          })}
        </>
      )}
      {asked.asks.birthDate ? (
        <Field
          need="required"
          missing="Choose the day, month and year"
          empty={!birthDate}
          className="gap-1.5"
        >
          <BirthDate
            label="Date of birth"
            onChange={(next) => {
              setBirthDate(next);
              setProblem(null);
            }}
          />
          {wrong("birthDate")}
        </Field>
      ) : null}
      {asked.asks.postcode
        ? text("postcode", "Postcode", "Add your postcode", { autoComplete: "postal-code" })
        : null}
      {signedIn ? null : (
        <Field need="required" missing="Choose Yes or No" className="gap-2">
          <FieldSet className="gap-2">
            <FieldLegend variant="label">{asked.offers}</FieldLegend>
            <RadioGroup value={offers} onValueChange={setOffers} className="flex gap-6">
              {["yes", "no"].map((answer) => (
                <FieldLabel
                  key={answer}
                  htmlFor={`free-class-offers-${answer}`}
                  className="flex min-h-9 items-center gap-2 font-normal max-md:min-h-11"
                >
                  <RadioGroupItem id={`free-class-offers-${answer}`} value={answer} />
                  {answer === "yes" ? "Yes" : "No"}
                </FieldLabel>
              ))}
            </RadioGroup>
          </FieldSet>
        </Field>
      )}
      {/* A field a person never sees: a script fills it, and nothing is booked. */}
      <div aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden">
        <label htmlFor="free-class-website">Leave this empty</label>
        <input
          ref={website}
          type="text"
          id="free-class-website"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          defaultValue=""
        />
      </div>
      {checks ? (
        Turnstile ? (
          <Turnstile key={tried} onToken={setToken} />
        ) : (
          <p className="text-muted-foreground text-sm" role="note">
            This cannot be booked from this page just now. Try again later, or contact us.
          </p>
        )
      ) : null}
      {problem && !shownBelow.has(problem.field ?? "") ? (
        <FieldError>{problem.message}</FieldError>
      ) : null}
      {been ? <PlansLink plansUrl={plansUrl} /> : null}
      <div>
        <Button type="submit" className="max-md:h-11" disabled={busy || (checks && !Turnstile)}>
          {busy ? "Booking…" : "Book free class"}
        </Button>
      </div>
    </Form>
  );
}

function Booked({
  klass,
  name,
  timetableUrl,
}: {
  klass: FreeClassItem;
  name: string;
  timetableUrl: string | undefined;
}) {
  const facts: [string, string | null | undefined][] = [
    ["Class", klass.title],
    ["When", classTime(klass)],
    ["With", coachOf(klass)],
    ["Where", [klass.location?.name, klass.room?.name].filter(Boolean).join(", ")],
    ["Cost", "Free"],
  ];
  return (
    <section className="mx-auto grid w-full max-w-xl gap-5" aria-live="polite">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold">
          {name ? `You're booked, ${name}` : "You're booked"}
        </h1>
        <p className="text-muted-foreground">
          We've emailed you the details, and how to read and sign anything we need before you come.
        </p>
      </div>
      <dl className="grid gap-0 rounded-md border px-3">
        {facts.map(([label, value]) =>
          value ? (
            <div
              key={label}
              className="flex justify-between gap-4 border-t py-2.5 first:border-t-0"
            >
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="text-right">{value}</dd>
            </div>
          ) : null,
        )}
      </dl>
      {timetableUrl ? (
        <div>
          <Button asChild variant="outline" className="max-md:h-11">
            <a href={timetableUrl}>See the timetable</a>
          </Button>
        </div>
      ) : null}
    </section>
  );
}
