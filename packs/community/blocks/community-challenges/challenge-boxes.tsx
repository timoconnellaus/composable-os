// The boxes over who is in a challenge (stage 184): adding someone (whom staff may let past what
// the host said no to), putting a count right with why, writing to everybody, and asking before
// what can't be undone. What is typed stays when the host says no.
import { ageRefusal, whoRefusal } from "@composable-os/client";
import {
  type CommunityHooks,
  type CommunityOperations,
  LOG_MOST,
  refusalOf,
} from "@composable-os/pack-community/client";
import { t } from "@composable-os/pack-community/messages";
import { type ReactNode, useId, useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../ui-alert-dialog/alert-dialog.tsx";
import { Button } from "../ui-button/button.tsx";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui-dialog/dialog.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { LetPast } from "../ui-let-past/let-past.tsx";
import { SearchSelect } from "../ui-search-select/search-select.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";

function Box({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="grid gap-4 sm:max-w-md" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

type Rule = NonNullable<
  CommunityOperations["x.community.addToChallenge"]["input"]["anyway"]
>["rules"][number];

/** The rule the host held to, when staff may let the person past it. */
function ruleOf(error: unknown): Rule | null {
  if (whoRefusal(error)) return "who_can";
  const ages = ageRefusal(error);
  return ages ? (ages.rule === "birth_date_needed" ? "birth_date_needed" : "ages") : null;
}

export function AddBox({
  community,
  challengeId,
  onClose,
  onAdded,
}: {
  community: Pick<CommunityHooks, "usePeople" | "useAddToChallenge">;
  challengeId: string;
  onClose: () => void;
  onAdded: (name: string) => void;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<{ value: string; label: string } | null>(null);
  const [missing, setMissing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  /** What the host said no to, and every rule staff have been shown so far. */
  const [past, setPast] = useState<{ message: string; rules: Rule[] } | null>(null);
  const found = community.usePeople(query);
  const add = community.useAddToChallenge();
  const options = (found.data?.items ?? []).map((one) => ({
    value: one.id,
    label: one.name ?? one.email ?? t("community.staffChallenges.someone"),
    ...(one.name && one.email ? { detail: one.email } : {}),
  }));
  const all =
    picked && !options.some((one) => one.value === picked.value) ? [picked, ...options] : options;

  async function save(anyway?: { rules: Rule[]; reason?: string }) {
    if (!picked) {
      setMissing(true);
      return;
    }
    setProblem(null);
    try {
      await add.mutateAsync({
        challengeId,
        personId: picked.value,
        ...(anyway ? { anyway } : {}),
      });
      onAdded(picked.label);
    } catch (error) {
      const rule = ruleOf(error);
      const { message } = refusalOf(error);
      if (rule) setPast({ message, rules: [...new Set([...(anyway?.rules ?? []), rule])] });
      else setProblem(message);
    }
  }
  return (
    <Box title={t("community.staffChallenges.add")} onClose={onClose}>
      <Field>
        <FieldLabel htmlFor={`${id}-who`}>{t("community.staffChallenges.who")}</FieldLabel>
        <SearchSelect
          id={`${id}-who`}
          label={t("community.staffChallenges.who")}
          placeholder={t("community.staffChallenges.pickSomeone")}
          options={all}
          value={picked?.value ?? null}
          invalid={missing}
          onQueryChange={setQuery}
          onValueChange={(value) => {
            setPicked(all.find((one) => one.value === value) ?? null);
            setMissing(false);
            setPast(null);
            setProblem(null);
          }}
        />
        {missing ? <FieldError>{t("community.staffChallenges.pickSomeone")}</FieldError> : null}
      </Field>
      {past ? (
        <LetPast
          message={past.message}
          action={t("community.staffChallenges.addAnyway")}
          busy={add.isPending}
          problem={problem}
          onLetPast={(reason) => void save({ rules: past.rules, ...(reason ? { reason } : {}) })}
        />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{t("community.staffChallenges.addLine")}</p>
          {problem ? <FieldError>{problem}</FieldError> : null}
          <Button className="phone:h-11" disabled={add.isPending} onClick={() => void save()}>
            {t("community.staffChallenges.addThem")}
          </Button>
        </>
      )}
    </Box>
  );
}

export function PutRightBox({
  name,
  has,
  whole,
  busy,
  refused,
  onClose,
  onSave,
}: {
  name: string;
  /** What they have now: "14 classes". */
  has: string;
  /** Only whole numbers: a class is not cut in two. */
  whole: boolean;
  busy: boolean;
  refused: string | null;
  onClose: () => void;
  onSave: (amount: number, note: string) => void;
}) {
  const id = useId();
  const [way, setWay] = useState<"add" | "off">("add");
  const [typed, setTyped] = useState("1");
  const [note, setNote] = useState("");
  const [wrong, setWrong] = useState<"amount" | "note" | null>(null);
  const save = () => {
    const pattern = whole ? /^\d+$/ : /^\d+(\.\d{1,2})?$/;
    const amount = pattern.test(typed.trim()) ? Number(typed) : 0;
    if (amount <= 0 || amount > LOG_MOST) return setWrong("amount");
    if (!note.trim()) return setWrong("note");
    onSave(way === "add" ? amount : -amount, note.trim());
  };
  return (
    <Box title={t("community.staffChallenges.putRightTitle", { name })} onClose={onClose}>
      <p className="text-sm">{t("community.staffChallenges.hasNow", { has })}</p>
      <div className="flex flex-wrap items-end gap-3">
        <ToggleGroup
          type="single"
          variant="outline"
          aria-label={t("community.staffChallenges.addOrTakeOff")}
          value={way}
          onValueChange={(next) => next && setWay(next as "add" | "off")}
        >
          <ToggleGroupItem value="add" className="px-3 phone:h-11">
            {t("community.staffChallenges.addSome")}
          </ToggleGroupItem>
          <ToggleGroupItem value="off" className="px-3 phone:h-11">
            {t("community.staffChallenges.takeSome")}
          </ToggleGroupItem>
        </ToggleGroup>
        <Input
          className="w-24 phone:h-11"
          inputMode="decimal"
          autoComplete="off"
          maxLength={9}
          aria-label={t("community.staffChallenges.howMany")}
          aria-invalid={wrong === "amount" ? true : undefined}
          value={typed}
          onChange={(e) => {
            setTyped(e.target.value);
            setWrong(null);
          }}
        />
      </div>
      {wrong === "amount" ? (
        <FieldError>
          {whole
            ? t("community.staffChallenges.wholeAbove0")
            : t("community.challenges.howManyMissing")}
        </FieldError>
      ) : null}
      <Field>
        <FieldLabel htmlFor={`${id}-why`}>{t("community.staffChallenges.why")}</FieldLabel>
        <Input
          id={`${id}-why`}
          className="phone:h-11"
          autoComplete="off"
          maxLength={120}
          aria-invalid={wrong === "note" ? true : undefined}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            setWrong(null);
          }}
        />
        {wrong === "note" ? (
          <FieldError>{t("community.staffChallenges.whyMissing")}</FieldError>
        ) : null}
      </Field>
      {refused ? <FieldError>{refused}</FieldError> : null}
      <Button className="phone:h-11" disabled={busy} onClick={save}>
        {t("community.staffChallenges.save")}
      </Button>
    </Box>
  );
}

export function WordsBox({
  title,
  line,
  action,
  busy,
  refused,
  onClose,
  onSave,
}: {
  title: string;
  line: string;
  action: string;
  busy: boolean;
  refused: string | null;
  onClose: () => void;
  onSave: (words: string) => void;
}) {
  const id = useId();
  const [words, setWords] = useState("");
  const [missing, setMissing] = useState(false);
  return (
    <Box title={title} onClose={onClose}>
      <Field>
        <FieldLabel htmlFor={`${id}-words`}>{t("community.staffChallenges.words")}</FieldLabel>
        <Textarea
          id={`${id}-words`}
          rows={4}
          maxLength={2000}
          aria-invalid={missing ? true : undefined}
          value={words}
          onChange={(e) => {
            setWords(e.target.value);
            setMissing(false);
          }}
        />
        {missing ? <FieldError>{t("community.app.wordsMissing")}</FieldError> : null}
      </Field>
      <p className="text-sm text-muted-foreground">{line}</p>
      {refused ? <FieldError>{refused}</FieldError> : null}
      <Button
        className="phone:h-11"
        disabled={busy}
        onClick={() => (words.trim() ? onSave(words.trim()) : setMissing(true))}
      >
        {action}
      </Button>
    </Box>
  );
}

/** Asked once before it is done. With no `action` there is nothing to do but close it. */
export function AskBox({
  title,
  line,
  under,
  action,
  destructive = false,
  busy,
  refused,
  onClose,
  onYes,
}: {
  title: string;
  line: string;
  under?: string;
  action?: string;
  destructive?: boolean;
  busy: boolean;
  refused: string | null;
  onClose: () => void;
  onYes: () => void;
}) {
  return (
    <AlertDialog open onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{line}</AlertDialogDescription>
        </AlertDialogHeader>
        {under ? <p className="text-sm text-muted-foreground">{under}</p> : null}
        {refused ? <FieldError>{refused}</FieldError> : null}
        <AlertDialogFooter>
          <AlertDialogCancel>
            {action ? t("community.staffChallenges.cancel") : t("community.staffChallenges.close")}
          </AlertDialogCancel>
          {action ? (
            <AlertDialogAction
              variant={destructive ? "destructive" : "default"}
              disabled={busy}
              onClick={(e) => {
                // It stays open until the host has answered, so a refusal is read here.
                e.preventDefault();
                onYes();
              }}
            >
              {action}
            </AlertDialogAction>
          ) : null}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
