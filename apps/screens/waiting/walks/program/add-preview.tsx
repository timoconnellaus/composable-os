// What is about to be added, faded in its place in the session, with its own Add.
import { Button } from "@composable-os/ui/components/button";
import type { Found } from "./palette.tsx";
import { ExerciseLines, PartLines } from "./pieces.tsx";

export function AddPreview({ found, onKeep }: { found: Found; onKeep: () => void }) {
  const only = found.parts.length === 1 ? found.parts[0] : undefined;
  return (
    <section
      data-preview
      aria-label={`${found.name}, not added yet`}
      className="flex flex-col gap-2 rounded-lg border-2 border-dashed border-foreground/50 p-3"
    >
      <div className="flex items-center gap-3">
        <span className="min-w-0 flex-1 font-semibold opacity-50">{found.name}</span>
        <span className="text-sm opacity-50">
          {found.kind === "session" ? found.about : only?.how}
        </span>
        <Button size="sm" aria-label={`Add ${found.name} here`} onClick={onKeep}>
          Add
        </Button>
      </div>
      {only && found.kind !== "session" ? (
        found.kind === "library" ? (
          <div className="opacity-50">
            <ExerciseLines part={only} />
          </div>
        ) : null
      ) : (
        <div className="flex flex-col gap-2 opacity-50">
          {found.parts.map((p) => (
            <PartLines key={p.id} part={p} />
          ))}
        </div>
      )}
    </section>
  );
}
