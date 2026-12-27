// A person's health checks on their page (stage 177), for the people who read health answers: what
// each waits for or until when they are OK to train, and the way to it. Its answers and letters are
// on the check's own page, where opening them is kept.
import { say } from "@composable-os/client";
import type { CoreOutput } from "@composable-os/core";
import { Button } from "@composable-os/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@composable-os/ui/components/card";
import { FieldError } from "@composable-os/ui/components/field";
import { Link } from "@tanstack/react-router";
import { useBusinessZone } from "#/components/people/hold-access";
import { formatDate, holdDay } from "#/lib/format";
import { errorMessage, useOp } from "#/lib/query";
import { useReadsHealth } from "./health-access.ts";

type Check = CoreOutput<"health.check.list">["items"][number];

/** Where one is up to, in a line. */
export function checkWords(check: Check, zone: string | undefined): string {
  if (check.since) {
    return check.what === "letter"
      ? "A doctor's letter to read"
      : check.what === "words"
        ? "They told you how they are"
        : "Their answers to read";
  }
  if (check.held) {
    if (check.until) return `Time off until ${holdDay(check.until, zone)}`;
    return check.wants === "letter"
      ? "Waiting for their doctor's letter"
      : check.wants === "words"
        ? "Waiting to hear how they are"
        : "On hold until it is read";
  }
  return check.goodUntil ? `OK to train until ${formatDate(check.goodUntil)}` : "OK to train";
}

export function PersonHealth({ personId }: { personId: string }) {
  const reads = useReadsHealth();
  const list = useOp("health.check.list", { personId }, { enabled: reads });
  const zone = useBusinessZone();
  if (!reads) return null;
  if (list.isError) return <FieldError>{errorMessage(list.error)}</FieldError>;
  if (!list.data?.items.length) return null;
  return (
    <Card data-cos="part:person.health">
      <CardHeader>
        <CardTitle>Health</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="divide-y">
          {list.data.items.map((check) => (
            <li key={check.id} className="flex flex-wrap items-center gap-3 py-2">
              <div className="grid min-w-0 flex-1 gap-0.5">
                <p className="text-sm font-medium">{checkWords(check, zone)}</p>
                {check.coachLine ? (
                  <p className="text-sm text-muted-foreground">
                    {say("What {term:staffmembers} read: {line}", { line: check.coachLine })}
                  </p>
                ) : null}
              </div>
              <Button asChild variant="outline" size="sm" className="max-md:h-11">
                <Link to="/health/$id" params={{ id: check.id }}>
                  {check.since ? "Read it" : "Open"}
                </Link>
              </Button>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
