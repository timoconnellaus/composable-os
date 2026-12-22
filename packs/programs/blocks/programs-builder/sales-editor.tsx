// The coach's side of an online program's sales page (stage 101, ADR 1360): its banner, its words,
// the coach, the session to try before buying and whether members' reviews show, with the page
// beside it as a visitor sees it, changing as it is written. Nothing here is needed: a page with
// nothing written is the name on the gym's colour, its length and what is inside.
//
// The words are kept on the course that sells the program (Courses), which this page makes the
// first time it is saved and writes again from the program each time. A change saves the working
// copy as it is made; "Done" publishes it where the program is on sale. Selling it and its price
// are the Online panel's, so the page here is drawn without its offer.
import { plural } from "@composable-os/client";
import type { ProgramsHooks, SalesPageData, SalesWords } from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { ArrowLeftIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel, FieldNeed } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { SalePage, SalePageStars } from "../ui-sale-page/sale-page.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { Switch } from "../ui-switch/switch.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";

export type SalesHooks = Pick<
  ProgramsHooks,
  "useSalesPage" | "useSaveSalesPage" | "useLibraryPictures" | "useReviewShown"
>;

const NONE = "none";

/** A picture of the media library at a width, on the site's own media route. */
const pictureAt = (media: string, width: number) =>
  `/api/media/${encodeURIComponent(media)}?w=${width}`;

export function SalesEditor({
  programs,
  programId,
  onDone,
}: {
  programs: SalesHooks;
  programId: string;
  onDone: () => void;
}) {
  const page = programs.useSalesPage(programId);
  // Read afresh on the way in: a page made a moment ago is changed, never made twice.
  const [fresh, setFresh] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when the page opens
  useEffect(() => {
    void page.refetch().finally(() => setFresh(true));
  }, []);
  if (!page.data || !fresh) {
    return (
      <p aria-busy="true" className="p-6 text-sm text-muted-foreground">
        {t("gym.programs.sales.title")}
      </p>
    );
  }
  return <Editor key={programId} programs={programs} page={page.data} onDone={onDone} />;
}

function Editor({
  programs,
  page,
  onDone,
}: {
  programs: SalesHooks;
  page: SalesPageData;
  onDone: () => void;
}) {
  const save = programs.useSaveSalesPage();
  const pictures = programs.useLibraryPictures();
  const shown = programs.useReviewShown();
  const [words, setWords] = useState<SalesWords>(page.words);
  const [side, setSide] = useState<"words" | "page">("words");
  const [state, setState] = useState<"saved" | "saving">("saved");
  const [problem, setProblem] = useState<string | null>(null);
  // Reviews hidden or shown here, ahead of the next read.
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const latest = useRef(words);
  latest.current = words;
  const dirty = useRef(false);
  // The course this page is, once it has been saved the first time: every later save changes
  // that one. Saves go one after another, so a second never starts before the first made it.
  const made = useRef<string | null>(page.course?.id ?? null);
  const saves = useRef<Promise<unknown>>(Promise.resolve());
  const write = (draft: boolean) => {
    const next = saves.current
      .catch(() => undefined)
      .then(async () => {
        const course = made.current
          ? {
              slug: null,
              offered: false,
              sold: false,
              price: null,
              ...page.course,
              id: made.current,
            }
          : null;
        const out = await save.mutateAsync({
          page: { ...page, course },
          words: latest.current,
          ...(draft ? { draft: true } : {}),
        });
        made.current = out.courseId;
      });
    saves.current = next;
    return next;
  };
  const set = (to: Partial<SalesWords>) => {
    dirty.current = true;
    setState("saving");
    setWords((w) => ({ ...w, ...to }));
  };
  // The working copy follows the words a moment after they stop changing.
  // biome-ignore lint/correctness/useExhaustiveDependencies: saved from the latest words, when they change
  useEffect(() => {
    if (!dirty.current) return undefined;
    const wait = setTimeout(() => {
      dirty.current = false;
      write(true)
        .then(() => {
          setProblem(null);
          if (!dirty.current) setState("saved");
        })
        .catch((error: { message?: string }) =>
          setProblem(error.message ?? t("gym.programs.sales.notSaved")),
        );
    }, 700);
    return () => clearTimeout(wait);
  }, [words]);

  const done = async () => {
    try {
      dirty.current = false;
      await write(false);
      onDone();
    } catch (error) {
      setProblem((error as { message?: string }).message ?? t("gym.programs.sales.notSaved"));
    }
  };

  const outline = page.outline(words.preview);
  const sessions = outline.sections.flatMap((section, w) =>
    section.lessons.map((lesson) => ({
      key: lesson.key,
      name: t("gym.programs.sales.weekSession", { week: w + 1, name: lesson.title }),
    })),
  );
  const facts = [
    plural(page.program.weeks, "week"),
    page.program.sessionsPerWeek
      ? t("gym.programs.sales.perWeek", {
          sessions: plural(page.program.sessionsPerWeek, "session"),
        })
      : null,
    words.minutes
      ? t("gym.programs.sales.perSession", { minutes: plural(words.minutes, "minute") })
      : null,
    words.equipment.trim() || null,
  ].filter((fact): fact is string => Boolean(fact));
  const tryThis = outline.sections
    .flatMap((section) => section.lessons)
    .find((lesson): lesson is typeof lesson & { sample: string } => Boolean(lesson.sample));
  const reviews = page.reviews.map((r) => ({ ...r, hidden: hidden[r.id] ?? r.hidden }));

  return (
    <div className="flex h-full min-h-0 flex-col bg-background" data-cos="part:programs.sales">
      <header className="flex shrink-0 items-center gap-3 border-b border-border px-6 py-3 phone:px-4">
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("gym.programs.sales.back")}
          onClick={() => void done()}
        >
          <ArrowLeftIcon aria-hidden />
        </Button>
        <div className="flex min-w-0 flex-1 flex-col">
          <h1 className="truncate text-xl font-bold phone:text-lg">
            {t("gym.programs.sales.title")}
          </h1>
          <span className="truncate text-sm text-muted-foreground">{page.program.title}</span>
        </div>
        <span
          className="text-sm text-muted-foreground phone:hidden"
          role="status"
          data-cos="part:programs.sales.state"
        >
          {state === "saved" ? t("gym.programs.sales.saved") : t("gym.programs.sales.saving")}
        </span>
        <Button disabled={save.isPending} onClick={() => void done()}>
          {t("gym.programs.sales.done")}
        </Button>
      </header>
      <ToggleGroup
        type="single"
        variant="outline"
        aria-label={t("gym.programs.sales.show")}
        className="mx-4 mt-3 hidden shrink-0 phone:flex"
        value={side}
        onValueChange={(v) => v && setSide(v as "words" | "page")}
      >
        <ToggleGroupItem value="words">{t("gym.programs.sales.words")}</ToggleGroupItem>
        <ToggleGroupItem value="page">{t("gym.programs.sales.preview")}</ToggleGroupItem>
      </ToggleGroup>
      <div className="flex min-h-0 flex-1">
        <div
          className={`min-w-0 flex-1 overflow-y-auto px-6 py-5 phone:px-4 ${side === "page" ? "phone:hidden" : ""}`}
        >
          <div className="mx-auto flex max-w-xl flex-col gap-5">
            {problem ? <FieldError>{problem}</FieldError> : null}
            <Field>
              <FieldLabel htmlFor="sale-banner">
                {t("gym.programs.sales.banner")} <FieldNeed need="optional" />
              </FieldLabel>
              <Select
                value={words.cover ?? NONE}
                onValueChange={(v) => set({ cover: v === NONE ? null : v })}
              >
                <SelectTrigger id="sale-banner" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>{t("gym.programs.sales.noPhoto")}</SelectItem>
                  {(pictures.data?.items ?? []).map((picture) => (
                    <SelectItem key={picture.id} value={picture.id}>
                      {String(picture.values.name ?? picture.values.alt ?? picture.id)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="sale-summary">
                {t("gym.programs.sales.summary")} <FieldNeed need="optional" />
              </FieldLabel>
              <Input
                id="sale-summary"
                maxLength={90}
                value={words.summary}
                onChange={(e) => set({ summary: e.target.value })}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="sale-who">
                {t("gym.programs.sales.whoFor")} <FieldNeed need="optional" />
              </FieldLabel>
              <Textarea
                id="sale-who"
                rows={2}
                maxLength={600}
                value={words.whoFor}
                onChange={(e) => set({ whoFor: e.target.value })}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="sale-end">
                {t("gym.programs.sales.byTheEnd")} <FieldNeed need="optional" />
              </FieldLabel>
              <Textarea
                id="sale-end"
                rows={3}
                maxLength={800}
                value={words.byTheEnd}
                onChange={(e) => set({ byTheEnd: e.target.value })}
              />
            </Field>
            <div className="grid grid-cols-[minmax(0,1fr)_12rem] gap-3 phone:grid-cols-1">
              <Field>
                <FieldLabel htmlFor="sale-equipment">
                  {t("gym.programs.sales.equipment")} <FieldNeed need="optional" />
                </FieldLabel>
                <Input
                  id="sale-equipment"
                  maxLength={200}
                  value={words.equipment}
                  onChange={(e) => set({ equipment: e.target.value })}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="sale-minutes">
                  {t("gym.programs.sales.minutes")} <FieldNeed need="optional" />
                </FieldLabel>
                <Input
                  id="sale-minutes"
                  inputMode="numeric"
                  value={words.minutes === null ? "" : String(words.minutes)}
                  onChange={(e) => {
                    const n = Number(e.target.value.replace(/\D/g, "").slice(0, 3));
                    set({ minutes: n >= 1 ? Math.min(600, n) : null });
                  }}
                />
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor="sale-coach">
                {t("gym.programs.sales.coach")} <FieldNeed need="optional" />
              </FieldLabel>
              <Input
                id="sale-coach"
                maxLength={120}
                value={words.coachName}
                onChange={(e) => set({ coachName: e.target.value })}
              />
            </Field>
            {words.coachName.trim() ? (
              <Field>
                <FieldLabel htmlFor="sale-about">
                  {t("gym.programs.sales.coachAbout")} <FieldNeed need="optional" />
                </FieldLabel>
                <Input
                  id="sale-about"
                  maxLength={120}
                  value={words.coachAbout}
                  onChange={(e) => set({ coachAbout: e.target.value })}
                />
              </Field>
            ) : null}
            <Field>
              <FieldLabel htmlFor="sale-try">
                {t("gym.programs.sales.try")} <FieldNeed need="optional" />
              </FieldLabel>
              <Select
                value={words.preview ?? NONE}
                onValueChange={(v) => set({ preview: v === NONE ? null : v })}
              >
                <SelectTrigger id="sale-try" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>{t("gym.programs.sales.tryNone")}</SelectItem>
                  {sessions.map((s) => (
                    <SelectItem key={s.key} value={s.key}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field orientation="horizontal" className="justify-between">
              <FieldLabel htmlFor="sale-reviews" className="font-normal">
                {t("gym.programs.sales.showReviews")}
              </FieldLabel>
              <Switch
                id="sale-reviews"
                checked={words.showReviews}
                onCheckedChange={(showReviews) => set({ showReviews })}
              />
            </Field>
            {reviews.length ? (
              <section className="flex flex-col gap-3" data-cos="part:programs.sales.reviews">
                <h2 className="text-sm font-semibold">{t("gym.programs.sales.reviews")}</h2>
                <ul className="flex flex-col gap-3">
                  {reviews.map((review) => (
                    <li
                      key={review.id}
                      className="flex items-start justify-between gap-3 rounded-lg border border-border p-3"
                    >
                      <div className="flex min-w-0 flex-col gap-1">
                        <SalePageStars
                          stars={review.stars}
                          label={t("gym.programs.sales.stars", { n: review.stars })}
                        />
                        {review.words ? <p className="text-sm">{review.words}</p> : null}
                        <span className="text-sm text-muted-foreground">
                          {[review.by, review.hidden ? t("gym.programs.sales.hidden") : null]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={shown.isPending}
                        onClick={() => {
                          setHidden((h) => ({ ...h, [review.id]: !review.hidden }));
                          void shown
                            .mutateAsync({ reviewId: review.id, shown: review.hidden })
                            .catch(() => setHidden((h) => ({ ...h, [review.id]: review.hidden })));
                        }}
                      >
                        {review.hidden
                          ? t("gym.programs.sales.showAgain")
                          : t("gym.programs.sales.hide")}
                      </Button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        </div>
        <div
          className={`w-110 shrink-0 overflow-y-auto border-l border-border bg-muted p-6 phone:w-full phone:border-l-0 phone:p-0 ${side === "words" ? "phone:hidden" : ""}`}
          data-cos="part:programs.sales.page"
        >
          <div className="overflow-hidden rounded-xl bg-background phone:rounded-none">
            <SalePage
              className="[&_[data-slot=sale-page-banner]]:rounded-none"
              title={page.program.title}
              summary={words.summary.trim() || null}
              cover={words.cover ? pictureAt(words.cover, 800) : null}
              facts={facts}
              whoFor={words.whoFor.trim() || null}
              byTheEnd={words.byTheEnd
                .split("\n")
                .map((line) => line.trim())
                .filter(Boolean)}
              coach={
                words.coachName.trim()
                  ? { name: words.coachName.trim(), about: words.coachAbout.trim() || null }
                  : null
              }
              sample={tryThis ? { title: tryThis.title, lines: tryThis.sample.split("\n") } : null}
              inside={outline.sections.map((section) => ({
                key: section.key,
                title: section.title,
                lines: section.lessons.map((lesson) => ({
                  key: lesson.key,
                  title: lesson.title,
                  detail: lesson.about ?? null,
                })),
              }))}
              reviews={words.showReviews ? reviews.filter((r) => !r.hidden) : []}
              labels={{
                whoFor: t("gym.programs.sales.whoFor"),
                byTheEnd: t("gym.programs.sales.byTheEndHeading"),
                coach: t("gym.programs.sales.coachHeading"),
                inside: t("gym.programs.sales.inside"),
                sample: t("gym.programs.sales.trySession"),
                reviews: t("gym.programs.sales.reviews"),
                stars: (n) => t("gym.programs.sales.stars", { n }),
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
