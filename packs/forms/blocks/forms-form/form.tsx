// A form to fill in, for the business's own website (stage 29 step 4): any published form, with
// every question kind the question schema has, then its thank-you. `FormBlock` opens a form by its
// address (or a personal link's token); `LinkedFormBlock` opens a signed-in member's own personal
// link from Needs your attention (`me.attention`, kind form_to_fill, by the link's id).
//
// It holds no rules. Whether the form takes answers from this visitor, who may answer, once only,
// the spam checks and the caps are the host's; required questions, lengths and links are checked
// before sending with the host's own check (the headless entry), and the host's answer is the one
// shown: a refusal stays on the screen with the answers as typed. The spam checks travel with the
// send: the honeypot is a field a person never sees, the time the form was shown is the host's
// token from opening it, and a visitor's Turnstile token comes from the widget the app passes as
// `Turnstile` (the block loads no script of its own). A personal link skips Turnstile at the host,
// so no widget is drawn for one. What a person types stays in this component's state and nowhere
// else. A page showing `FormBlock` for a personal link's token keeps the link page's three rules
// itself (ADR 0728): `Referrer-Policy: no-referrer`, no third-party script (one could read the
// address before the token is out), and the token taken out at once with `takeLinkToken`.
import {
  askedYesOrNo,
  asksForName,
  type DraftValue,
  type Filler,
  type FormsHooks,
  HONEYPOT_FIELD,
  isAsked,
  isGroup,
  nameParts,
  type OpenedForm,
  type QuestionItem,
  ratingLabel,
  ratingValues,
  refusalOf,
} from "@composable-os/pack-forms/client";
import {
  type ComponentType,
  type FormEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { Alert } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";
import { Checkbox } from "../ui-checkbox/checkbox.tsx";
import { FieldError, FieldLabel, OPTIONAL } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { RadioGroup, RadioGroupItem } from "../ui-radio-group/radio-group.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";

/**
 * The app's Turnstile widget (for example `@marsidev/react-turnstile` with the site key of the
 * app's hostname): it calls `onToken` with a token once Cloudflare has decided, and null when the
 * token expires.
 */
export type TurnstileWidget = ComponentType<{ onToken: (token: string | null) => void }>;

const fieldClass =
  "w-full rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm dark:bg-input/30";

/** Rich text's inline runs, drawn as text: bold, italic, code and links. */
function Inlines({ content }: { content: unknown[] }) {
  return (
    <>
      {content.map((run, i) => {
        const r = run as {
          type?: string;
          text?: string;
          bold?: boolean;
          italic?: boolean;
          code?: boolean;
          href?: string;
        };
        // biome-ignore lint/suspicious/noArrayIndexKey: runs have no ids; the list never reorders.
        if (r.type === "break") return <br key={i} />;
        if (r.type !== "text" || !r.text) return null;
        let node: ReactNode = r.text;
        if (r.code) node = <code>{node}</code>;
        if (r.italic) node = <em>{node}</em>;
        if (r.bold) node = <strong>{node}</strong>;
        if (r.href && /^(?:https?:|mailto:)/i.test(r.href)) {
          node = (
            <a href={r.href} rel="noopener noreferrer nofollow" className="underline">
              {node}
            </a>
          );
        }
        // biome-ignore lint/suspicious/noArrayIndexKey: as above.
        return <span key={i}>{node}</span>;
      })}
    </>
  );
}

const fieldId = (key: string) => `form-${key}`;
const helpId = (key: string) => `form-${key}-help`;
const errorId = (key: string) => `form-${key}-error`;

/** The help and the error under a question, tied to its field by `aria-describedby`. */
function describedBy(item: { key: string; help?: string }, error: string | undefined) {
  const ids = [item.help ? helpId(item.key) : null, error ? errorId(item.key) : null].filter(
    Boolean,
  );
  return ids.length ? ids.join(" ") : undefined;
}

function Notes({ item, error }: { item: { key: string; help?: string }; error?: string }) {
  return (
    <>
      {item.help ? (
        <p id={helpId(item.key)} className="text-sm text-muted-foreground">
          {item.help}
        </p>
      ) : null}
      {error ? (
        // Not announced on its own: the summary above the form is the one alert.
        <FieldError id={errorId(item.key)} role="none" className="font-medium">
          {error}
        </FieldError>
      ) : null}
    </>
  );
}

/**
 * The mark of a question that may be skipped (screen standard E2, ADR 1317): only an optional
 * question is marked, in the shared rule's words; a required one has no mark, and its control says
 * aria-required. The filler checks the same `required` (packs/forms/client), so the two cannot
 * disagree.
 */
function Required({ on }: { on: boolean | undefined }) {
  return on ? null : <span className="font-normal text-muted-foreground"> {OPTIONAL}</span>;
}

/** One question (or a heading or paragraph), drawn by its kind. */
export function Question({
  item,
  value,
  error,
  onChange,
}: {
  item: QuestionItem;
  value: DraftValue | undefined;
  error?: string;
  onChange: (value: DraftValue) => void;
}) {
  if (item.kind === "heading") return <h2 className="text-lg font-semibold">{item.text}</h2>;
  if (item.kind === "paragraph") {
    return (
      <p className="text-sm">
        <Inlines content={item.content} />
      </p>
    );
  }
  const id = fieldId(item.key);
  const invalid = error ? true : undefined;
  const describes = describedBy(item, error);
  if (item.kind === "consent" && !askedYesOrNo(item)) {
    return (
      <div className="grid gap-1">
        <div className="flex items-start gap-2">
          <Checkbox
            id={id}
            className="mt-1"
            checked={value === true}
            aria-invalid={invalid}
            aria-describedby={describes}
            aria-required={item.required || undefined}
            onCheckedChange={(on) => onChange(on === true)}
          />
          <FieldLabel htmlFor={id} className="block whitespace-pre-line font-normal">
            {item.words}
            <Required on={item.required} />
          </FieldLabel>
        </div>
        <Notes item={item} error={error} />
      </div>
    );
  }
  if (
    item.kind === "choice" ||
    item.kind === "rating" ||
    item.kind === "yesNo" ||
    item.kind === "consent"
  ) {
    const options =
      item.kind === "choice"
        ? item.options.map((o) => ({ value: o as string | number | boolean, label: o }))
        : item.kind === "rating"
          ? ratingValues(item).map((n) => ({ value: n, label: ratingLabel(item, n) }))
          : [
              { value: true, label: "Yes" },
              { value: false, label: "No" },
            ];
    const several = item.kind === "choice" && item.multiple;
    const chosen = (v: string | number | boolean) =>
      several ? Array.isArray(value) && value.includes(v as string) : value === v;
    const pick = (v: string | number | boolean, on: boolean) => {
      if (!several) return onChange(v);
      const now = Array.isArray(value) ? value : [];
      onChange(on ? [...now, v as string] : now.filter((x) => x !== v));
    };
    const layout = item.kind === "choice" ? "grid gap-1" : "flex flex-wrap gap-2";
    const optionClass =
      item.kind === "choice"
        ? "flex min-h-11 w-full items-center gap-2 font-normal"
        : "flex min-h-11 items-center gap-2 rounded-md border border-input px-3 font-normal has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-accent";
    return (
      <fieldset className="grid gap-2" aria-describedby={describes}>
        <legend className="mb-1 whitespace-pre-line text-sm font-medium">
          {item.kind === "consent" ? item.words : item.label}
          <Required on={item.required} />
        </legend>
        <Notes item={item} error={error} />
        {several ? (
          <div className={layout}>
            {options.map((option, i) => (
              <FieldLabel key={String(option.value)} htmlFor={`${id}-${i}`} className={optionClass}>
                <Checkbox
                  id={`${id}-${i}`}
                  checked={chosen(option.value)}
                  aria-invalid={invalid}
                  onCheckedChange={(on) => pick(option.value, on === true)}
                />
                {option.label}
              </FieldLabel>
            ))}
          </div>
        ) : (
          // The options' values are words, numbers or yes and no: the group holds which one by
          // its place in the list.
          <RadioGroup
            className={layout}
            value={String(options.findIndex((option) => chosen(option.value)))}
            onValueChange={(at) => {
              const option = options[Number(at)];
              if (option) pick(option.value, true);
            }}
          >
            {options.map((option, i) => (
              <FieldLabel key={String(option.value)} htmlFor={`${id}-${i}`} className={optionClass}>
                <RadioGroupItem id={`${id}-${i}`} value={String(i)} aria-invalid={invalid} />
                {option.label}
              </FieldLabel>
            ))}
          </RadioGroup>
        )}
      </fieldset>
    );
  }
  if (asksForName(item)) {
    // One name asked in two boxes under the question's own words, answered as one name.
    const { firstName, lastName } = nameParts(value);
    const max = item.kind === "text" ? (item.max ?? 200) : 200;
    return (
      <fieldset className="grid gap-2">
        <legend className="mb-1 whitespace-pre-line text-sm font-medium">
          {item.label}
          <Required on={item.required} />
        </legend>
        <Notes item={item} error={error} />
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-2">
            <FieldLabel htmlFor={`${id}-0`}>First name</FieldLabel>
            <Input
              id={`${id}-0`}
              value={firstName}
              autoComplete="given-name"
              maxLength={max}
              aria-invalid={invalid}
              aria-describedby={describes}
              aria-required={item.required || undefined}
              onChange={(e) => onChange([e.target.value, lastName])}
            />
          </div>
          <div className="grid gap-2">
            <FieldLabel htmlFor={`${id}-1`}>
              <span>
                Last name
                {item.required ? <Required on={false} /> : null}
              </span>
            </FieldLabel>
            <Input
              id={`${id}-1`}
              value={lastName}
              autoComplete="family-name"
              maxLength={max}
              onChange={(e) => onChange([firstName, e.target.value])}
            />
          </div>
        </div>
      </fieldset>
    );
  }
  const text = typeof value === "string" ? value : "";
  const common = {
    id,
    value: text,
    "aria-invalid": invalid,
    "aria-describedby": describes,
    "aria-required": item.required || undefined,
  };
  return (
    <div className="grid gap-2">
      <FieldLabel htmlFor={id}>
        <span>
          {item.label}
          <Required on={item.required} />
        </span>
      </FieldLabel>
      <Notes item={item} error={error} />
      {item.kind === "text" && item.long ? (
        <Textarea
          {...common}
          rows={6}
          maxLength={item.max ?? 5000}
          className={fieldClass}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <Input
          {...common}
          type={
            item.kind === "email"
              ? "email"
              : item.kind === "phone"
                ? "tel"
                : item.kind === "number"
                  ? "number"
                  : item.kind === "date"
                    ? "date"
                    : "text"
          }
          inputMode={
            item.kind === "email"
              ? "email"
              : item.kind === "phone"
                ? "tel"
                : item.kind === "number"
                  ? "decimal"
                  : undefined
          }
          autoComplete={item.kind === "email" ? "email" : item.kind === "phone" ? "tel" : undefined}
          maxLength={item.kind === "text" ? (item.max ?? 200) : undefined}
          step={item.kind === "number" ? (item.integer ? 1 : "any") : undefined}
          min={item.kind === "number" ? item.min : undefined}
          max={item.kind === "number" ? item.max : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  );
}

/** What the person reads a question by, in the list of what to fix. */
function nameOf(item: QuestionItem): string {
  if (!isAsked(item)) return "";
  return (item.kind === "consent" ? item.words : item.label).slice(0, 120);
}

/** A form being filled: its questions, what to fix, the spam checks and the send. */
export function FormFields({
  form,
  filler,
  Turnstile,
  sendLabel = "Send",
}: {
  form: OpenedForm;
  filler: Filler;
  Turnstile?: TurnstileWidget | undefined;
  sendLabel?: string;
}) {
  // The spam check's token, and the send count it was given at: the host uses a token up when it
  // checks it, so after a send that was not taken the widget is drawn afresh (its `key`) and the
  // old token is never sent again.
  const [check, setCheck] = useState<{ at: number; token: string | null } | null>(null);
  const token = check?.at === filler.refused ? check.token : null;
  const honeypot = useRef<HTMLInputElement>(null);
  const summary = useRef<HTMLDivElement>(null);
  const [tried, setTried] = useState(0);
  const faults = filler.items.filter((item) => filler.errors[item.key]);
  const needsCheck = form.turnstile;
  useEffect(() => {
    // After a send that did not go, the list of what to fix takes the focus.
    if (tried && (faults.length || filler.problem)) summary.current?.focus();
  }, [tried, faults.length, filler.problem]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    await filler.send({
      ...(needsCheck ? { turnstileToken: token } : {}),
      honeypot: honeypot.current?.value ?? "",
    });
    setTried((n) => n + 1);
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-6">
      {faults.length || filler.problem ? (
        <Alert
          ref={summary}
          tabIndex={-1}
          className="block border-2 border-destructive p-4 outline-none"
        >
          <p className="font-semibold">
            {faults.length ? "Some answers need another look" : "Your answers were not sent"}
          </p>
          {filler.problem && filler.problem.kind !== "answers" ? (
            <p>{filler.problem.message}</p>
          ) : null}
          {faults.length ? (
            <ul className="mt-2 list-disc pl-5">
              {faults.map((item) => (
                <li key={item.key}>
                  <a
                    className="underline"
                    href={`#${fieldId(item.key)}${isGroup(item) ? "-0" : ""}`}
                  >
                    {nameOf(item)}: {filler.errors[item.key]}
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </Alert>
      ) : null}
      {/* A field a person never sees: a bot fills it, and the host keeps nothing it sends. */}
      <div aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden">
        <label htmlFor={`form-${HONEYPOT_FIELD}`}>Leave this empty</label>
        <input
          ref={honeypot}
          type="text"
          id={`form-${HONEYPOT_FIELD}`}
          name={HONEYPOT_FIELD}
          tabIndex={-1}
          autoComplete="off"
          defaultValue=""
        />
      </div>
      {filler.items.map((item) => (
        <Question
          key={item.key}
          item={item}
          value={filler.draft[item.key]}
          {...(filler.errors[item.key] ? { error: filler.errors[item.key] } : {})}
          onChange={(v) => filler.set(item.key, v)}
        />
      ))}
      {needsCheck ? (
        Turnstile ? (
          <Turnstile
            key={filler.refused}
            onToken={(next) => setCheck({ at: filler.refused, token: next })}
          />
        ) : (
          <p className="text-sm text-muted-foreground" role="note">
            This form cannot be sent from this page just now. Please try again later.
          </p>
        )
      ) : null}
      <div>
        <Button type="submit" disabled={filler.status === "sending" || (needsCheck && !Turnstile)}>
          {filler.status === "sending" ? "Sending…" : sendLabel}
        </Button>
      </div>
    </form>
  );
}

function Shell({
  title,
  within,
  children,
}: {
  title?: string | null;
  within?: boolean | undefined;
  children: ReactNode;
}) {
  return (
    <section
      className={within ? "grid w-full max-w-xl gap-6" : "mx-auto grid w-full max-w-xl gap-6"}
    >
      {title ? (
        within ? (
          <h3 className="text-lg font-semibold">{title}</h3>
        ) : (
          <h1 className="text-2xl font-semibold">{title}</h1>
        )
      ) : null}
      {children}
    </section>
  );
}

function Opened({
  form,
  filler,
  Turnstile,
  within,
  onSent,
}: {
  form: OpenedForm;
  filler: Filler;
  Turnstile?: TurnstileWidget | undefined;
  within?: boolean | undefined;
  onSent?: (() => void) | undefined;
}) {
  useEffect(() => {
    if (filler.status === "sent") onSent?.();
  }, [filler.status, onSent]);
  return (
    <Shell title={form.title} within={within}>
      {filler.status === "sent" ? (
        <p role="status" className="whitespace-pre-line">
          {filler.thanks}
        </p>
      ) : (
        <FormFields form={form} filler={filler} Turnstile={Turnstile} />
      )}
    </Shell>
  );
}

/** Loading, or why the form cannot be opened, in the host's words. */
function NotOpen({ error, link }: { error: unknown; link: boolean }) {
  if (!error) {
    return <PageSkeleton inPage shape="form" label="the form" />;
  }
  const refusal = refusalOf(error);
  const words =
    refusal.kind === "offline" || refusal.kind === "other" || refusal.kind === "later"
      ? "This form could not be opened just now. Try again shortly."
      : link
        ? "This link cannot be used: it may have been used already or have expired."
        : "This form is not taking answers just now.";
  return <FieldError>{words}</FieldError>;
}

/**
 * A form by its address (`slug`), or by a personal link's token (`link`, read once from the page's
 * address with `takeLinkToken` and kept in memory). `via` says where it is: the business's website
 * (`site`, the default) or its app. `Turnstile`: the app's widget, for a visitor on a public form.
 * `within`: it is part of a page with a heading of its own, so its title is a smaller one.
 */
export function FormBlock({
  forms,
  slug,
  link,
  via = "site",
  Turnstile,
  within,
  onSent,
}: {
  forms: Pick<FormsHooks, "useForm" | "useAnswer">;
  slug?: string;
  link?: string;
  via?: "site" | "app";
  Turnstile?: TurnstileWidget;
  within?: boolean;
  onSent?: () => void;
}) {
  const opened = forms.useForm(link ? { link } : slug ? { slug } : null);
  const filler = forms.useAnswer(opened.data, { via, ...(link ? { link } : {}) });
  if (!opened.data) return <NotOpen error={opened.error} link={Boolean(link)} />;
  return (
    <Opened
      form={opened.data}
      filler={filler}
      Turnstile={link ? undefined : Turnstile}
      within={within}
      onSent={onSent}
    />
  );
}

/**
 * A signed-in member's own personal link (or a child's they are a guardian of), opened from Needs
 * your attention by the link's id. Answered once; the item goes from Needs your attention once sent.
 */
export function LinkedFormBlock({
  forms,
  linkId,
  onSent,
}: {
  forms: Pick<FormsHooks, "useLinkedForm" | "useAnswerLinked">;
  linkId: string;
  onSent?: () => void;
}) {
  const opened = forms.useLinkedForm(linkId);
  const filler = forms.useAnswerLinked(opened.data, linkId);
  if (!opened.data) return <NotOpen error={opened.error} link />;
  return <Opened form={opened.data} filler={filler} onSent={onSent} />;
}
