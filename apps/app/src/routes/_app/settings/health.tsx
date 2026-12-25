// Settings → Health and waivers (stage 177, ADRs 2370 to 2374): what a yes on each health question
// does and what it stops, how long a doctor's letter is good for, who reads answers and letters,
// and how long they are kept. Agreed drawing: .kim/mockups/gym/health-holds/index.html, #letter-1
// and #letter-2. A set-up page: a choice is saved as it is made, by admins.
//
// It is off until an admin turns it on, and the page says first to have a lawyer look: what a
// business may turn someone away for, what it must offer instead and how long answers are kept are
// the law's to say. That warning stays on the page once it is on.
import type { CoreInput, CoreOutput } from "@composable-os/core";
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
  AlertDialogTrigger,
} from "@composable-os/ui/components/alert-dialog";
import { Button } from "@composable-os/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@composable-os/ui/components/card";
import { Checkbox } from "@composable-os/ui/components/checkbox";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { SelectItem } from "@composable-os/ui/components/select";
import { SettingSentence } from "@composable-os/ui/components/setting-sentence";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { Textarea } from "@composable-os/ui/components/textarea";
import { createFileRoute, Link } from "@tanstack/react-router";
import { TriangleAlertIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState, ErrorState } from "#/components/empty-state";
import { HealthThings, type ThingChoice } from "#/components/health/health-things";
import { PageLayout } from "#/components/layout/page-layout";
import { formatDateTime } from "#/lib/format";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export const Route = createFileRoute("/_app/settings/health")({
  staticData: { pageWidth: "narrow" },
  component: HealthSettingsPage,
});

type Settings = CoreOutput<"health.settings.get">;
type Change = CoreInput<"health.settings.set">;
type Questions = CoreOutput<"health.questions.get">;
type HealthForm = Questions["forms"][number];
type Question = HealthForm["questions"][number];
type Does = Question["does"];

const TITLE = "Health and waivers";
const BACK = { to: "/settings" as const, label: "Settings" };

function HealthSettingsPage() {
  const { isAdmin } = Route.useRouteContext();
  const settings = useOp("health.settings.get", {});
  const questions = useOp("health.questions.get", {});
  const save = useOpMutation("health.settings.set", {
    invalidates: ["health.", "person.", "subscription."],
  });
  const change = async (next: Change, said = "Saved") => {
    try {
      await save.mutateAsync(next);
      toast.success(said);
      return true;
    } catch (error) {
      toast.error(errorMessage(error));
      return false;
    }
  };
  const failed = settings.error ?? questions.error;
  if (!settings.data || !questions.data) {
    return (
      <PageLayout title={TITLE} back={BACK}>
        {failed ? (
          <ErrorState
            title="Health settings could not be loaded"
            error={failed}
            onRetry={() => {
              void settings.refetch();
              void questions.refetch();
            }}
          />
        ) : (
          <div className="flex flex-col gap-4" aria-busy="true">
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
        )}
      </PageLayout>
    );
  }
  const locked = !isAdmin || save.isPending;
  const part = { settings: settings.data, change, locked };
  return (
    <PageLayout
      title={TITLE}
      back={BACK}
      description="Choose what a yes on a health question does. Anyone it stops sees why on their own phone, and nobody else does."
    >
      <div className="flex flex-col gap-4">
        <OnOff {...part} isAdmin={isAdmin} />
        <QuestionCards data={questions.data} isAdmin={isAdmin} />
        <Letters {...part} />
        <Readers settings={settings.data} isAdmin={isAdmin} />
        <Kept {...part} />
        <p className="text-sm">
          <Link to="/settings/agreements" className="font-medium underline">
            Write your waivers and health forms
          </Link>
        </p>
      </div>
    </PageLayout>
  );
}

interface PartProps {
  settings: Settings;
  change: (next: Change, said?: string) => Promise<boolean>;
  locked: boolean;
}

/** On or off, under the warning that a lawyer looks first. */
function OnOff({ settings, change, locked, isAdmin }: PartProps & { isAdmin: boolean }) {
  const [looked, setLooked] = useState(false);
  const [missed, setMissed] = useState(false);
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {settings.on ? "Health answers can stop a booking" : "Health answers stop nobody"}
        </CardTitle>
        <CardDescription>
          {settings.on
            ? "A yes does what you chose below. The door stays shut too when it stops everything."
            : "The people who read them are told about a yes. Turn this on for a yes to stop a booking until it's read."}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Alert variant="warning" data-testid="health-lawyer">
          <TriangleAlertIcon />
          <AlertTitle className="line-clamp-none">
            Have a lawyer look before you use this
          </AlertTitle>
          <AlertDescription className="text-warning-foreground">
            <p>
              The law where you are says what you can turn someone away for, what you must offer
              them instead, and how long you can keep their answers. Our questions and dates are
              only somewhere to start.
            </p>
          </AlertDescription>
        </Alert>
        {!isAdmin ? (
          <p className="text-sm text-muted-foreground">Only admins can change these.</p>
        ) : settings.on ? (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" className="w-fit max-md:h-11" disabled={locked}>
                Turn off
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Stop holding bookings on health answers?</AlertDialogTitle>
                <AlertDialogDescription>
                  Everyone waiting for a form or a letter to be read can book and come in straight
                  away. First payments that were waiting for it start soon after. Nobody is told.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep it on</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() =>
                    void change({ on: false }, "Turned off. Health answers stop nobody.")
                  }
                >
                  Turn off
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ) : (
          <Form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (!looked) return setMissed(true);
              void change({ on: true, lawyerLooked: true }, "Turned on");
            }}
          >
            <FieldLabel
              htmlFor="health-lawyer-looked"
              className="flex min-h-11 items-center gap-2 text-sm font-normal"
            >
              <Checkbox
                id="health-lawyer-looked"
                checked={looked}
                aria-invalid={missed && !looked}
                onCheckedChange={(checked) => setLooked(checked === true)}
              />
              A lawyer has looked at our questions and what they do
            </FieldLabel>
            {missed && !looked ? (
              <FieldError>Have a lawyer look first, then tick this</FieldError>
            ) : null}
            <Button type="submit" className="w-fit max-md:h-11" disabled={locked}>
              Turn on
            </Button>
          </Form>
        )}
      </CardContent>
    </Card>
  );
}

const DOES: Record<Does, string> = {
  tell: "tell the people who read these",
  read: "stop them until we've read it",
  letter: "stop them until we've read a doctor's letter",
  days: "stop them for some days",
};
const DAYS = [3, 7, 14, 21, 28];
const withNow = (usual: number[], now: number | null) =>
  [...new Set([...usual, ...(now === null ? [] : [now])])].sort((a, b) => a - b);

function QuestionCards({ data, isAdmin }: { data: Questions; isAdmin: boolean }) {
  if (!data.forms.length) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Health questions</CardTitle>
        </CardHeader>
        <CardContent>
          <EmptyState
            title="No health form yet"
            description="Make a document of the kind Health questions. We have questions you can start from."
            action={
              <Button asChild variant="outline" className="max-md:h-11">
                <Link to="/settings/agreements">Make a health form</Link>
              </Button>
            }
          />
        </CardContent>
      </Card>
    );
  }
  return data.forms.map((form) => (
    <Card key={form.documentId}>
      <CardHeader>
        <CardTitle>{form.title}</CardTitle>
        <CardDescription>
          {[
            form.live ? null : "Nobody is asked these until you publish it.",
            form.askAgainMonths
              ? `Asked again every ${monthsWords(form.askAgainMonths)}.`
              : "Asked once.",
          ]
            .filter(Boolean)
            .join(" ")}{" "}
          <Link
            to="/settings/agreements/$id"
            params={{ id: form.documentId }}
            className="underline"
          >
            Change the questions
          </Link>
        </CardDescription>
      </CardHeader>
      <CardContent>
        {form.questions.length ? (
          <ul className="divide-y">
            {form.questions.map((question) => (
              <li key={question.key} className="py-3">
                <QuestionRow
                  form={form}
                  question={question}
                  choices={data.choices}
                  suggested={data.ready.find((r) => r.key === question.key)?.does ?? null}
                  isAdmin={isAdmin}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">It has no questions yet.</p>
        )}
      </CardContent>
    </Card>
  ));
}

function QuestionRow({
  form,
  question,
  choices,
  suggested,
  isAdmin,
}: {
  form: HealthForm;
  question: Question;
  choices: ThingChoice[];
  /** What we suggest for one of the ready questions. */
  suggested: Does | null;
  isAdmin: boolean;
}) {
  const set = useOpMutation("health.questions.set", { invalidates: ["health.questions."] });
  const disabled = !isAdmin || set.isPending;
  const save = async (next: Partial<Pick<Question, "does" | "days" | "only">>) => {
    const { does, days, only } = { ...question, ...next };
    try {
      await set.mutateAsync({
        documentId: form.documentId,
        key: question.key,
        does,
        ...(does === "days" ? { days: days ?? 14 } : {}),
        only: only.map(({ object, id }) => ({ object, id })),
      });
      toast.success("Saved. It counts for answers from now on.");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };
  const hint = question.does === "tell" && suggested && suggested !== "tell";
  return (
    <fieldset className="grid min-w-0 gap-1">
      <legend className="mb-1 text-sm font-medium">{question.text}</legend>
      <SettingSentence
        before="If they say yes"
        value={DOES[question.does]}
        hasAfter={false}
        hasSays={Boolean(hint)}
        says={hint ? `We suggest: ${DOES[suggested]}.` : ""}
        selectTriggerProps={{
          value: question.does,
          disabled,
          "aria-label": `If they say yes to: ${question.text}`,
          onValueChange: (does) => void save({ does: does as Does }),
        }}
        selectTriggerChildren={(Object.keys(DOES) as Does[]).map((does) => (
          <SelectItem key={does} value={does}>
            {DOES[does]}
          </SelectItem>
        ))}
      />
      {question.does === "days" ? (
        <SettingSentence
          before="They have"
          after="off, then it ends by itself"
          value={`${question.days ?? 14} days`}
          selectTriggerProps={{
            value: String(question.days ?? 14),
            disabled,
            onValueChange: (days) => void save({ days: Number(days) }),
          }}
          selectTriggerChildren={withNow(DAYS, question.days).map((n) => (
            <SelectItem key={n} value={String(n)}>{`${n} days`}</SelectItem>
          ))}
        />
      ) : null}
      {question.does === "tell" ? null : (
        <HealthThings
          before="It stops"
          label={`What a yes stops: ${question.text}`}
          choices={choices}
          value={question.only}
          disabled={disabled}
          onChange={(only) => void save({ only: only.map((thing) => ({ ...thing, title: "" })) })}
        />
      )}
    </fieldset>
  );
}

const monthsWords = (n: number) => (n === 1 ? "month" : `${n} months`);
const yearsWords = (n: number) => (n === 1 ? "1 year" : `${n} years`);

function Letters({ settings, change, locked }: PartProps) {
  const [words, setWords] = useState<string | null>(null);
  const [missed, setMissed] = useState(false);
  const typed = words ?? settings.letterWords;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Doctors' letters</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <SettingSentence
          before="A letter is good for"
          value={settings.letterMonths === 1 ? "1 month" : monthsWords(settings.letterMonths)}
          hasAfter={false}
          hasSays
          says="You can choose another date when you read it. They're reminded two weeks before."
          selectTriggerProps={{
            value: String(settings.letterMonths),
            disabled: locked,
            onValueChange: (n) => void change({ letterMonths: Number(n) }),
          }}
          selectTriggerChildren={withNow([3, 6, 12, 24], settings.letterMonths).map((n) => (
            <SelectItem key={n} value={String(n)}>
              {n === 1 ? "1 month" : monthsWords(n)}
            </SelectItem>
          ))}
        />
        <Form
          className="grid gap-3"
          onSubmit={async (event) => {
            event.preventDefault();
            if (!typed.trim()) return setMissed(true);
            if (await change({ letterWords: typed.trim() })) setWords(null);
          }}
        >
          <Field className="gap-2">
            <FieldLabel htmlFor="health-letter-words">
              What the letter should say, as they read it
            </FieldLabel>
            <Textarea
              id="health-letter-words"
              maxLength={300}
              rows={2}
              value={typed}
              disabled={locked}
              aria-invalid={missed && !typed.trim()}
              onChange={(event) => setWords(event.target.value)}
            />
            {missed && !typed.trim() ? (
              <FieldError>Say what the letter should say</FieldError>
            ) : null}
          </Field>
          {words !== null && words !== settings.letterWords ? (
            <Button type="submit" className="w-fit max-md:h-11" disabled={locked}>
              Save
            </Button>
          ) : null}
        </Form>
      </CardContent>
    </Card>
  );
}

const HEALTH = "agreements:health";

/** Who reads answers and letters: every admin, and whoever is added here (`user.setPermissions`). */
function Readers({ settings, isAdmin }: { settings: Settings; isAdmin: boolean }) {
  const users = useOp("user.list", { limit: 200 }, { enabled: isAdmin });
  const save = useOpMutation("user.setPermissions", { invalidates: ["user.", "health."] });
  const [showing, setShowing] = useState(false);
  const all = users.data?.items ?? [];
  const reading = new Set(settings.readers.map((r) => r.id));
  // A pack's own role (a coach at the door) can't be given it: the host refuses.
  const others = all.filter((u) => !reading.has(u.id) && u.role !== "admin" && !u.packRole);
  const set = async (id: string, reads: boolean) => {
    const user = all.find((u) => u.id === id);
    if (!user) return;
    const name = user.name ?? user.email ?? "They";
    const now = user.permissions ?? [];
    try {
      await save.mutateAsync({
        id,
        permissions: reads ? [...now, HEALTH] : now.filter((p) => p !== HEALTH),
      });
      toast.success(reads ? `${name} can read health answers` : `${name} can't read them any more`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>Who can see health answers</CardTitle>
        <CardDescription>
          They read every answer and letter. Coaches see only the note you write for them.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <ul className="divide-y" data-testid="health-readers">
          {settings.readers.map((reader) => (
            <li key={reader.id} className="flex min-h-11 items-center gap-3 py-2">
              <div className="grid min-w-0 flex-1 text-sm">
                <span className="font-medium">{reader.name}</span>
                {reader.admin ? <span className="text-muted-foreground">Admin</span> : null}
              </div>
              {reader.admin || !isAdmin ? null : (
                <Button
                  size="sm"
                  variant="outline"
                  className="max-md:h-11"
                  aria-label={`Remove ${reader.name}`}
                  disabled={save.isPending || !users.data}
                  onClick={() => void set(reader.id, false)}
                >
                  Remove
                </Button>
              )}
            </li>
          ))}
        </ul>
        {isAdmin && others.length ? (
          <SettingSentence
            before="Add"
            value="a person"
            hasAfter={false}
            selectTriggerProps={{
              value: "",
              disabled: save.isPending,
              "aria-label": "Add a person who can read health answers",
              onValueChange: (id) => void set(id, true),
            }}
            selectTriggerChildren={others.map((user) => (
              <SelectItem key={user.id} value={user.id}>
                {user.name ?? user.email ?? user.id}
              </SelectItem>
            ))}
          />
        ) : null}
        {isAdmin ? (
          <div className="grid gap-2">
            <Button
              variant="ghost"
              size="sm"
              className="w-fit max-md:h-11"
              aria-expanded={showing}
              onClick={() => setShowing((open) => !open)}
            >
              {showing ? "Hide who opened them" : "See who opened them lately"}
            </Button>
            {showing ? <OpenedLately /> : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

type Opened = CoreOutput<"health.opened">["items"][number];

export function openedWords(item: Pick<Opened, "by" | "what" | "name">): string {
  const by = item.by ?? "Someone";
  const whose = item.name ? `${item.name}'s` : "someone's";
  if (item.what === "tried") return `${by} tried to open ${whose} and couldn't`;
  return `${by} read ${whose} ${item.what === "letter" ? "letter" : "answers"}`;
}

function OpenedLately() {
  const opened = useOp("health.opened", {});
  if (opened.isError) return <FieldError>{errorMessage(opened.error)}</FieldError>;
  if (!opened.data) return <Skeleton className="h-16" aria-busy="true" />;
  if (!opened.data.items.length) {
    return <p className="text-sm text-muted-foreground">Nobody has opened one in 90 days.</p>;
  }
  return (
    <ul className="divide-y" data-testid="health-opened">
      {opened.data.items.map((item, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: lines of a list that is only read.
        <li key={i} className="grid gap-0.5 py-2 text-sm">
          <span>{openedWords(item)}</span>
          <span className="text-muted-foreground">{formatDateTime(item.at)}</span>
        </li>
      ))}
    </ul>
  );
}

function Kept({ settings, change, locked }: PartProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>How long you keep them</CardTitle>
        <CardDescription>
          When you erase someone, their answers and letters are kept this long in case of a claim,
          then deleted.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <SettingSentence
          before="Delete answers and letters"
          after="after you erase someone"
          value={yearsWords(settings.keepYears)}
          selectTriggerProps={{
            value: String(settings.keepYears),
            disabled: locked,
            onValueChange: (n) => void change({ keepYears: Number(n) }),
          }}
          selectTriggerChildren={withNow([1, 3, 5, 7, 10], settings.keepYears).map((n) => (
            <SelectItem key={n} value={String(n)}>
              {yearsWords(n)}
            </SelectItem>
          ))}
        />
        <SettingSentence
          before="Keep a child's until they turn"
          after="when that is later"
          value={String(settings.childrenUntil)}
          selectTriggerProps={{
            value: String(settings.childrenUntil),
            disabled: locked,
            onValueChange: (n) => void change({ childrenUntil: Number(n) }),
          }}
          selectTriggerChildren={withNow([18, 21, 25], settings.childrenUntil).map((n) => (
            <SelectItem key={n} value={String(n)}>
              {n}
            </SelectItem>
          ))}
        />
      </CardContent>
    </Card>
  );
}
