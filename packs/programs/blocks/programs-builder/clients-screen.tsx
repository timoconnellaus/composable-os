// The coach's clients (stage 101, ADR 1360): each client's days, program and next session in a
// list, and a client's panel beside it: the days they train, the program they are on with the
// next one waiting, and their sessions, planned and done. A client's program opens in the builder
// a class's does; what is the client's own is at its edge (client-builder.tsx). Each person's
// progress opens from the panel: their lifts, goals, tests and body scans (stage 172), since a
// coach has no Person page to read them on.
//
// A List (docs/screen-standards.md) whose rows open a panel beside the page. Who a client is, what
// they are on and where each session falls are the host's (`x.programs.clients`); this holds no
// rules.

import { formatDay, plural } from "@composable-os/client";
import {
  dayName,
  mondayOf,
  nextStart,
  type ProgramsHooks,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { PlusIcon, XIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Progress, type ProgressHooks } from "../programs-progress/progress.tsx";
import { Alert, AlertAction, AlertDescription } from "../ui-alert/alert.tsx";
import { Avatar, AvatarFallback, AvatarGroup } from "../ui-avatar/avatar.tsx";
import { Button } from "../ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { PageBack, PageBackMark, PageHeader } from "../ui-page-layout/page-layout.tsx";
import { Pressable } from "../ui-pressable/pressable.tsx";
import { DockPanel, SideDock } from "../ui-side-dock/side-dock.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui-table/table.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";
import { cn } from "../ui-utils/utils.ts";
import { ClientProgramPalette, type ClientProgramStarted } from "./client-program-palette.tsx";
import { type BuilderHooks, ProgramEditor } from "./program-editor.tsx";

export type ClientsHooks = BuilderHooks &
  Pick<
    ProgramsHooks,
    | "useAddClient"
    | "useClient"
    | "useClientProgram"
    | "useClients"
    | "useClientUndo"
    | "useGymToday"
    | "usePeople"
    | "usePrograms"
    | "useUpdateClient"
  > &
  // With these, each client's progress (stage 172): an app built before goes on without.
  Partial<ProgressHooks>;

type ClientList = NonNullable<ReturnType<ProgramsHooks["useClients"]>["data"]>;
type Client = ClientList["clients"][number];
type Place = NonNullable<Client["upNext"]>;

const DAYS = [1, 2, 3, 4, 5, 6, 7];
const initials = (name: string | null) =>
  (name ?? "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
const daysLine = (days: readonly number[]) => days.map((d) => dayName(d, true)).join(", ");
const dayLine = (iso: string) => formatDay(iso, { weekday: "short", year: false });
const sessionName = (s: Place) =>
  s.name ?? t("gym.programs.sessionN", { n: s.number ?? s.position + 1 });

function Faces({ client, size }: { client: Client; size?: "sm" | "lg" }) {
  const face = (key: string, name: string | null) => (
    <Avatar key={key} {...(size ? { size } : {})}>
      <AvatarFallback>{initials(name)}</AvatarFallback>
    </Avatar>
  );
  return client.people.length > 1 ? (
    <AvatarGroup>{client.people.map((p) => face(p.id, p.name))}</AvatarGroup>
  ) : (
    face(client.id, client.name)
  );
}

export function ClientsScreen({ programs }: { programs: ClientsHooks }) {
  const today = programs.useGymToday();
  const list = programs.useClients();
  const [open, setOpen] = useState<string | null>(null);
  /** The program being written, and the week and session it opened on. */
  const [writing, setWriting] = useState<{
    programId: string;
    week: number;
    session: number;
  } | null>(null);
  /** The person whose progress is open over the list. */
  const [progressOf, setProgressOf] = useState<{ id: string; name: string | null } | null>(null);
  const [adding, setAdding] = useState(false);
  const [next, setNext] = useState<{ clientId: string; from: string } | null>(null);
  const [added, setAdded] = useState<(ClientProgramStarted & { clientId: string }) | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  // Days just set, shown at once: a read begun before the change may still answer after it.
  const [daysSet, setDaysSet] = useState<Record<string, number[]>>({});
  const detail = programs.useClient(open);
  const update = programs.useUpdateClient();
  const undo = programs.useClientUndo();
  useEffect(() => {
    if (!added && !said) return undefined;
    const done = setTimeout(() => {
      setAdded(null);
      setSaid(null);
    }, 8000);
    return () => clearTimeout(done);
  }, [added, said]);

  if (writing) {
    return (
      <ProgramEditor
        key={writing.programId}
        programs={programs}
        programId={writing.programId}
        back={t("gym.programs.clients")}
        startAt={{ week: writing.week, session: writing.session }}
        onBack={() => {
          setWriting(null);
          void list.refetch?.();
          void detail.refetch?.();
        }}
      />
    );
  }

  const { useHistory, useProgress } = programs;
  const progressHooks: ProgressHooks | null =
    useHistory && useProgress ? { ...programs, useHistory, useProgress } : null;
  if (progressOf && progressHooks) {
    return (
      <div className="flex min-w-0 flex-col" data-cos="part:programs.client.progress">
        <PageHeader
          title={progressOf.name ?? ""}
          description={t("gym.training.progress")}
          count={false}
          back={
            <PageBack asChild>
              <Pressable press={{ onClick: () => setProgressOf(null) }}>
                <PageBackMark />
                {t("gym.programs.clients")}
              </Pressable>
            </PageBack>
          }
        />
        <div className="max-w-4xl px-6 pb-8 phone:px-4">
          <Progress programs={progressHooks} personId={progressOf.id} />
        </div>
      </div>
    );
  }

  const clients = (list.data?.clients ?? []).map((c) =>
    daysSet[c.id] ? { ...c, days: daysSet[c.id] ?? c.days } : c,
  );
  const reread = async () => {
    await Promise.all([list.refetch?.(), detail.refetch?.()]);
  };
  // The panel's client: read whole once it is in, the list's row until then.
  const read =
    (open ? detail.data?.clients.find((c) => c.id === open) : null) ??
    clients.find((c) => c.id === open) ??
    null;
  const client: Client | null = read ? { ...read, days: daysSet[read.id] ?? read.days } : null;
  const mine = client ? [...(client.now ? [client.now] : []), ...client.next] : [];
  const sessions = (client?.sessions ?? [])
    .filter(
      (s) =>
        s.people.some((p) => p.state !== "planned") ||
        (s.week === client?.upNext?.week && s.position === client?.upNext?.position),
    )
    .reverse()
    .slice(0, 6);
  const thisWeek = today ? mondayOf(today) : null;
  const nextFor = clients.find((c) => c.id === next?.clientId) ?? null;
  const takeBack = async () => {
    if (!added) return;
    const was = added;
    setAdded(null);
    try {
      await undo.mutateAsync({
        clientId: was.clientId,
        programId: was.programId,
        removeProgram: was.madeProgram,
        restore: was.shortened.map((s) => ({ assignmentId: s.assignmentId, endDate: s.was })),
      });
    } catch (error) {
      setSaid((error as { message?: string }).message ?? t("gym.programs.plan.notUndone"));
    }
    await reread();
  };

  return (
    <SideDock className="min-w-0" pageClassName="flex min-w-0 flex-col" scrolls>
      <div className="flex min-w-0 flex-col" data-cos="part:programs.clients">
        <PageHeader
          title={t("gym.programs.clients")}
          count={false}
          actions={
            <Button variant="outline" onClick={() => setAdding(true)}>
              <PlusIcon aria-hidden />
              {t("gym.programs.clients.add")}
            </Button>
          }
        />
        <div className="px-6 pb-8 phone:px-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("gym.programs.clients.client")}</TableHead>
                <TableHead className="max-md:hidden">{t("gym.programs.clients.days")}</TableHead>
                <TableHead>{t("gym.programs.clients.program")}</TableHead>
                <TableHead className="max-lg:hidden">
                  {t("gym.programs.clients.nextSession")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {clients.map((c) => (
                <TableRow
                  key={c.id}
                  data-state={c.id === open ? "selected" : undefined}
                  data-cos="row:programs.client"
                  className="cursor-pointer"
                  onClick={() => setOpen(c.id)}
                >
                  <TableCell>
                    <span className="flex items-center gap-2">
                      <Faces client={c} />
                      <span className="flex flex-col items-start">
                        <Pressable
                          className="text-left font-medium"
                          press={{ onClick: () => setOpen(c.id) }}
                        >
                          {c.name}
                        </Pressable>
                        {c.people.length > 1 ? (
                          <span className="text-sm text-muted-foreground">
                            {t("gym.programs.clients.nPeople", { n: c.people.length })}
                          </span>
                        ) : null}
                      </span>
                    </span>
                  </TableCell>
                  <TableCell className="max-md:hidden">{daysLine(c.days)}</TableCell>
                  <TableCell>
                    {c.now ? (
                      <span className="flex flex-col">
                        {c.now.title}
                        <span className="text-sm text-muted-foreground">
                          {t("gym.programs.clients.weekOf", {
                            week: c.now.week ?? 1,
                            weeks: c.now.weeks,
                          })}
                        </span>
                      </span>
                    ) : (
                      <span className="text-muted-foreground">
                        {t("gym.programs.clients.noProgram")}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="max-lg:hidden">
                    {c.upNext
                      ? c.upNext.date
                        ? c.upNext.date === today
                          ? t("gym.programs.clients.today")
                          : dayLine(c.upNext.date)
                        : sessionName(c.upNext)
                      : ""}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {!list.isPending && clients.length === 0 ? (
            <p className="py-6 text-sm text-muted-foreground">{t("gym.programs.clients.none")}</p>
          ) : null}
        </div>
      </div>
      {client ? (
        <DockPanel
          key={client.id}
          title={
            <span className="flex items-center gap-2">
              <Faces client={client} size="sm" />
              {client.name}
            </span>
          }
          line={
            client.people.length > 1 ? client.people.map((p) => p.name ?? "").join(", ") : undefined
          }
          onClose={() => setOpen(null)}
        >
          <div className="flex flex-col gap-6" data-cos="part:programs.client.panel">
            <Field className="grid gap-1.5">
              <FieldLabel>{t("gym.programs.clients.trainingDays")}</FieldLabel>
              <ToggleGroup
                type="multiple"
                variant="outline"
                size="sm"
                aria-label={t("gym.programs.clients.trainingDays")}
                className="flex-wrap"
                disabled={update.isPending}
                value={client.days.map(String)}
                onValueChange={(v) => {
                  const days = v.map(Number).sort((a, b) => a - b);
                  const was = client.days;
                  setDaysSet((d) => ({ ...d, [client.id]: days }));
                  void update
                    .mutateAsync({ clientId: client.id, days })
                    .catch((error: { message?: string }) => {
                      setDaysSet((d) => ({ ...d, [client.id]: was }));
                      setSaid(error.message ?? t("gym.programs.clients.daysNotSaved"));
                    })
                    .then(reread);
                }}
              >
                {DAYS.map((d) => (
                  <ToggleGroupItem
                    key={d}
                    value={String(d)}
                    className="px-2.5"
                    aria-label={dayName(d)}
                  >
                    {dayName(d, true)}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              {client.days.length ? null : (
                <span className="text-sm text-muted-foreground">
                  {t("gym.programs.clients.noSetDays")}
                </span>
              )}
            </Field>
            <section className="flex flex-col gap-3">
              <h3 className="text-sm font-semibold">{t("gym.programs.clients.program")}</h3>
              {mine.map((p) => {
                const now = p === client.now;
                return (
                  <div
                    key={`${p.programId}:${p.startDate}`}
                    className={cn(
                      "flex flex-col gap-3 rounded-md border p-3",
                      now && "border-foreground",
                    )}
                    data-cos="part:programs.client.program"
                  >
                    <div className="flex flex-col">
                      <span className="text-sm text-muted-foreground">
                        {now
                          ? t("gym.programs.clients.nowWeek", {
                              week: p.week ?? 1,
                              weeks: p.weeks,
                            })
                          : t("gym.programs.clients.nextStarts", {
                              date: formatDay(p.startDate, { year: false }),
                            })}
                      </span>
                      <span className="text-base font-semibold">{p.title}</span>
                      <span className="text-sm text-muted-foreground">
                        {now && p.endDate
                          ? t("gym.programs.clients.ends", {
                              date: formatDay(p.endDate, { year: false }),
                            })
                          : plural(p.weeks, "week")}
                      </span>
                    </div>
                    <Button
                      variant={now ? "default" : "outline"}
                      className="self-start"
                      aria-label={t("gym.programs.clients.editNamed", { name: p.title })}
                      onClick={() =>
                        setWriting({
                          programId: p.programId,
                          week: now ? (client.upNext?.week ?? p.week ?? 1) - 1 : 0,
                          session: now ? (client.upNext?.position ?? 0) : 0,
                        })
                      }
                    >
                      {t("gym.programs.clients.editProgram")}
                    </Button>
                  </div>
                );
              })}
              <Button
                variant="outline"
                className="self-start"
                disabled={!today}
                onClick={() => {
                  if (!today) return;
                  setAdded(null);
                  setNext({
                    clientId: client.id,
                    from: nextStart(mine.at(-1)?.endDate ?? null, today),
                  });
                }}
              >
                <PlusIcon aria-hidden />
                {mine.length
                  ? t("gym.programs.plan.nextProgram")
                  : t("gym.programs.plan.addProgram")}
              </Button>
            </section>
            {progressHooks ? (
              <section className="flex flex-col gap-2">
                {client.people.map((p) => (
                  <Button
                    key={p.id}
                    variant="outline"
                    className="self-start"
                    onClick={() => setProgressOf(p)}
                  >
                    {t("gym.results.seeProgress", { name: p.name ?? "" })}
                  </Button>
                ))}
              </section>
            ) : null}
            {client.now && sessions.length ? (
              <section className="flex flex-col gap-2">
                <h3 className="text-sm font-semibold">{t("gym.programs.clients.sessions")}</h3>
                <ul className="flex flex-col divide-y rounded-md border">
                  {sessions.map((s) => {
                    const marked = s.people.filter((p) => p.state !== "planned");
                    const first = marked[0];
                    const when = first?.on ?? s.date;
                    const done = s.people.filter((p) => p.state === "done").length;
                    const programId = client.now?.programId ?? "";
                    return (
                      <li key={`${s.week}:${s.position}`}>
                        <Pressable
                          className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-muted"
                          press={{
                            "aria-label": t("gym.programs.clients.openSession", {
                              name: sessionName(s),
                              week: s.week,
                            }),
                            onClick: () =>
                              setWriting({ programId, week: s.week - 1, session: s.position }),
                          }}
                        >
                          <span className="flex flex-col">
                            <span className="font-medium">
                              {when
                                ? when === today && !first
                                  ? t("gym.programs.clients.today")
                                  : dayLine(when)
                                : t("gym.programs.clients.next")}
                            </span>
                            <span className="text-muted-foreground">
                              {t("gym.programs.clients.sessionWeek", {
                                name: sessionName(s),
                                week: s.week,
                              })}
                            </span>
                          </span>
                          <span
                            className={cn(
                              "shrink-0 text-right",
                              !first || first.state === "skipped" ? "text-muted-foreground" : "",
                            )}
                          >
                            {!first
                              ? t("gym.programs.clients.planned")
                              : s.people.length > 1
                                ? t("gym.programs.clients.nOfDone", {
                                    done,
                                    n: s.people.length,
                                  })
                                : first.state === "done"
                                  ? t("gym.programs.done")
                                  : t("gym.programs.skipped")}
                          </span>
                        </Pressable>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ) : null}
          </div>
        </DockPanel>
      ) : null}
      {next && nextFor && thisWeek ? (
        <ClientProgramPalette
          programs={programs}
          clientId={nextFor.id}
          clientName={nextFor.name}
          clientNames={new Map(clients.map((c) => [c.id, c.name]))}
          starts={next.from}
          earliest={thisWeek}
          theirs={[...(nextFor.now ? [nextFor.now] : []), ...nextFor.next]}
          onAdded={(out) => {
            setOpen(next.clientId);
            setAdded({ ...out, clientId: next.clientId });
            setNext(null);
            void reread();
          }}
          onClose={() => setNext(null)}
        />
      ) : null}
      <AddClient
        programs={programs}
        open={adding}
        onOpenChange={setAdding}
        onAdded={(id) => {
          setAdding(false);
          setOpen(id);
          void list.refetch?.();
        }}
      />
      {added || said ? (
        <div
          className="fixed right-6 bottom-6 z-30 flex items-center gap-6 rounded-lg border border-border bg-background px-5 py-4 shadow-lg phone:inset-x-4 phone:right-4"
          role="status"
          data-cos="part:programs.clients.toast"
        >
          <span className="text-sm font-medium text-foreground">
            {said ??
              t("gym.programs.plan.added", {
                name: added?.title ?? "",
                date: formatDay(added?.startDate ?? ""),
              })}
          </span>
          {added && !said ? (
            <Pressable
              className="text-sm font-medium text-foreground underline underline-offset-2"
              press={{ onClick: () => void takeBack() }}
            >
              {t("gym.programs.builder.undo")}
            </Pressable>
          ) : null}
        </div>
      ) : null}
    </SideDock>
  );
}

interface NewPerson {
  key: number;
  givenName: string;
  familyName: string;
  /** Someone already on file, chosen from the matches under the name. */
  onFile: { id: string; name: string } | null;
}

/** One person of a new client: their name, and the people on file it matches. */
function PersonFields({
  programs,
  person,
  n,
  several,
  onChange,
  onRemove,
}: {
  programs: Pick<ProgramsHooks, "usePeople">;
  person: NewPerson;
  n: number;
  several: boolean;
  onChange: (next: NewPerson) => void;
  onRemove: () => void;
}) {
  const typed = `${person.givenName} ${person.familyName}`.trim();
  const found = programs.usePeople(person.onFile ? "" : typed);
  const matches = person.onFile ? [] : (found.data?.items ?? []).slice(0, 4);
  const first = `client-first-${person.key}`;
  const last = `client-last-${person.key}`;
  return (
    <fieldset className="flex flex-col gap-3" data-cos="part:programs.clients.person">
      {several ? (
        <legend className="flex w-full items-center justify-between text-sm font-semibold">
          {t("gym.programs.clients.personN", { n })}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t("gym.programs.clients.removePerson", { n })}
            onClick={onRemove}
          >
            <XIcon aria-hidden />
          </Button>
        </legend>
      ) : null}
      <div className="grid grid-cols-2 gap-3 phone:grid-cols-1">
        <Field need="required" missing={t("gym.programs.clients.firstNameNeeded")}>
          <FieldLabel htmlFor={first}>{t("gym.programs.clients.firstName")}</FieldLabel>
          <Input
            id={first}
            value={person.onFile ? person.onFile.name : person.givenName}
            autoComplete="off"
            onChange={(e) => onChange({ ...person, onFile: null, givenName: e.target.value })}
          />
        </Field>
        {person.onFile ? null : (
          <Field need="optional">
            <FieldLabel htmlFor={last}>{t("gym.programs.clients.lastName")}</FieldLabel>
            <Input
              id={last}
              value={person.familyName}
              autoComplete="off"
              onChange={(e) => onChange({ ...person, familyName: e.target.value })}
            />
          </Field>
        )}
      </div>
      {matches.length ? (
        <div className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">{t("gym.programs.clients.onFile")}</span>
          <ul className="flex flex-col">
            {matches.map((p) => (
              <li key={p.id}>
                <Button
                  type="button"
                  className="w-full justify-start"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    onChange({
                      ...person,
                      givenName: "",
                      familyName: "",
                      onFile: { id: p.id, name: p.name ?? p.email ?? p.id },
                    })
                  }
                >
                  {p.name ?? p.email ?? p.id}
                  {p.name && p.email ? (
                    <span className="text-muted-foreground">{p.email}</span>
                  ) : null}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </fieldset>
  );
}

const blank = (key: number): NewPerson => ({ key, givenName: "", familyName: "", onFile: null });

/** "Add client": one person, or each person of a small group, and the days they train. */
function AddClient({
  programs,
  open,
  onOpenChange,
  onAdded,
}: {
  programs: Pick<ProgramsHooks, "useAddClient" | "usePeople">;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdded: (clientId: string) => void;
}) {
  const [people, setPeople] = useState<NewPerson[]>([blank(0)]);
  const [name, setName] = useState("");
  const [days, setDays] = useState<number[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  // Who the host says a new person may be (person.createWith's refusal), until the coach answers.
  const [onFile, setOnFile] = useState<string[] | null>(null);
  const add = programs.useAddClient();
  const ready = people.every((p) => p.onFile || p.givenName.trim());
  const save = async (allowDuplicates = false) => {
    if (!ready || add.isPending) return;
    try {
      const made = await add.mutateAsync({
        ...(allowDuplicates ? { allowDuplicates: true } : {}),
        people: people.map((p) =>
          p.onFile
            ? p.onFile
            : { givenName: p.givenName, ...(p.familyName ? { familyName: p.familyName } : {}) },
        ),
        ...(people.length > 1 && name.trim() ? { name } : {}),
        days,
      });
      setPeople([blank(0)]);
      setName("");
      setDays([]);
      setProblem(null);
      setOnFile(null);
      onAdded(made.id);
    } catch (error) {
      const details = (error as { details?: { rule?: string; people?: { title: string }[] } })
        .details;
      if (details?.rule === "possible_duplicates" && details.people?.length) {
        setProblem(null);
        setOnFile(details.people.map((p) => p.title));
        return;
      }
      setOnFile(null);
      setProblem((error as { message?: string }).message ?? t("gym.programs.clients.notAdded"));
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-cos="part:programs.clients.add">
        <Form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <DialogHeader>
            <DialogTitle>{t("gym.programs.clients.add")}</DialogTitle>
          </DialogHeader>
          {people.map((p, i) => (
            <PersonFields
              key={p.key}
              programs={programs}
              person={p}
              n={i + 1}
              several={people.length > 1}
              onChange={(next) => setPeople(people.map((x) => (x.key === p.key ? next : x)))}
              onRemove={() => setPeople(people.filter((x) => x.key !== p.key))}
            />
          ))}
          {people.length < 6 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="self-start text-muted-foreground"
              onClick={() =>
                setPeople([...people, blank(Math.max(...people.map((p) => p.key)) + 1)])
              }
            >
              <PlusIcon aria-hidden />
              {t("gym.programs.clients.addPerson")}
            </Button>
          ) : null}
          {people.length > 1 ? (
            <Field need="optional">
              <FieldLabel htmlFor="client-group-name">
                {t("gym.programs.clients.groupName")}
              </FieldLabel>
              <Input
                id="client-group-name"
                value={name}
                maxLength={80}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
          ) : null}
          <Field need="optional">
            <FieldLabel>{t("gym.programs.clients.trainingDays")}</FieldLabel>
            <ToggleGroup
              type="multiple"
              variant="outline"
              size="sm"
              aria-label={t("gym.programs.clients.trainingDays")}
              className="flex-wrap"
              value={days.map(String)}
              onValueChange={(v) => setDays(v.map(Number).sort((a, b) => a - b))}
            >
              {DAYS.map((d) => (
                <ToggleGroupItem
                  key={d}
                  value={String(d)}
                  className="px-2.5"
                  aria-label={dayName(d)}
                >
                  {dayName(d, true)}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </Field>
          {problem ? <FieldError>{problem}</FieldError> : null}
          {onFile ? (
            <Alert data-cos="part:programs.clients.add.onFile">
              <AlertDescription>
                {t("gym.programs.clients.mayBeOnFile", { names: onFile.join(", ") })}
              </AlertDescription>
              <AlertAction>
                <Button type="button" variant="outline" size="sm" onClick={() => void save(true)}>
                  {t("gym.programs.clients.addAnyway")}
                </Button>
              </AlertAction>
            </Alert>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("gym.programs.cancel")}
            </Button>
            <Button type="submit" disabled={add.isPending}>
              {t("gym.programs.clients.add")}
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
