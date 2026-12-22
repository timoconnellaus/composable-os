// The class program builder (stage 93 step 21, ADR 1300; gym.figcraft, Programs page, "Class
// builder") as its frames draw it: the Programs pack's own ClassBuilder, mounted with the pack's
// real hooks over a host whose every answer is the fixture's (class-builder.fixture.ts), read at
// once so the first picture is the screen and not its loading. Where the frame has the builder
// (a week, a menu open, a drag held) is `ClassBuilderShown`, which the app never gives.
import {
  createProgramsHooks,
  PROGRAMS_HOOKS_CALL,
  type ProgramsOperations,
  type SaveState,
} from "@composable-os/pack-programs/client";
import { useEffect, useMemo, useState } from "react";
import { ClassBuilder } from "../../../../packs/programs/blocks/programs-builder/class-builder.tsx";
import {
  type ClassBuilderShown,
  ClassBuilderShownProvider,
} from "../../../../packs/programs/blocks/programs-builder/class-session.tsx";
import { type Answers, fakeClient } from "../../src/fake.ts";

export interface ClassBuilderScreenProps {
  /** The host's answers, by operation. */
  answers: Answers<ProgramsOperations>;
  programId: string;
  /** The working copy's save state as the frame shows it (Not saved: refused). */
  state?: SaveState;
  shown?: ClassBuilderShown;
}

/**
 * The app's React Query as far as the pack's hooks use it, answering each query from `answers`
 * at once (the fake client's key is `["preview", operation, input]`).
 */
function answeredAtOnce(answers: Answers<ProgramsOperations>) {
  const held = answers as Record<string, unknown>;
  return {
    useQuery<T>(options: {
      queryKey: readonly unknown[];
      queryFn: () => Promise<T>;
      enabled?: boolean;
    }) {
      const [, name, input] = options.queryKey;
      const answer = typeof name === "string" ? held[name] : undefined;
      const data =
        options.enabled === false
          ? undefined
          : ((typeof answer === "function" ? (answer as (i: unknown) => unknown)(input) : answer) as
              | T
              | undefined);
      return { data, isPending: false, error: null, refetch: () => undefined };
    },
    useMutation<I, O>(options: {
      mutationKey: readonly unknown[];
      mutationFn: (input: I) => Promise<O>;
    }) {
      return {
        mutate: (input: I) => void options.mutationFn(input),
        mutateAsync: options.mutationFn,
        data: undefined,
        isPending: false,
        error: null,
      };
    },
    useState,
    useEffect,
  };
}

export function ClassBuilderScreen({ answers, programId, state, shown }: ClassBuilderScreenProps) {
  const programs = useMemo(
    () =>
      createProgramsHooks(
        answeredAtOnce(answers),
        fakeClient<ProgramsOperations>(PROGRAMS_HOOKS_CALL, answers),
      ),
    [answers],
  );
  const copy = programs.useWorkingCopy(programId);
  return (
    <ClassBuilderShownProvider value={shown ?? {}}>
      <ClassBuilder
        programs={programs}
        programId={programId}
        copy={state ? { ...copy, state } : copy}
        backHref="#"
      />
    </ClassBuilderShownProvider>
  );
}
