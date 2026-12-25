// A coach's own page, as they keep it (stage 186): what it says about them, and whether what they
// wrote shows yet. The business sets their name and photo; which certificates show is on their own
// certificates. Drawn as .kim/mockups/gym/coach-pages/, `my-page-1`.
import type { BookingsHooks } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { type ReactNode, useId, useState } from "react";
import { CouldNotLoad, Loading } from "../bookings-one-to-one-parts/parts.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldDescription, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";

/** The most letters the host takes. */
const WORDS_MAX = 1_000;

type Hooks = Pick<BookingsHooks, "useMyCoachPage" | "useSaveMyCoachPage">;

export function MyCoachPage({ bookings }: { bookings: Hooks }) {
  const read = bookings.useMyCoachPage();
  const page = read.data?.page;
  const [saved, setSaved] = useState(false);
  return (
    <div>
      <PageHeader title={t("gym.coachPage.titleMine")} description={page?.name} />
      <div className="grid gap-5 px-4 py-4 sm:px-6">
        {saved ? <Said>{t("gym.coachPage.savedShown")}</Said> : null}
        {read.error ? (
          <CouldNotLoad onAgain={() => void read.refetch?.()} />
        ) : !read.data ? (
          <Loading />
        ) : page ? (
          <Words
            key={page.waiting ?? page.words ?? ""}
            bookings={bookings}
            page={page}
            checked={read.data.checked}
            onSaved={(shown) => {
              // Words that wait say so themselves, over the field.
              setSaved(shown);
              void read.refetch?.();
            }}
          />
        ) : (
          <EmptyState
            title={t("gym.coachPage.noProfile")}
            description={t("gym.coachPage.noProfileLine")}
          />
        )}
      </div>
    </div>
  );
}

type Page = NonNullable<NonNullable<ReturnType<Hooks["useMyCoachPage"]>["data"]>["page"]>;

function Words({
  bookings,
  page,
  checked,
  onSaved,
}: {
  bookings: Hooks;
  page: Page;
  checked: boolean;
  onSaved: (shown: boolean) => void;
}) {
  const id = useId();
  const save = bookings.useSaveMyCoachPage();
  const now = page.waiting ?? page.words ?? "";
  const [words, setWords] = useState(now);
  const changed = words.trim() !== now;
  const [failed, setFailed] = useState(false);
  async function keep() {
    setFailed(false);
    try {
      const { result } = await save.mutateAsync({ words: words.trim() });
      onSaved(result === "shown");
    } catch {
      setFailed(true);
    }
  }
  return (
    <>
      {page.shown ? null : <Said>{t("gym.coachPage.notShown")}</Said>}
      {page.waiting && !changed ? <Said>{t("gym.coachPage.waiting")}</Said> : null}
      <Form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void keep();
        }}
      >
        <Field>
          <FieldLabel htmlFor={id}>{t("gym.coachPage.words")}</FieldLabel>
          <Textarea
            id={id}
            rows={6}
            maxLength={WORDS_MAX}
            value={words}
            onChange={(event) => setWords(event.target.value)}
          />
          <FieldDescription>
            {[t("gym.coachPage.wordsHint"), checked ? t("gym.coachPage.checkedAtGym") : ""]
              .filter(Boolean)
              .join(" ")}
          </FieldDescription>
        </Field>
        {failed ? <FieldError>{t("gym.coachPage.notSaved")}</FieldError> : null}
        <Button
          type="submit"
          size="touch"
          className="justify-self-start"
          disabled={!changed || save.isPending}
        >
          {t("gym.coachPage.save")}
        </Button>
      </Form>
      <Certificates names={page.certificates} />
      <p className="text-muted-foreground text-sm">{t("gym.coachPage.photoLine")}</p>
    </>
  );
}

function Said({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="rounded-md border bg-muted px-4 py-3 text-sm">
      {children}
    </p>
  );
}

/** The certificates on the page, by name. */
export function Certificates({ names }: { names: readonly string[] }) {
  return (
    <div className="grid gap-1 text-sm">
      <h2 className="font-semibold text-base">{t("gym.coachPage.certificates")}</h2>
      <p>{names.length ? names.join(", ") : t("gym.coachPage.noCertificates")}</p>
    </div>
  );
}
