// What a tempo's four counts mean, under the field while one is typed.
import { cn } from "@composable-os/ui/lib/utils";
import { FIELDS, fitsTempo, TEMPO_COUNTS } from "./model.ts";

export function TempoGuide({
  typed,
  wrong,
}: {
  typed: string;
  /** What is wrong with it, in words. */
  wrong: string | undefined;
}) {
  const text = typed.trim().toUpperCase();
  return (
    <div className="flex flex-col gap-2 text-center">
      <dl className="grid grid-cols-4">
        {TEMPO_COUNTS.map(({ id, name }, i) => (
          <div key={id} className="flex flex-col">
            <dt className="text-xs text-muted-foreground">{name}</dt>
            <dd
              className={cn(
                "text-xl tabular-nums",
                text[i] ? "font-semibold" : "text-muted-foreground/60",
                text[i] && !fitsTempo(text[i], i) && "text-destructive",
              )}
            >
              {text[i] ?? FIELDS.tempo.example[i]}
            </dd>
          </div>
        ))}
      </dl>
      {wrong ? (
        <p role="alert" className="text-xs text-destructive">
          {wrong}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">Seconds. X is as fast as you can.</p>
      )}
    </div>
  );
}
