// History and progress (stage 41): per exercise, a person's sets over time and their bests; per
// program, sessions done against planned. For a member (themselves) or a coach (`personId`).
// Built on the web base layer. The sets and the bests are worked out by the host
// (`useProgress`, `useHistory`); this lays them out. Under them, their goals, tests and body scans
// (stage 172), for an app whose hooks have them.

import type { ProgramsHooks } from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "../ui-card/card.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui-table/table.tsx";
import { hasResults, Results, type ResultsHooks } from "./results.tsx";

const best = (b: {
  load: number | null;
  reps: number | null;
  seconds: number | null;
  metres?: number | null | undefined;
}) =>
  [
    typeof b.metres === "number" ? `${b.metres} m` : null,
    b.load !== null ? `${b.load} kg` : null,
    b.reps !== null ? `${b.reps} reps` : null,
    b.seconds !== null ? `${b.seconds} s` : null,
  ]
    .filter(Boolean)
    .join(" · ") || "—";

export type ProgressHooks = Pick<ProgramsHooks, "useHistory" | "useProgress"> &
  Partial<ResultsHooks>;

export function Progress({ programs, personId }: { programs: ProgressHooks; personId?: string }) {
  const progress = programs.useProgress(personId ? { personId } : {});
  const [exercise, setExercise] = useState<string | null>(null);
  if (progress.isPending) return <PageSkeleton inPage shape="table" label="progress" />;
  if (progress.error || !progress.data) return <FieldError>We could not load progress.</FieldError>;
  return (
    <div className="grid gap-4" data-testid="progress">
      <Card>
        <CardHeader>
          <CardTitle>Programs</CardTitle>
        </CardHeader>
        <CardContent>
          {progress.data.own ? (
            <p className="mb-1 text-sm">
              {t("gym.own.ownWorkoutsDone", { count: progress.data.own })}
            </p>
          ) : null}
          {progress.data.assignments.length ? (
            <ul className="grid gap-1 text-sm">
              {progress.data.assignments.map((a) => (
                <li key={a.id}>
                  {a.title}: {a.done} done, {a.skipped} skipped, {a.planned} to come, of{" "}
                  {a.sessions}
                </li>
              ))}
            </ul>
          ) : progress.data.own ? null : (
            <EmptyState title="No program yet." />
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("gym.results.bestLifts")}</CardTitle>
        </CardHeader>
        <CardContent>
          {progress.data.exercises.length ? (
            <Table className="w-full text-sm">
              <TableHeader className="text-left text-xs text-muted-foreground">
                <TableRow>
                  <TableHead>Exercise</TableHead>
                  <TableHead>Sets</TableHead>
                  <TableHead>Since</TableHead>
                  <TableHead>Best</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {progress.data.exercises.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell>{e.name}</TableCell>
                    <TableCell>{e.sets}</TableCell>
                    <TableCell>{e.first}</TableCell>
                    <TableCell>{best(e.best)}</TableCell>
                    <TableCell>
                      <Button
                        size="xs"
                        variant="ghost"
                        onClick={() => setExercise(exercise === e.id ? null : e.id)}
                      >
                        History
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <EmptyState title={t("gym.results.noLifts")} />
          )}
          {progress.data.capped ? (
            <p className="text-xs">Worked out over the latest sets only.</p>
          ) : null}
        </CardContent>
      </Card>
      {exercise ? (
        <History programs={programs} exerciseId={exercise} {...(personId ? { personId } : {})} />
      ) : null}
      {hasResults(programs) ? (
        <Results programs={programs} personId={personId} progress={progress.data} />
      ) : null}
    </div>
  );
}

export function History({
  programs,
  exerciseId,
  personId,
}: {
  programs: Pick<ProgramsHooks, "useHistory" | "useProgress">;
  exerciseId: string;
  personId?: string;
}) {
  const history = programs.useHistory({ exerciseId, ...(personId ? { personId } : {}) });
  if (history.isPending) return <PageSkeleton inPage shape="table" label="history" />;
  if (!history.data) return <FieldError>We could not load this exercise's history.</FieldError>;
  return (
    <Card data-testid="history">
      <CardHeader>
        <CardTitle>{history.data.exercise.name}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-2 text-sm">
        <p>Best: {best(history.data.best)}</p>
        <Table className="w-full">
          <TableHeader className="text-left text-xs text-muted-foreground">
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Set</TableHead>
              <TableHead>Level</TableHead>
              <TableHead>Target</TableHead>
              <TableHead>Done</TableHead>
              <TableHead>RPE</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {history.data.sets.map((s) => (
              <TableRow key={s.id}>
                <TableCell>{s.date}</TableCell>
                <TableCell>{s.setNumber}</TableCell>
                <TableCell>{s.level ?? ""}</TableCell>
                <TableCell>
                  {[
                    s.target.reps,
                    s.target.seconds !== null ? `${s.target.seconds}s` : null,
                    s.target.load !== null ? `${s.target.load}kg` : null,
                  ]
                    .filter((v) => v !== null)
                    .join(" ")}
                </TableCell>
                <TableCell>
                  {[
                    s.actual.reps,
                    s.actual.seconds !== null ? `${s.actual.seconds}s` : null,
                    s.actual.load !== null ? `${s.actual.load}kg` : null,
                  ]
                    .filter((v) => v !== null)
                    .join(" ")}
                </TableCell>
                <TableCell>{s.rpe ?? ""}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
