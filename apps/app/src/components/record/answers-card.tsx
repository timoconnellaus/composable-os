// A form's answers on an answer's record page (stage 29): for an object that keeps them (an intake
// submission, `answersField`), each question the person was shown, in the form's order and in the
// words of the version they answered, with what they answered in words, and the form's headings
// between them. The host reads them against that version (`intake.answers`); this card only shows
// them. A record page (screen-standards R1, R5; U14: never "4 answers" for what was asked).
import { Card, CardContent, CardHeader, CardTitle } from "@composable-os/ui/components/card";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { ErrorState } from "#/components/empty-state";
import { useOp } from "#/lib/query";

export function AnswersCard({ object, id }: { object: string; id: string }) {
  const answers = useOp("intake.answers", { object, id });
  return (
    <Card data-testid="answers-card">
      <CardHeader>
        <CardTitle className="text-base">Answers</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4 text-sm">
        {answers.isPending ? (
          <Skeleton className="h-32" />
        ) : answers.error ? (
          <ErrorState
            title="Could not load the answers"
            error={answers.error}
            onRetry={() => void answers.refetch()}
          />
        ) : !answers.data.lines.length ? (
          <p className="text-muted-foreground">
            {answers.data.version === null
              ? "The form these answers were given to is no longer kept."
              : "The form asked nothing."}
          </p>
        ) : (
          <div className="grid gap-3">
            {answers.data.lines.map((line) =>
              line.kind === "heading" ? (
                <h3 key={line.key} className="pt-2 font-medium first:pt-0">
                  {line.text}
                </h3>
              ) : (
                <dl key={line.key} className="grid gap-0.5" data-answer={line.key}>
                  <dt className="text-muted-foreground">{line.question}</dt>
                  <dd className="whitespace-pre-line break-words">
                    {line.answer ?? <span className="text-muted-foreground">Not answered</span>}
                  </dd>
                </dl>
              ),
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
