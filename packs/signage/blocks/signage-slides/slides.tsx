// Slides (stage 83 step 5): the posters the screens turn through, a library with its editor. Each
// slide is HTML for a 1920 by 1080 canvas, previewed here exactly as a screen draws it (a sandboxed
// frame that runs no script). The check runs as you type, and the host runs it again on save,
// refusing a script, an event attribute, a javascript: link, a frame or a form, and a picture from
// outside the media library, each with what to change. Pictures are the media library's
// (/api/media/<id>).
import { formatDay } from "@composable-os/client";
import {
  checkSlideHtml,
  type SignageHooks,
  type Slide,
  type SlideInput,
  slideDocument,
  slideProblemsOf,
} from "@composable-os/pack-signage/client";
import { type FormEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Badge } from "../ui-badge/badge.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldDescription, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { ItemButton } from "../ui-item/item.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { Switch } from "../ui-switch/switch.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";

export type SlideHooks = Pick<
  SignageHooks,
  "useSlides" | "useSlideCreate" | "useSlideUpdate" | "useSlideRemove"
>;

type Filter = "all" | "on" | "off" | "problem";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "on", label: "On the screens" },
  { key: "off", label: "Off" },
  { key: "problem", label: "Needs a change" },
];

const STARTER = `<div style="display:flex;flex-direction:column;justify-content:center;height:100%;padding:120px;background:#111">
  <h1 style="margin:0;font:800 140px/1 system-ui">Headline</h1>
  <p style="margin:40px 0 0;font:400 56px/1.3 system-ui;color:#bbb">A line or two under it.</p>
</div>`;

/** When a slide shows, in words. */
function whenLabel(slide: Pick<Slide, "enabled" | "startsOn" | "endsOn">): string {
  if (!slide.enabled) return "Off";
  if (slide.startsOn && slide.endsOn)
    return `${formatDay(slide.startsOn)} to ${formatDay(slide.endsOn)}`;
  if (slide.startsOn) return `From ${formatDay(slide.startsOn)}`;
  if (slide.endsOn) return `Until ${formatDay(slide.endsOn)}`;
  return "On";
}

/** A slide drawn as a screen draws it, scaled to the box it sits in. */
function SlidePreview({
  title,
  html,
  className = "",
}: {
  title: string;
  html: string;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.1);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => setScale(el.clientWidth / 1920);
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  return (
    <div
      ref={box}
      className={`relative aspect-video overflow-hidden rounded-md bg-black ${className}`}
    >
      <iframe
        title={`Preview: ${title || "slide"}`}
        sandbox=""
        srcDoc={slideDocument({ title, html }, origin)}
        referrerPolicy="no-referrer"
        tabIndex={-1}
        className="pointer-events-none absolute top-0 left-0 origin-top-left border-0"
        style={{ width: 1920, height: 1080, transform: `scale(${scale})` }}
      />
    </div>
  );
}

export function SlideLibrary({ signage }: { signage: SlideHooks }) {
  const list = signage.useSlides();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<{ id: string | null; from?: Slide } | null>(null);
  const slides = list.data?.slides ?? [];
  const counts: Record<Filter, number> = {
    all: slides.length,
    on: slides.filter((s) => s.enabled).length,
    off: slides.filter((s) => !s.enabled).length,
    problem: slides.filter((s) => s.problems.length).length,
  };
  const shown = slides.filter(
    (s) =>
      (filter === "all" ||
        (filter === "on" && s.enabled) ||
        (filter === "off" && !s.enabled) ||
        (filter === "problem" && s.problems.length > 0)) &&
      (!search.trim() || s.title.toLowerCase().includes(search.trim().toLowerCase())),
  );
  const current = open?.id ? slides.find((s) => s.id === open.id) : undefined;
  return (
    <section
      className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
      aria-label="Slides"
    >
      <div className="grid grid-cols-1 content-start gap-3">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">Slides</h2>
            <p className="text-sm text-muted-foreground">
              {counts.on} of {counts.all} on the screens
            </p>
          </div>
          <Button type="button" size="lg" onClick={() => setOpen({ id: null })}>
            Add a slide
          </Button>
        </header>
        <Input
          type="search"
          aria-label="Search slides"
          placeholder="Search slides"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <ToggleGroup
          type="single"
          variant="outline"
          spacing={2}
          className="flex-wrap"
          aria-label="Show"
          value={filter}
          onValueChange={(v) => v && setFilter(v as Filter)}
        >
          {FILTERS.map((f) => (
            <ToggleGroupItem key={f.key} value={f.key} size="sm">
              {f.label} <span className="tabular-nums opacity-70">{counts[f.key]}</span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {list.isPending ? <PageSkeleton inPage shape="cards" label="the slides" /> : null}
        {list.error ? <FieldError>{slideProblemsOf(list.error)[0]}</FieldError> : null}
        {list.data && !slides.length ? (
          <EmptyState
            title="No slides yet"
            description="Slides are posters the screens turn through: offers, events, news."
            action={
              <Button type="button" onClick={() => setOpen({ id: null })}>
                Add the first slide
              </Button>
            }
          />
        ) : null}
        {slides.length && !shown.length ? (
          <p className="text-sm text-muted-foreground">No slide matches.</p>
        ) : null}
        <ul className="grid gap-2">
          {shown.map((slide) => (
            <li key={slide.id}>
              <ItemButton
                aria-pressed={open?.id === slide.id}
                onClick={() => setOpen({ id: slide.id })}
                className="grid grid-cols-[8rem_1fr] items-center gap-3"
              >
                <SlidePreview title={slide.title} html={slide.html} className="w-32" />
                <span className="grid gap-1">
                  <span className="font-medium">{slide.title}</span>
                  <span className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                    <Badge variant={slide.enabled ? "default" : "secondary"}>
                      {whenLabel(slide)}
                    </Badge>
                    {slide.problems.length ? (
                      <Badge variant="destructive">Needs a change</Badge>
                    ) : null}
                    {slide.seconds ? <span>{slide.seconds} s</span> : null}
                  </span>
                </span>
              </ItemButton>
            </li>
          ))}
        </ul>
      </div>
      <div>
        {open ? (
          <SlideEditor
            key={open.id ?? `new-${open.from?.id ?? ""}`}
            slide={current ?? null}
            from={open.from ?? null}
            signage={signage}
            onSaved={(id) => setOpen({ id })}
            onDuplicate={(slide) => setOpen({ id: null, from: slide })}
            onClose={() => setOpen(null)}
          />
        ) : slides.length ? (
          <p className="rounded-md border border-dashed p-6 text-sm text-muted-foreground">
            Pick a slide to change it, or add one.
          </p>
        ) : null}
      </div>
    </section>
  );
}

interface Draft {
  title: string;
  html: string;
  enabled: boolean;
  order: string;
  startsOn: string;
  endsOn: string;
  seconds: string;
}

const draftOf = (slide: Slide | null, from: Slide | null): Draft => {
  const base = slide ?? from;
  return {
    title: slide ? slide.title : from ? `${from.title} (copy)` : "",
    html: base?.html ?? STARTER,
    enabled: slide?.enabled ?? false,
    order: String(base?.order ?? 100),
    startsOn: base?.startsOn ?? "",
    endsOn: base?.endsOn ?? "",
    seconds: base?.seconds ? String(base.seconds) : "",
  };
};

function SlideEditor({
  slide,
  from,
  signage,
  onSaved,
  onDuplicate,
  onClose,
}: {
  slide: Slide | null;
  from: Slide | null;
  signage: SlideHooks;
  onSaved: (id: string) => void;
  onDuplicate: (slide: Slide) => void;
  onClose: () => void;
}) {
  const create = signage.useSlideCreate();
  const update = signage.useSlideUpdate();
  const remove = signage.useSlideRemove();
  const start = useMemo(() => draftOf(slide, from), [slide, from]);
  const [draft, setDraft] = useState<Draft>(start);
  const [refused, setRefused] = useState<string[]>([]);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const problems = useMemo(() => checkSlideHtml(draft.html), [draft.html]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(start);
  const seconds = draft.seconds ? Number(draft.seconds) : null;
  const badSeconds =
    seconds !== null && (!Number.isInteger(seconds) || seconds < 5 || seconds > 300);
  const badDates = Boolean(draft.startsOn && draft.endsOn && draft.endsOn < draft.startsOn);
  // A value that cannot be saved: the button goes to its box (an empty one the form finds itself).
  const wrong = problems.length
    ? { id: "slide-html", words: "Change what the check found first." }
    : badSeconds
      ? { id: "slide-seconds", words: "A slide shows for 5 to 300 seconds." }
      : badDates
        ? { id: "slide-ends", words: "The last day is on or after the first." }
        : null;
  const busy = create.isPending || update.isPending || remove.isPending;

  // Leaving with unsaved changes asks first.
  useEffect(() => {
    if (!dirty) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [dirty]);
  const leave = (then: () => void) => {
    if (!dirty || window.confirm("Leave without saving this slide?")) then();
  };

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (wrong) return document.getElementById(wrong.id)?.focus();
    setRefused([]);
    const input: SlideInput = {
      title: draft.title.trim(),
      html: draft.html,
      enabled: draft.enabled,
      order: Number(draft.order) || 0,
      startsOn: draft.startsOn || null,
      endsOn: draft.endsOn || null,
      seconds,
    };
    const saving = slide
      ? update.mutateAsync({ id: slide.id, ...input })
      : create.mutateAsync(input);
    saving.then((saved) => onSaved(saved.id)).catch((e) => setRefused(slideProblemsOf(e)));
  };

  return (
    <Form
      // One column that may shrink: the HTML box grows with its longest line (field-sizing), and a
      // column sized by its content carried the whole page past a phone's right edge.
      className="grid min-w-0 grid-cols-1 gap-4 rounded-md border p-4"
      onSubmit={submit}
      aria-label={slide ? `Change ${slide.title}` : "New slide"}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{slide ? slide.title : "New slide"}</h3>
        <span className="text-sm text-muted-foreground">
          {dirty ? "Not saved" : slide ? "Saved" : ""}
        </span>
      </div>
      <SlidePreview title={draft.title} html={draft.html} />
      <Field need="required" missing="Add a title">
        <FieldLabel htmlFor="slide-title">Title</FieldLabel>
        <Input
          id="slide-title"
          maxLength={120}
          value={draft.title}
          onChange={(e) => set("title", e.target.value)}
        />
        <FieldDescription>For staff: the screens show only the slide.</FieldDescription>
      </Field>
      <Field>
        <FieldLabel htmlFor="slide-html">HTML</FieldLabel>
        <Textarea
          id="slide-html"
          className="min-h-56 font-mono text-xs"
          spellCheck={false}
          value={draft.html}
          aria-invalid={problems.length > 0}
          onChange={(e) => set("html", e.target.value)}
        />
        <FieldDescription>
          A 1920 by 1080 canvas. Pictures from the media library (/api/media/…); fonts from Google
          Fonts.
        </FieldDescription>
        {problems.map((p) => (
          <FieldError key={p.message}>{p.message}</FieldError>
        ))}
      </Field>
      <div className="flex items-center gap-3">
        <Switch
          id="slide-on"
          checked={draft.enabled}
          onCheckedChange={(on) => set("enabled", on)}
        />
        <FieldLabel htmlFor="slide-on">On the screens</FieldLabel>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor="slide-starts">First day</FieldLabel>
          <Input
            id="slide-starts"
            type="date"
            value={draft.startsOn}
            onChange={(e) => set("startsOn", e.target.value)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="slide-ends">Last day</FieldLabel>
          <Input
            id="slide-ends"
            type="date"
            value={draft.endsOn}
            onChange={(e) => set("endsOn", e.target.value)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="slide-seconds">Seconds</FieldLabel>
          <Input
            id="slide-seconds"
            type="number"
            inputMode="numeric"
            min={5}
            max={300}
            placeholder="Each screen's"
            value={draft.seconds}
            onChange={(e) => set("seconds", e.target.value)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="slide-order">Order</FieldLabel>
          <Input
            id="slide-order"
            type="number"
            inputMode="numeric"
            min={0}
            max={10000}
            value={draft.order}
            onChange={(e) => set("order", e.target.value)}
          />
          <FieldDescription>Lower comes first.</FieldDescription>
        </Field>
      </div>
      {refused.map((r) => (
        <FieldError key={r}>{r}</FieldError>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="lg" disabled={busy || (!dirty && Boolean(slide))}>
          {slide ? "Save" : "Add slide"}
        </Button>
        {wrong ? <span className="text-sm text-muted-foreground">{wrong.words}</span> : null}
        <span className="flex-1" />
        {slide ? (
          <Button type="button" variant="outline" onClick={() => leave(() => onDuplicate(slide))}>
            Duplicate
          </Button>
        ) : null}
        {slide && !confirmRemove ? (
          <Button type="button" variant="ghost" onClick={() => setConfirmRemove(true)}>
            Remove
          </Button>
        ) : null}
        {slide && confirmRemove ? (
          <Button
            type="button"
            variant="destructive"
            disabled={busy}
            onClick={() =>
              remove
                .mutateAsync({ id: slide.id })
                .then(onClose)
                .catch((e) => setRefused(slideProblemsOf(e)))
            }
          >
            Move to the Trash
          </Button>
        ) : null}
        <Button type="button" variant="ghost" onClick={() => leave(onClose)}>
          Close
        </Button>
      </div>
    </Form>
  );
}
