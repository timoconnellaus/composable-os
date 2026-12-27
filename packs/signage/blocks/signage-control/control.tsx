// Screens (stage 83 step 5): the business's screens on the wall and what each shows, to change from
// the admin. A day's-work screen: each screen with what it shows now and who put it there, a button
// for each view, the running timer's controls, a class program's pages, a message to put up, and
// each screen's settings (its home view, its quiet hours, how long each slide shows). An admin
// pairs a new TV here by the code it shows. Everything here is core's screen operations (held to
// screens:control; pairing to an admin); what a screen may show is the host's.
import { formatClock, formatDay } from "@composable-os/client";
import {
  computeTimer,
  configOf,
  hostClock,
  type ScreenRow,
  type SignageHooks,
  setByLabel,
  setTimer,
  TIMER_DEFAULTS,
  type TimerArgs,
  timerStop,
  timerTitle,
  timerToggle,
  type ViewSummary,
} from "@composable-os/pack-signage/client";
import { type FormEvent, useMemo, useState } from "react";
import { Badge } from "../ui-badge/badge.tsx";
import { Button } from "../ui-button/button.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "../ui-card/card.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldDescription, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";

export type ControlHooks = Pick<SignageHooks, "useScreens" | "useShow" | "useConfigure"> &
  Partial<Pick<SignageHooks, "usePair">>;

const MESSAGE = "signage.message";
const TIMER = "signage.timer";
const MENU = "signage.home";
/** Seen within this long: the screen is on. */
const ON_MS = 3 * 60_000;

/** The arguments a view opens with from here (the host checks them against its read). */
function argsFor(view: string): Record<string, unknown> {
  if (view === TIMER) return setTimer(TIMER_DEFAULTS) as Record<string, unknown>;
  return {};
}

const errorText = (error: unknown) =>
  (error as { message?: string } | null)?.message ?? "That did not go through. Try again.";

export function ScreenControl({ signage }: { signage: ControlHooks }) {
  const screens = signage.useScreens();
  const data = screens.data;
  const now = Date.now();
  // The host's time, from its last answer: a timer is started and paused by it, as a screen's is.
  const hostNow = data?.now;
  const hostAt = useMemo(() => hostClock(hostNow, Date.now()), [hostNow]);
  const clock = () => hostAt(Date.now());
  const on =
    data?.screens.filter((s) => s.lastSeenAt && now - Date.parse(s.lastSeenAt) < ON_MS) ?? [];
  return (
    <section className="grid gap-4" aria-label="Screens">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">Screens</h2>
          {data ? (
            <p className="text-sm text-muted-foreground">
              {data.screens.length === 1 ? "1 screen" : `${data.screens.length} screens`},{" "}
              {on.length} on now
            </p>
          ) : null}
        </div>
      </header>
      {screens.isPending ? <PageSkeleton inPage shape="cards" label="the screens" /> : null}
      {screens.error ? <FieldError>{errorText(screens.error)}</FieldError> : null}
      {data && !data.screens.length ? (
        <EmptyState
          title="No screens yet"
          description="Open /screen on the TV's browser at your desk address, then type the code it shows."
        />
      ) : null}
      <div className="grid gap-4 lg:grid-cols-2">
        {data?.screens.map((screen) => (
          <ScreenCard
            key={screen.id}
            screen={screen}
            views={data.views}
            signage={signage}
            clock={clock}
          />
        ))}
      </div>
      {signage.usePair ? <PairForm usePair={signage.usePair} /> : null}
    </section>
  );
}

function ScreenCard({
  screen,
  views,
  signage,
  clock,
}: {
  screen: ScreenRow;
  views: ViewSummary[];
  signage: ControlHooks;
  /** The host's time now, in milliseconds. */
  clock: () => number;
}) {
  const show = signage.useShow();
  const [error, setError] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  const [settings, setSettings] = useState(false);
  const put = (view: string, args: Record<string, unknown>) => {
    setError(null);
    show.mutateAsync({ deviceId: screen.id, view, args }).catch((e) => setError(errorText(e)));
  };
  const showing = screen.showing;
  const over = screen.over ?? null;
  const putOver = (args: Record<string, unknown> | null) => {
    setError(null);
    show
      .mutateAsync({ deviceId: screen.id, over: args ? { view: TIMER, args } : null })
      .catch((e) => setError(errorText(e)));
  };
  const seen = screen.lastSeenAt ? Date.now() - Date.parse(screen.lastSeenAt) < ON_MS : false;
  const ordered = [...views].sort((a, b) => Number(b.key === MENU) - Number(a.key === MENU));
  return (
    <Card data-screen-id={screen.id}>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          {screen.name}
          {!screen.paired ? (
            <Badge variant="outline">Waiting to pair</Badge>
          ) : seen ? (
            <Badge>On</Badge>
          ) : (
            <Badge variant="secondary">
              {screen.lastSeenAt
                ? `Last seen ${formatDay(screen.lastSeenAt)} ${formatClock(screen.lastSeenAt)}`
                : "Not seen yet"}
            </Badge>
          )}
        </CardTitle>
        <p className="text-sm">
          {showing ? (
            <>
              Showing <strong>{showing.label}</strong>
              <span className="text-muted-foreground">
                {" "}
                · {setByLabel(showing)} at {formatClock(showing.setAt)}
              </span>
            </>
          ) : (
            <span className="text-muted-foreground">Showing nothing</span>
          )}
        </p>
      </CardHeader>
      <CardContent className="grid gap-4">
        <ToggleGroup
          type="single"
          variant="outline"
          spacing={2}
          className="flex-wrap"
          aria-label={`What ${screen.name} shows`}
          value={showing?.view ?? ""}
          onValueChange={(view) => {
            // Pressing what shows already shows it again (a timer set again, the menu again).
            const chosen = view || showing?.view;
            if (!chosen || show.isPending) return;
            if (chosen === MESSAGE) setWriting(true);
            else put(chosen, argsFor(chosen));
          }}
        >
          {ordered.map((view) => (
            <ToggleGroupItem key={view.key} value={view.key} size="touch">
              {view.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {showing?.view === TIMER ? (
          <TimerControls
            args={showing.args as TimerArgs}
            put={(args) => put(TIMER, args)}
            clock={clock}
          />
        ) : null}
        {over?.view === TIMER ? (
          <div className="grid gap-2">
            <p className="text-sm">
              Timer running over it: <strong>{timerTitle(configOf(over.args))}</strong>
            </p>
            <TimerControls
              args={over.args as TimerArgs}
              put={putOver}
              stop={() => putOver(null)}
              clock={clock}
            />
          </div>
        ) : null}
        {showing && typeof showing.args.page === "number" && showing.args.classTypeId ? (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={showing.args.page === 0}
              onClick={() =>
                put(showing.view, { ...showing.args, page: (showing.args.page as number) - 1 })
              }
            >
              Previous block
            </Button>
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={() =>
                put(showing.view, { ...showing.args, page: (showing.args.page as number) + 1 })
              }
            >
              Next block
            </Button>
            <span className="text-sm text-muted-foreground">
              Page {(showing.args.page as number) + 1}
            </span>
          </div>
        ) : null}
        {writing ? (
          <MessageForm
            initial={showing?.view === MESSAGE ? showing.args : null}
            onCancel={() => setWriting(false)}
            onShow={(args) => {
              put(MESSAGE, args);
              setWriting(false);
            }}
          />
        ) : null}
        {error ? <FieldError>{error}</FieldError> : null}
        <div>
          <Button
            type="button"
            variant="link"
            size="inline"
            aria-expanded={settings}
            onClick={() => setSettings(!settings)}
          >
            {settings ? "Hide settings" : "Settings"}
          </Button>
          {settings ? (
            <SettingsForm screen={screen} views={views} useConfigure={signage.useConfigure} />
          ) : (
            <p className="text-sm text-muted-foreground">
              Home: {screen.settings.home?.label ?? "Menu"} · Quiet{" "}
              {screen.settings.idle
                ? `${screen.settings.idle.from} to ${screen.settings.idle.until}`
                : "never"}{" "}
              · Slides {screen.settings.intervalSeconds} s
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/** Start, pause and stop a timer on a screen (showing, or running over what it shows). */
function TimerControls({
  args,
  put,
  stop,
  clock,
}: {
  /** The host's time now, in milliseconds: what a screen counts the timer against. */
  clock: () => number;
  args: TimerArgs;
  put: (args: Record<string, unknown>) => void;
  /** Stopping one running over a view puts it away; on the screen itself, back to its setup. */
  stop?: () => void;
}) {
  const status = computeTimer(args, clock()).status;
  const at = () => new Date(clock()).toISOString();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        size="lg"
        onClick={() => put(timerToggle(args, at()) as Record<string, unknown>)}
      >
        {status === "running" || status === "leadin"
          ? "Pause"
          : status === "paused"
            ? "Carry on"
            : "Start"}
      </Button>
      {status !== "ready" ? (
        <Button
          type="button"
          size="lg"
          variant="outline"
          onClick={() => (stop ? stop() : put(timerStop(args) as Record<string, unknown>))}
        >
          Stop
        </Button>
      ) : null}
    </div>
  );
}

function MessageForm({
  initial,
  onShow,
  onCancel,
}: {
  initial: Record<string, unknown> | null;
  onShow: (args: Record<string, unknown>) => void;
  onCancel: () => void;
}) {
  const [headline, setHeadline] = useState(String(initial?.headline ?? ""));
  const [sub, setSub] = useState(String(initial?.sub ?? ""));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!headline.trim()) return;
    onShow(
      sub.trim() ? { headline: headline.trim(), sub: sub.trim() } : { headline: headline.trim() },
    );
  };
  return (
    <Form className="grid gap-3 rounded-md border p-3" onSubmit={submit} aria-label="Message">
      <Field need="required" missing="Add a headline">
        <FieldLabel htmlFor="screen-headline">Headline</FieldLabel>
        <Input
          id="screen-headline"
          value={headline}
          maxLength={80}
          onChange={(e) => setHeadline(e.target.value)}
        />
      </Field>
      <Field need="optional">
        <FieldLabel htmlFor="screen-sub">Line under it</FieldLabel>
        <Input
          id="screen-sub"
          value={sub}
          maxLength={160}
          onChange={(e) => setSub(e.target.value)}
        />
      </Field>
      <div className="flex gap-2">
        <Button type="submit" size="lg">
          Show message
        </Button>
        <Button type="button" size="lg" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </Form>
  );
}

function SettingsForm({
  screen,
  views,
  useConfigure,
}: {
  screen: ScreenRow;
  views: ViewSummary[];
  useConfigure: ControlHooks["useConfigure"];
}) {
  const configure = useConfigure();
  const [home, setHome] = useState(screen.settings.home?.view ?? MENU);
  const [from, setFrom] = useState(screen.settings.idle?.from ?? "");
  const [until, setUntil] = useState(screen.settings.idle?.until ?? "");
  const [interval, setInterval] = useState(String(screen.settings.intervalSeconds));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const quietSame = Boolean(from) && from === until;
  const seconds = Number(interval);
  const badSeconds = !Number.isInteger(seconds) || seconds < 5 || seconds > 300;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (wrong) return document.getElementById(wrong.id)?.focus();
    setError(null);
    setSaved(false);
    const keep = screen.settings.home?.view === home ? screen.settings.home.args : argsFor(home);
    configure
      .mutateAsync({
        deviceId: screen.id,
        ...(home !== MENU ? { homeView: home, homeArgs: keep } : {}),
        ...(from && until ? { idle: { from, until } } : {}),
        intervalSeconds: seconds,
      })
      .then(() => setSaved(true))
      .catch((e) => setError(errorText(e)));
  };
  // A value that cannot be saved: Save goes to its box. A box left empty is the Form's to find.
  const wrong = quietSame
    ? { id: `until-${screen.id}`, words: "The quiet hours start and end at different times." }
    : badSeconds
      ? { id: `interval-${screen.id}`, words: "Slides show for 5 to 300 seconds." }
      : null;
  return (
    <Form className="mt-2 grid gap-3" onSubmit={submit} aria-label={`Settings for ${screen.name}`}>
      <Field>
        <FieldLabel htmlFor={`home-${screen.id}`}>Home</FieldLabel>
        <Select value={home} onValueChange={setHome}>
          <SelectTrigger id={`home-${screen.id}`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {views
              .filter((v) => v.key !== MESSAGE)
              .map((v) => (
                <SelectItem key={v.key} value={v.key}>
                  {v.key === MENU ? "Menu" : v.label}
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
        <FieldDescription>Where the remote's Back goes.</FieldDescription>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field
          {...(until
            ? { need: "required" as const, missing: "Add when it starts" }
            : { need: undefined })}
        >
          <FieldLabel htmlFor={`from-${screen.id}`}>Quiet from</FieldLabel>
          <Input
            id={`from-${screen.id}`}
            type="time"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </Field>
        <Field
          {...(from
            ? { need: "required" as const, missing: "Add when it ends" }
            : { need: undefined })}
        >
          <FieldLabel htmlFor={`until-${screen.id}`}>Quiet until</FieldLabel>
          <Input
            id={`until-${screen.id}`}
            type="time"
            value={until}
            onChange={(e) => setUntil(e.target.value)}
          />
        </Field>
      </div>
      <p className="-mt-1 text-sm text-muted-foreground">
        The screen dims to the time between these, until a key is pressed. Empty: never.
      </p>
      <Field>
        <FieldLabel htmlFor={`interval-${screen.id}`}>Seconds each slide shows</FieldLabel>
        <Input
          id={`interval-${screen.id}`}
          type="number"
          inputMode="numeric"
          min={5}
          max={300}
          value={interval}
          onChange={(e) => setInterval(e.target.value)}
        />
      </Field>
      {wrong ? <FieldError>{wrong.words}</FieldError> : null}
      {error ? <FieldError>{error}</FieldError> : null}
      <div className="flex items-center gap-3">
        <Button type="submit" size="lg" disabled={configure.isPending}>
          Save settings
        </Button>
        {saved ? <span className="text-sm text-muted-foreground">Saved</span> : null}
      </div>
    </Form>
  );
}

/** An admin pairs a TV: the code it shows, and a name for it. */
function PairForm({ usePair }: { usePair: NonNullable<ControlHooks["usePair"]> }) {
  const pair = usePair();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [paired, setPaired] = useState<string | null>(null);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    pair
      .mutateAsync({ code: code.trim().toUpperCase(), name: name.trim() })
      .then((screen) => {
        setPaired(screen.name);
        setCode("");
        setName("");
      })
      .catch((e) => setError(errorText(e)));
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>Pair a screen</CardTitle>
      </CardHeader>
      <CardContent>
        <Form
          className="grid gap-3 sm:grid-cols-[10rem_1fr_auto] sm:items-end"
          onSubmit={submit}
          aria-label="Pair a screen"
        >
          <Field need="required" missing="Enter the code on the TV">
            <FieldLabel htmlFor="pair-code">Code on the TV</FieldLabel>
            <Input
              id="pair-code"
              value={code}
              autoComplete="off"
              maxLength={6}
              className="font-mono uppercase tracking-widest"
              onChange={(e) => setCode(e.target.value)}
            />
          </Field>
          <Field need="required" missing="Add a name">
            <FieldLabel htmlFor="pair-name">Name</FieldLabel>
            <Input
              id="pair-name"
              value={name}
              maxLength={80}
              placeholder="Front room TV"
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Button type="submit" size="lg" disabled={pair.isPending}>
            Pair
          </Button>
        </Form>
        {error ? <FieldError className="mt-2">{error}</FieldError> : null}
        {paired ? (
          <p className="mt-2 text-sm">{paired} is paired: it shows its menu in a few seconds.</p>
        ) : null}
      </CardContent>
    </Card>
  );
}
