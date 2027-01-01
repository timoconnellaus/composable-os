// A message about a change (stage 188, ADRs 2480 to 2482; agreed mock-up:
// .kim/mockups/gym/community/gym-screens.html, "Tell members"): what's changing, who hears, the
// words, how and when, with what one person gets beside it. For a new price the host works out who
// it is for, the soonest day and each person's own first payment (`notice.check`), and it can only
// be sent once an admin has turned that on. Kind: an editor, standard, as its form is one column.
import { momentAt } from "@composable-os/client";
import { Alert, AlertDescription, AlertTitle } from "@composable-os/ui/components/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@composable-os/ui/components/alert-dialog";
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@composable-os/ui/components/card";
import { Checkbox } from "@composable-os/ui/components/checkbox";
import { Field, FieldError, FieldLabel } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { MessageWriter } from "@composable-os/ui/components/message-writer";
import { SelectItem } from "@composable-os/ui/components/select";
import { SettingChoice, SettingLine } from "@composable-os/ui/components/setting-sentence";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { TriangleAlertIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { ErrorState } from "#/components/empty-state";
import { PageLayout, SaveBar } from "#/components/layout/page-layout";
import { NoticePeopleDialog } from "#/components/notices/people-dialog";
import { NoticePreview } from "#/components/notices/preview";
import {
  CHANNELS,
  type Channel,
  dayWords,
  type NoticeChecked,
  type NoticeDraft,
  type NoticeOptions,
  peopleWords,
  priceKey,
  priceLabel,
  ruleWords,
  startWords,
  tellTitle,
  WHAT,
  type What,
} from "#/components/notices/words";
import { type PickedRecord, RecordSearch } from "#/components/record-picker";
import { useBusinessPlace } from "#/lib/business-place";
import { formatDateTime } from "#/lib/format";
import { formatMoney, fromMajorInput } from "#/lib/money";
import { opensWith, read } from "#/lib/page-reads";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";
import { useDebounced } from "#/lib/use-debounced";

export const Route = createFileRoute("/_app/tell/new")({
  staticData: { pageWidth: "standard", skeleton: "form" },
  loader: (page) => opensWith(page, [read("notice.options", {})]),
  component: NewNoticePage,
});

const BACK = () => ({ to: "/tell", label: tellTitle() }) as const;

function NewNoticePage() {
  const options = useOp("notice.options", {});
  if (!options.data) {
    return (
      <PageLayout title="New message" back={BACK()}>
        {options.isError ? (
          <ErrorState
            title="Could not load who you can tell"
            error={options.error}
            onRetry={() => void options.refetch()}
          />
        ) : (
          <Skeleton className="h-72" />
        )}
      </PageLayout>
    );
  }
  return <Writer options={options.data} />;
}

type Who = "everyone" | "plan" | "location" | "booked" | "people";

interface Form {
  what: What | null;
  price: string;
  to: string;
  joinedMonths: number;
  rule: string;
  ruleValue: string;
  startsOn: string;
  who: Who;
  plan: string;
  location: string;
  booked: string;
  people: PickedRecord[];
  /** What staff typed; null: the words it starts from. */
  title: string | null;
  words: string | null;
  channels: Channel[];
  later: boolean;
  day: string;
  time: string;
}

/** The parts of the form that Send goes to when something is missing. */
const AT = {
  price: "notice-price",
  to: "notice-to",
  rule: "notice-rule",
  start: "notice-start",
  who: "notice-who",
  title: "notice-title",
  words: "notice-words",
  how: "notice-how",
} as const;
type At = (typeof AT)[keyof typeof AT];

/** Puts the person in the part, or in the first control it holds. */
function goTo(at: At) {
  const part = document.getElementById(at);
  const control = part?.matches("input, textarea, button")
    ? part
    : part?.querySelector<HTMLElement>("input:enabled, textarea:enabled, button:enabled");
  control?.scrollIntoView({ block: "center" });
  control?.focus();
}

/** The form as the host takes it, or what is still missing and where it goes. */
function draftOf(
  f: Form,
  options: NoticeOptions,
  start: { title: string; words: string },
  zone: string | null,
): { draft: NoticeDraft } | { missing: string; at: At } {
  if (!f.what) return { missing: "Pick what's changing", at: AT.price };
  const price = options.prices.find((p) => priceKey(p) === f.price);
  const rule = options.rules.find((r) => `${r.extension}.${r.setting}` === f.rule);
  const to = price ? fromMajorInput(f.to, price.currency) : null;
  if (f.what === "price") {
    if (!price) return { missing: "Pick the price that changes", at: AT.price };
    if (!to) return { missing: "Type the new price", at: AT.to };
    if (!f.startsOn) return { missing: "Pick the day it starts", at: AT.start };
  }
  const value = Number(f.ruleValue);
  if (f.what === "rules" && rule) {
    if (!f.ruleValue.trim() || !Number.isInteger(value))
      return { missing: "Type the new rule", at: AT.rule };
    if (!f.startsOn) return { missing: "Pick the day it starts", at: AT.start };
  }
  const klass = options.classes.find((c) => `${c.object}/${c.id}` === f.booked);
  const who = f.what === "class" ? "booked" : f.who;
  const audience =
    f.what === "price"
      ? null
      : who === "everyone"
        ? ({ kind: "everyone" } as const)
        : who === "plan" && f.plan
          ? ({ kind: "plan", plan: f.plan } as const)
          : who === "location" && f.location
            ? ({ kind: "location", location: f.location } as const)
            : who === "booked" && klass
              ? ({ kind: "booked", object: klass.object, id: klass.id } as const)
              : who === "people" && f.people.length
                ? ({ kind: "people", people: f.people.map((p) => p.id) } as const)
                : undefined;
  if (audience === undefined) {
    return { missing: who === "booked" ? "Pick the class" : "Pick who hears", at: AT.who };
  }
  const title = (f.title ?? start.title).trim();
  const words = (f.words ?? start.words).trim();
  if (!title) return { missing: "Give it a title", at: AT.title };
  if (!words && f.what !== "price") return { missing: "Write what's changing", at: AT.words };
  if (words.includes("{starts on}") && !f.startsOn)
    return { missing: "Pick the day it starts", at: AT.start };
  const [hour = 9, minute = 0] = f.time.split(":").map(Number);
  return {
    draft: {
      what: f.what,
      title,
      words,
      startsOn: f.startsOn || null,
      audience,
      price:
        f.what === "price" && price && to
          ? { price: price.price, location: price.location, to, joinedMonths: f.joinedMonths }
          : null,
      rule:
        f.what === "rules" && rule
          ? { extension: rule.extension, setting: rule.setting, value }
          : null,
      sendAt: f.later && f.day && zone ? momentAt(f.day, hour, minute, zone) : null,
    },
  };
}

function Writer({ options }: { options: NoticeOptions }) {
  const navigate = useNavigate();
  const { zone } = useBusinessPlace();
  const { settings, ready } = options;
  const [form, setForm] = useState<Form>({
    what: null,
    price: options.prices[0] ? priceKey(options.prices[0]) : "",
    to: "",
    joinedMonths: 0,
    rule: "",
    ruleValue: "",
    startsOn: "",
    who: "everyone",
    plan: options.plans[0]?.id ?? "",
    location: options.locations[0]?.id ?? "",
    booked: "",
    people: [],
    title: null,
    words: null,
    channels: CHANNELS.map((c) => c.value).filter((c) => c !== "text" && ready[c]),
    later: false,
    day: options.today,
    time: "09:00",
  });
  const set = (change: Partial<Form>) => setForm((now) => ({ ...now, ...change }));
  const [asking, setAsking] = useState(false);
  const [listing, setListing] = useState(false);

  const rule = options.rules.find((r) => `${r.extension}.${r.setting}` === form.rule) ?? null;
  const klass = options.classes.find((c) => `${c.object}/${c.id}` === form.booked) ?? null;
  const start = startWords(form.what ?? "other", {
    rule:
      rule && form.ruleValue.trim()
        ? { name: rule.name, now: ruleWords(rule, Number(form.ruleValue) || 0) }
        : null,
    class: klass ? { title: klass.title, when: formatDateTime(klass.startsAt, zone) } : null,
  });
  const answer = draftOf(form, options, start, zone);
  const draft = "draft" in answer ? answer.draft : null;
  const settled = useDebounced(JSON.stringify(draft), 350);
  const asked = JSON.parse(settled) as NoticeDraft | null;
  const check = useOp("notice.check", asked ?? ({} as NoticeDraft), {
    enabled: asked !== null,
    placeholderData: (before) => before,
    retry: false,
  });
  const checked = draft && check.data && !check.isError ? check.data : null;
  const send = useOpMutation("notice.send", { invalidates: ["notice.", "subscription."] });
  const test = useOpMutation("notice.test");
  const isPrice = form.what === "price";
  const off = isPrice && !settings.riseOn;
  // A price is always in writing: the host sends the email whatever is ticked.
  const channels = CHANNELS.map((c) => c.value).filter(
    (c) => form.channels.includes(c) || (isPrice && c === "email"),
  );
  const price = options.prices.find((p) => priceKey(p) === form.price);
  const count = checked?.count ?? 0;
  const nobody = isPrice ? AT.to : AT.who;
  const problem: { missing: string; at: At } | null =
    "missing" in answer
      ? answer
      : check.isError
        ? { missing: errorMessage(check.error), at: nobody }
        : checked?.tooSoon && checked.soonest
          ? { missing: `The soonest it can start is ${dayWords(checked.soonest)}`, at: AT.start }
          : checked && count === 0 && !checked.later.length
            ? { missing: "Nobody would hear this", at: nobody }
            : channels.length === 0
              ? { missing: "Pick how it goes", at: AT.how }
              : null;
  // The host hasn't answered yet for what is on the screen.
  const checking = !checked || settled !== JSON.stringify(draft);

  return (
    <PageLayout
      title="New message"
      back={BACK()}
      footer={
        form.what ? (
          <SaveBar dirty message={off ? "New prices are switched off" : (problem?.missing ?? "")}>
            <Button variant="outline" onClick={() => void navigate({ to: "/tell" })}>
              Cancel
            </Button>
            <Button
              disabled={off || (!problem && checking)}
              onClick={() => (problem ? goTo(problem.at) : setAsking(true))}
            >
              {checked ? `Send to ${peopleWords(count)}` : "Send"}
            </Button>
          </SaveBar>
        ) : null
      }
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <div className="grid gap-4">
          <section className="grid gap-2">
            <h2 id="notice-what" className="text-sm font-medium">
              What's changing?
            </h2>
            <ToggleGroup
              type="single"
              variant="outline"
              spacing={2}
              className="flex-wrap"
              aria-labelledby="notice-what"
              value={form.what ?? ""}
              onValueChange={(what) => {
                if (what) set({ what: what as What, title: null, words: null });
              }}
            >
              {WHAT.filter(
                (w) =>
                  (w.value !== "price" || options.prices.length > 0) &&
                  (w.value !== "class" || options.classes.length > 0),
              ).map((w) => (
                <ToggleGroupItem key={w.value} value={w.value} className="max-sm:h-11">
                  {w.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </section>
          {form.what && (
            <>
              {off && (
                <Alert>
                  <TriangleAlertIcon aria-hidden="true" />
                  <AlertTitle>New prices are switched off</AlertTitle>
                  <AlertDescription>
                    <p>
                      You can see who it would reach and what it would say. To send it, an admin
                      turns it on in{" "}
                      <Link to="/settings/notices" className="underline">
                        Settings
                      </Link>
                      . Ask a lawyer first.
                    </p>
                  </AlertDescription>
                </Alert>
              )}
              {isPrice && <PriceCard form={form} set={set} options={options} checked={checked} />}
              {form.what === "rules" && (
                <RuleCard form={form} set={set} options={options} today={options.today} />
              )}
              {!isPrice && (
                <WhoCard
                  form={form}
                  set={set}
                  options={options}
                  checked={checked}
                  zone={zone}
                  onList={() => setListing(true)}
                />
              )}
              {/* Always there, so that nothing moves while the price is typed. */}
              {isPrice && (
                <RiseWho
                  checked={checked}
                  joining={
                    price && form.startsOn
                      ? `People who join before ${dayWords(form.startsOn)} pay ${formatMoney(price.amount, price.currency)} and keep it.`
                      : null
                  }
                  onList={() => setListing(true)}
                />
              )}
              <Card>
                <CardHeader>
                  <CardTitle>The message</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-4">
                  {!isPrice && form.what !== "rules" && form.what !== "class" && (
                    <StartsOn form={form} set={set} min={options.today} />
                  )}
                  <div className="grid gap-2">
                    <FieldLabel htmlFor={AT.title}>Title</FieldLabel>
                    <Input
                      id={AT.title}
                      maxLength={60}
                      value={form.title ?? start.title}
                      onChange={(event) => set({ title: event.target.value })}
                    />
                  </div>
                  <div className="grid gap-2">
                    <FieldLabel htmlFor={AT.words}>Message</FieldLabel>
                    <MessageWriter
                      alone
                      fieldId={AT.words}
                      label="Message"
                      value={form.words ?? start.words}
                      onValueChange={(words) => set({ words: words.slice(0, 2000) })}
                      details={[
                        { key: "first name" },
                        { key: "business name" },
                        ...(form.startsOn
                          ? [{ key: "starts on", value: dayWords(form.startsOn) }]
                          : []),
                      ]}
                    />
                    <p className="text-sm text-muted-foreground">
                      {isPrice
                        ? "Their price, their first payment at the new one and the day they can leave by are added after your words."
                        : "Keep offers out of it. People who turned off your news and offers get this too."}
                    </p>
                  </div>
                </CardContent>
              </Card>
              <HowCard form={form} set={set} options={options} channels={channels} />
            </>
          )}
        </div>
        {form.what && (
          <div className="grid gap-3">
            <NoticePreview message={checked?.message ?? null} text={channels.includes("text")} />
            {draft && ready.email && (
              <Button
                variant="outline"
                disabled={test.isPending}
                onClick={() =>
                  test.mutate(draft, {
                    onSuccess: ({ to }) => {
                      toast.success(`Test sent to ${to}`);
                    },
                    onError: (error) => {
                      toast.error(errorMessage(error));
                    },
                  })
                }
              >
                Email yourself a test
              </Button>
            )}
          </div>
        )}
      </div>
      {listing && checked && (
        <NoticePeopleDialog checked={checked} onClose={() => setListing(false)} />
      )}
      {draft && checked && (
        <AlertDialog open={asking} onOpenChange={setAsking}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{`Send this to ${peopleWords(count)}?`}</AlertDialogTitle>
              <AlertDialogDescription>
                {[
                  `They get it by ${CHANNELS.filter((c) => channels.includes(c.value))
                    .map((c) => c.label.toLowerCase())
                    .join(
                      " and ",
                    )} ${draft.sendAt ? `on ${formatDateTime(draft.sendAt, zone)}` : "now"}.`,
                  isPrice && draft.startsOn
                    ? `Each person's payment changes by itself from ${dayWords(draft.startsOn)}, once they've been told.`
                    : null,
                  draft.rule && draft.startsOn
                    ? `The rule changes by itself on ${dayWords(draft.startsOn)}.`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" ")}
              </AlertDialogDescription>
            </AlertDialogHeader>
            {send.isError && <FieldError>{errorMessage(send.error)}</FieldError>}
            <AlertDialogFooter>
              <AlertDialogCancel>Not yet</AlertDialogCancel>
              <AlertDialogAction
                disabled={send.isPending}
                onClick={(event) => {
                  event.preventDefault();
                  send.mutate(
                    { ...draft, channels },
                    {
                      onSuccess: ({ id, state }) => {
                        toast.success(state === "sent" ? "On its way" : "Planned");
                        void navigate({ to: "/tell/$id", params: { id } });
                      },
                    },
                  );
                }}
              >
                {send.isPending ? "Sending…" : draft.sendAt ? "Plan it" : "Send"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </PageLayout>
  );
}

interface PartProps {
  form: Form;
  set: (change: Partial<Form>) => void;
  options: NoticeOptions;
}

const JOINED = [0, 3, 6, 12];

/** The price, the new amount and its day, as sentences. */
function PriceCard({ form, set, options, checked }: PartProps & { checked: NoticeChecked | null }) {
  const { settings, prices, locations } = options;
  const price = prices.find((p) => priceKey(p) === form.price);
  const bad = form.to.trim() !== "" && price && !fromMajorInput(form.to, price.currency);
  return (
    <Card>
      <CardContent className="grid gap-3" id={AT.price} data-cos="part:notice.price">
        <SettingLine>
          <SettingChoice
            value={form.price}
            onValueChange={(v) => set({ price: v })}
            shown={price ? priceLabel(price, locations) : "a price"}
            aria-label="The price that changes"
          >
            {prices.map((p) => (
              <SelectItem key={priceKey(p)} value={priceKey(p)}>
                {priceLabel(p, locations)}
              </SelectItem>
            ))}
          </SettingChoice>
          <span>goes to</span>
          <Input
            className="h-8 w-28 max-sm:h-11"
            id={AT.to}
            inputMode="decimal"
            autoComplete="off"
            aria-label={`New price${price ? ` in ${price.currency}` : ""}`}
            aria-invalid={bad ? true : undefined}
            placeholder={price ? formatMoney(price.amount, price.currency) : undefined}
            value={form.to}
            onChange={(event) => set({ to: event.target.value.replace(/[^\d.]/g, "") })}
          />
        </SettingLine>
        <SettingLine
          says={`Your notice for a new price is ${settings.noticeDays} days.${
            checked?.soonest ? ` The soonest it can start is ${dayWords(checked.soonest)}.` : ""
          }`}
        >
          <span id="notice-from">From</span>
          <Input
            type="date"
            className="h-8 w-40 max-sm:h-11"
            id={AT.start}
            aria-label="The first day of the new price"
            aria-invalid={checked?.tooSoon ? true : undefined}
            min={checked?.soonest ?? options.today}
            value={form.startsOn}
            onChange={(event) => set({ startsOn: event.target.value })}
          />
          <span>at each person's next payment</span>
        </SettingLine>
        <SettingLine>
          <span>Leave out</span>
          <SettingChoice
            value={String(form.joinedMonths)}
            onValueChange={(v) => set({ joinedMonths: Number(v) })}
            aria-label="Who to leave out"
          >
            {JOINED.map((n) => (
              <SelectItem key={n} value={String(n)}>
                {n ? `anyone who joined in the last ${n} months` : "nobody else"}
              </SelectItem>
            ))}
          </SettingChoice>
        </SettingLine>
      </CardContent>
    </Card>
  );
}

/** Who a new price reaches now, later and not at all, with the names a press away. */
function RiseWho({
  checked,
  joining,
  onList,
}: {
  checked: NoticeChecked | null;
  /** What somebody who joins before its day pays: they are not told. */
  joining: string | null;
  onList: () => void;
}) {
  if (!checked) {
    return (
      <Card data-cos="part:notice.who">
        <CardHeader>
          <CardTitle>Who hears</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Type the new price and its first day to see who hears.
        </CardContent>
      </Card>
    );
  }
  const contracts = checked.later.filter((p) => p.reason === "contract").length;
  const waiting = checked.later.length - contracts;
  const lines = [
    contracts
      ? `${peopleWords(contracts)} in a contract keep their price until it ends, and are told then.`
      : null,
    waiting
      ? `${peopleWords(waiting)} have a change or a pause under way, and are told after it.`
      : null,
    checked.leftOut.length
      ? `${peopleWords(checked.leftOut.length)} keep the price they pay.`
      : null,
    joining,
  ].filter(Boolean);
  return (
    <Card data-cos="part:notice.who">
      <CardHeader>
        <CardTitle>Who hears</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-wrap items-start justify-between gap-3 text-sm">
        <div className="grid gap-1">
          <p>{`${peopleWords(checked.count)} on this price`}</p>
          {lines.map((line) => (
            <p key={line} className="text-muted-foreground">
              {line}
            </p>
          ))}
        </div>
        <Button variant="outline" size="sm" className="max-sm:h-11" onClick={onList}>
          See who
        </Button>
      </CardContent>
    </Card>
  );
}

const NO_RULE = "none";

/** A booking rule that changes on the day, or only the words. */
function RuleCard({ form, set, options, today }: PartProps & { today: string }) {
  const rule = options.rules.find((r) => `${r.extension}.${r.setting}` === form.rule);
  return (
    <Card>
      <CardContent className="grid gap-3" data-cos="part:notice.rule">
        {options.rules.length > 0 && (
          <SettingLine
            says={
              rule
                ? "It changes by itself on that day. Bookings made before then keep the old rule."
                : "Pick one of your booking rules to have it change by itself on the day."
            }
          >
            <span>Change</span>
            <SettingChoice
              value={form.rule || NO_RULE}
              onValueChange={(v) =>
                set({ rule: v === NO_RULE ? "" : v, ruleValue: "", title: null, words: null })
              }
              aria-label="The rule that changes"
            >
              <SelectItem value={NO_RULE}>nothing, only tell them</SelectItem>
              {options.rules.map((r) => (
                <SelectItem
                  key={`${r.extension}.${r.setting}`}
                  value={`${r.extension}.${r.setting}`}
                >
                  {`${r.name}, ${ruleWords(r, r.value)} now`}
                </SelectItem>
              ))}
            </SettingChoice>
            {rule && (
              <>
                <span>to</span>
                <Input
                  className="h-8 w-20 max-sm:h-11"
                  id={AT.rule}
                  inputMode="numeric"
                  aria-label={`The new ${rule.name}, in ${rule.as}`}
                  value={form.ruleValue}
                  onChange={(event) => set({ ruleValue: event.target.value.replace(/\D/g, "") })}
                />
                <span>{rule.as}</span>
              </>
            )}
          </SettingLine>
        )}
        <StartsOn form={form} set={set} min={today} />
      </CardContent>
    </Card>
  );
}

function StartsOn({ form, set, min }: Omit<PartProps, "options"> & { min: string }) {
  return (
    <SettingLine>
      <span>Starts on</span>
      <Input
        type="date"
        className="h-8 w-40 max-sm:h-11"
        id={AT.start}
        aria-label="Starts on"
        min={min}
        value={form.startsOn}
        onChange={(event) => set({ startsOn: event.target.value })}
      />
    </SettingLine>
  );
}

/** Who hears, and how many that is. */
function WhoCard({
  form,
  set,
  options,
  checked,
  zone,
  onList,
}: PartProps & { checked: NoticeChecked | null; zone: string | null; onList: () => void }) {
  const { plans, locations, classes } = options;
  const choices: { value: Who; label: string; shown: boolean }[] = [
    { value: "everyone", label: "everyone", shown: true },
    { value: "plan", label: "people on a plan", shown: plans.length > 0 },
    { value: "location", label: "people at a location", shown: locations.length > 1 },
    { value: "booked", label: "people booked in a class", shown: classes.length > 0 },
    { value: "people", label: "people you pick", shown: true },
  ];
  const who = form.what === "class" ? "booked" : form.who;
  const second =
    who === "plan"
      ? { label: "The plan", value: form.plan, on: (plan: string) => set({ plan }) }
      : who === "location"
        ? {
            label: "The location",
            value: form.location,
            on: (location: string) => set({ location }),
          }
        : who === "booked"
          ? { label: "The class", value: form.booked, on: (booked: string) => set({ booked }) }
          : null;
  const seconds =
    who === "plan"
      ? plans.map((p) => ({ value: p.id, label: p.title }))
      : who === "location"
        ? locations.map((l) => ({ value: l.id, label: l.name }))
        : classes.map((c) => ({
            value: `${c.object}/${c.id}`,
            label: `${c.title}, ${formatDateTime(c.startsAt, zone)}`,
          }));
  return (
    <Card data-cos="part:notice.who">
      <CardHeader>
        <CardTitle>Who hears</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <SettingLine>
          <span>Tell</span>
          {form.what === "class" ? (
            <span>people booked in</span>
          ) : (
            <SettingChoice
              value={form.who}
              onValueChange={(v) => set({ who: v as Who })}
              aria-label="Who hears"
            >
              {choices
                .filter((c) => c.shown)
                .map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {c.label}
                  </SelectItem>
                ))}
            </SettingChoice>
          )}
          {second && (
            <span id={AT.who} className="contents">
              <SettingChoice
                value={second.value}
                onValueChange={second.on}
                shown={seconds.find((s) => s.value === second.value)?.label ?? "pick one"}
                aria-label={second.label}
              >
                {seconds.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label}
                  </SelectItem>
                ))}
              </SettingChoice>
            </span>
          )}
        </SettingLine>
        {who === "people" && (
          <div className="grid gap-2" id={AT.who}>
            {form.people.length > 0 && (
              <ul className="flex flex-wrap gap-2" aria-label="People picked">
                {form.people.map((p) => (
                  <li key={p.id}>
                    <Badge variant="secondary" className="gap-1 pr-1">
                      {p.title}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-6 max-sm:size-11"
                        aria-label={`Take out ${p.title}`}
                        onClick={() => set({ people: form.people.filter((q) => q.id !== p.id) })}
                      >
                        <XIcon aria-hidden="true" />
                      </Button>
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
            <RecordSearch
              object="person"
              label="Find someone"
              placeholder="Find someone"
              exclude={form.people.map((p) => p.id)}
              onSelect={(p) => set({ people: [...form.people, p] })}
            />
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <span>
            {checked ? peopleWords(checked.count) : "Pick who to see how many"}
            {checked && checked.leftOut.length > 0 && (
              <span className="block text-muted-foreground">
                {`${peopleWords(checked.leftOut.length)} can't be told`}
              </span>
            )}
          </span>
          <Button
            variant="outline"
            size="sm"
            className="max-sm:h-11"
            disabled={!checked || checked.count + checked.leftOut.length === 0}
            onClick={onList}
          >
            See who
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">
          A child's message goes to their parent or guardian.
        </p>
      </CardContent>
    </Card>
  );
}

/** How it goes, and when. */
function HowCard({ form, set, options, channels }: PartProps & { channels: Channel[] }) {
  const { ready, today } = options;
  return (
    <Card>
      <CardHeader>
        <CardTitle>How and when</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <fieldset id={AT.how} className="flex flex-wrap gap-x-6 gap-y-2">
          <legend className="sr-only">How it goes</legend>
          {CHANNELS.map((c) => {
            const always = form.what === "price" && c.value === "email";
            return (
              <Field key={c.value} orientation="horizontal" className="w-auto">
                <Checkbox
                  id={`notice-${c.value}`}
                  checked={channels.includes(c.value)}
                  disabled={always || !ready[c.value]}
                  onCheckedChange={(on) =>
                    set({
                      channels: on
                        ? [...form.channels, c.value]
                        : form.channels.filter((x) => x !== c.value),
                    })
                  }
                />
                <FieldLabel htmlFor={`notice-${c.value}`} className="font-normal">
                  {ready[c.value] ? c.label : `${c.label} (not set up)`}
                </FieldLabel>
              </Field>
            );
          })}
        </fieldset>
        {form.what === "price" && (
          <p className="text-sm text-muted-foreground">
            A new price always goes by email, so they have it in writing.
          </p>
        )}
        <SettingLine says="Alerts and texts wait for the end of your quiet hours.">
          <span>Send it</span>
          <SettingChoice
            value={form.later ? "later" : "now"}
            onValueChange={(v) => set({ later: v === "later" })}
            aria-label="When to send it"
          >
            <SelectItem value="now">now</SelectItem>
            <SelectItem value="later">later</SelectItem>
          </SettingChoice>
          {form.later && (
            <>
              <span>on</span>
              <Input
                type="date"
                className="h-8 w-40 max-sm:h-11"
                aria-label="The day it goes"
                min={today}
                value={form.day}
                onChange={(event) => set({ day: event.target.value })}
              />
              <span>at</span>
              <Input
                type="time"
                className="h-8 w-28 max-sm:h-11"
                aria-label="The time it goes"
                value={form.time}
                onChange={(event) => set({ time: event.target.value })}
              />
            </>
          )}
        </SettingLine>
      </CardContent>
    </Card>
  );
}
