// What can be added to a session, in a panel beside it: the gym's library, and any other program's
// sessions and blocks. One pressed is shown first; Add puts it where Add was pressed.
import { Button } from "@composable-os/ui/components/button";
import { Input } from "@composable-os/ui/components/input";
import { DockPanel } from "@composable-os/ui/components/side-dock";
import { Tabs, TabsList, TabsTrigger } from "@composable-os/ui/components/tabs";
import { cn } from "@composable-os/ui/lib/utils";
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { listed } from "../model.ts";
import { countOf, linesOf, type Part, type Saved, type Source, weeksOf } from "./model.ts";
import { PartLines } from "./pieces.tsx";

interface Found {
  id: string;
  kind: Saved["kind"];
  name: string;
  /** Who saved it, or where it is. */
  from: string;
  parts: Part[];
}

const exercisesIn = (parts: Part[]) => {
  const n = countOf(parts);
  return `${n} ${n === 1 ? "exercise" : "exercises"}`;
};
const matches = (f: Found, q: string) =>
  [
    f.name,
    ...f.parts.flatMap((p) => [
      p.name,
      ...p.exercises.map((e) => e.name),
      ...linesOf(p).map((e) => e.name),
    ]),
  ].some((x) => x.toLowerCase().includes(q));

/** A program's sessions, each with its blocks after it. */
const sessionsOf = ({ program: p, schedule }: Source): Found[] =>
  p.phases.flatMap((phase, i) =>
    schedule.sessions.flatMap((d): Found[] => {
      const parts = phase.sessions[d.key] ?? [];
      return parts.length
        ? [
            {
              id: `${p.id}-${i}-${d.key}`,
              kind: "session",
              name: d.name,
              from: `${p.name}, ${phase.name}`,
              parts,
            },
          ]
        : [];
    }),
  );
const blocksOf = (s: Found): Found[] =>
  s.parts.map((part) => ({
    id: `${s.id}-${part.id}`,
    kind: "block",
    name: part.name,
    from: `${s.from}, ${s.name}`,
    parts: [part],
  }));

function Rows({ found, onOpen }: { found: Found[]; onOpen: (f: Found) => void }) {
  return (
    <ul className="flex flex-col rounded-md border">
      {found.map((f) => (
        <li key={f.id} className="border-b last:border-b-0">
          <button
            type="button"
            className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => onOpen(f)}
          >
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-medium">{f.name}</span>
              <span className="truncate text-muted-foreground">
                {listed(f.parts.flatMap((p) => p.exercises.map((e) => e.name)))}
              </span>
            </span>
            <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
          </button>
        </li>
      ))}
    </ul>
  );
}

const Heading = ({ children }: { children: string }) => (
  <h3 className="text-sm font-semibold">{children}</h3>
);

export function Picker({
  place,
  library,
  programs: all,
  current,
  onAdd,
  onNew,
  onClose,
}: {
  /** Where it goes: "Monday, after A". */
  place: string;
  library: Saved[];
  programs: Source[];
  /** The one being written: first, as "This program". */
  current: string;
  onAdd: (parts: Part[], name: string) => void;
  onNew: () => void;
  onClose: () => void;
}) {
  const programs = [...all].sort(
    (a, b) => Number(b.program.id === current) - Number(a.program.id === current),
  );
  const [tab, setTab] = useState("library");
  const [query, setQuery] = useState("");
  const [program, setProgram] = useState<string | null>(null);
  const [seen, setSeen] = useState<Found | null>(null);
  const q = query.trim().toLowerCase();
  const saved = library
    .map((s): Found => ({ ...s, from: `Saved by ${s.by}` }))
    .filter((f) => !q || matches(f, q));
  const blocks = saved.filter((f) => f.kind === "block");
  const sessions = saved.filter((f) => f.kind === "session");
  const opened = programs.find((p) => p.program.id === program);
  const inPrograms = q
    ? programs.flatMap((p) => sessionsOf(p).flatMap(blocksOf)).filter((f) => matches(f, q))
    : [];
  const nothing = (
    <p className="py-6 text-center text-sm text-muted-foreground">
      No matches for “{query.trim()}”
    </p>
  );
  const back = (words: string, press: () => void) => (
    <Button variant="ghost" size="sm" className="-ml-2 self-start" onClick={press}>
      <ChevronLeftIcon />
      {words}
    </Button>
  );
  return (
    <DockPanel
      title="Add to session"
      line={place}
      focus="find-part"
      onClose={onClose}
      {...(seen
        ? {
            footer: (
              <Button
                className="flex-1"
                onClick={() => {
                  onAdd(
                    seen.parts,
                    seen.kind === "session" && !seen.from.startsWith("Saved by")
                      ? `${seen.name}'s session`
                      : seen.name,
                  );
                  setSeen(null);
                }}
              >
                Add
              </Button>
            ),
          }
        : {})}
    >
      {seen ? (
        <div className="flex flex-col gap-3">
          {back("Back", () => setSeen(null))}
          <div className="flex flex-col">
            {seen.kind === "session" ? (
              <h3 className="text-base font-semibold">{seen.name}</h3>
            ) : null}
            <span className="text-sm text-muted-foreground">
              {[seen.from, exercisesIn(seen.parts)].join(" · ")}
            </span>
          </div>
          {seen.parts.map((p) => (
            <PartLines key={p.id} part={p} />
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <Input
            id="find-part"
            type="search"
            aria-label="Search"
            placeholder="Search blocks, sessions and exercises"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList className="w-full">
              <TabsTrigger value="library" className="flex-1">
                Library
              </TabsTrigger>
              <TabsTrigger value="programs" className="flex-1">
                Programs
              </TabsTrigger>
            </TabsList>
          </Tabs>
          {tab === "library" ? (
            <>
              {blocks.length ? (
                <section className="flex flex-col gap-2">
                  <Heading>Blocks</Heading>
                  <Rows found={blocks} onOpen={setSeen} />
                </section>
              ) : null}
              {sessions.length ? (
                <section className="flex flex-col gap-2">
                  <Heading>Sessions</Heading>
                  <Rows found={sessions} onOpen={setSeen} />
                </section>
              ) : null}
              {saved.length ? null : nothing}
            </>
          ) : q ? (
            inPrograms.length ? (
              programs.map(({ program: p }) => {
                const here = inPrograms.filter((f) => f.id.startsWith(`${p.id}-`));
                return here.length ? (
                  <section key={p.id} className="flex flex-col gap-2">
                    <Heading>{p.name}</Heading>
                    <Rows found={here} onOpen={setSeen} />
                  </section>
                ) : null;
              })
            ) : (
              nothing
            )
          ) : opened ? (
            <>
              {back("Programs", () => setProgram(null))}
              <h3 className="text-base font-semibold">{opened.program.name}</h3>
              {sessionsOf(opened).map((s) => (
                <section key={s.id} className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <Heading>{`${s.from.split(", ")[1]}, ${s.name}`}</Heading>
                    <Button variant="outline" size="sm" onClick={() => setSeen(s)}>
                      Whole session
                    </Button>
                  </div>
                  <Rows found={blocksOf(s)} onOpen={setSeen} />
                </section>
              ))}
            </>
          ) : (
            <ul className="flex flex-col rounded-md border">
              {programs.map(({ program: p, schedule }) => (
                <li key={p.id} className="border-b last:border-b-0">
                  <button
                    type="button"
                    className={cn(
                      "flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-sm outline-none",
                      "hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
                    )}
                    onClick={() => setProgram(p.id)}
                  >
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="font-medium">{p.name}</span>
                      <span className="text-muted-foreground">
                        {p.id === current
                          ? "This program"
                          : `${schedule.name}, ${weeksOf(p)} weeks`}
                      </span>
                    </span>
                    <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Button variant="outline" className="self-start" onClick={onNew}>
            <PlusIcon />
            New block
          </Button>
        </div>
      )}
    </DockPanel>
  );
}
