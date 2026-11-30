// Demo data (Settings → Your business → General, beside sample data): load the demo gym, a
// business's worth of fictional records made through the host's own operations as you, and clear
// it again. A load is thousands of calls, so the page steps the job (`demo.step`) until it says
// loaded, showing how far it has got; Clear steps `demo.clear` the same way. The host refuses a
// load on a live client and asks for confirmation on a client that already holds people.

import { Alert, AlertDescription } from "@composable-os/ui/components/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@composable-os/ui/components/alert-dialog";
import { Button } from "@composable-os/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@composable-os/ui/components/card";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { callOp } from "#/lib/operations";
import { errorMessage, useOp } from "#/lib/query";

type Dataset = NonNullable<ReturnType<typeof useOp<"demo.status">>["data"]>["datasets"][number];

export function DemoDataCard() {
  const status = useOp("demo.status", {});
  const queryClient = useQueryClient();
  const [running, setRunning] = useState<null | {
    verb: "load" | "clear";
    done: number;
    total: number;
  }>(null);
  const [asking, setAsking] = useState<null | "load" | "clear">(null);
  if (!status.data) return null;
  const { datasets, refused, people, busyAt } = status.data;
  const busy = people > busyAt;

  async function load(dataset: Dataset) {
    setRunning({ verb: "load", done: dataset.done, total: dataset.total });
    try {
      for (;;) {
        const job = await callOp("demo.step", { dataset: dataset.dataset, confirm: busy });
        setRunning({ verb: "load", done: job.done, total: job.total });
        if (job.error) throw new Error(job.error);
        if (job.state === "loaded") break;
      }
      toast.success(`${dataset.label} loaded`);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setRunning(null);
      await queryClient.invalidateQueries();
    }
  }

  async function clear(dataset: Dataset) {
    setRunning({ verb: "clear", done: 0, total: dataset.records });
    try {
      for (;;) {
        const job = await callOp("demo.clear", { dataset: dataset.dataset });
        setRunning({ verb: "clear", done: dataset.records - job.records, total: dataset.records });
        if (job.state === "none") break;
        if (job.failed.length && job.records === dataset.records) {
          throw new Error(`Could not remove: ${job.failed[0]}`);
        }
      }
      toast.success(`${dataset.label} cleared`);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setRunning(null);
      await queryClient.invalidateQueries();
    }
  }

  return (
    <>
      {datasets.map((dataset) => (
        <Card key={dataset.dataset} className="mt-4" data-testid={`demo-${dataset.dataset}`}>
          <CardHeader>
            <CardTitle>{dataset.label}</CardTitle>
            <CardDescription>{dataset.summary}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            {refused === "live" ? (
              <Alert>
                <AlertDescription>
                  Demo data is for staging and local development: this business is live, so it
                  cannot be loaded here.
                </AlertDescription>
              </Alert>
            ) : (
              <>
                {running && (
                  <p className="text-sm" role="status" data-testid="demo-progress">
                    {running.verb === "load" ? "Loading" : "Clearing"}: {running.done} of{" "}
                    {running.total}
                  </p>
                )}
                {!running && dataset.state === "loading" && (
                  <p className="text-sm text-muted-foreground">
                    Part loaded ({dataset.done} of {dataset.total} steps). Load again to finish.
                  </p>
                )}
                {!running && dataset.state === "loaded" && (
                  <div
                    className="grid gap-1 text-sm text-muted-foreground"
                    data-testid="demo-loaded"
                  >
                    <p>Loaded: {dataset.records} records.</p>
                    {dataset.gaps.map((gap) => (
                      <p key={gap}>{gap}</p>
                    ))}
                  </div>
                )}
                {dataset.error && !running && (
                  <Alert variant="destructive">
                    <AlertDescription>It stopped at a step: {dataset.error}</AlertDescription>
                  </Alert>
                )}
                <div className="flex flex-wrap gap-2">
                  {dataset.state !== "loaded" && (
                    <Button
                      variant="outline"
                      disabled={running !== null}
                      onClick={() => setAsking("load")}
                      data-testid="demo-load"
                    >
                      {dataset.state === "loading"
                        ? `Finish loading`
                        : `Load the ${dataset.label.toLowerCase()}`}
                    </Button>
                  )}
                  {dataset.records > 0 && (
                    <Button
                      variant="outline"
                      disabled={running !== null}
                      onClick={() => setAsking("clear")}
                      data-testid="demo-clear"
                    >
                      Clear it ({dataset.records})
                    </Button>
                  )}
                </div>
              </>
            )}
          </CardContent>
          <AlertDialog open={asking !== null} onOpenChange={(open) => !open && setAsking(null)}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {asking === "clear"
                    ? `Clear the ${dataset.label.toLowerCase()}?`
                    : `Load the ${dataset.label.toLowerCase()}?`}
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {asking === "clear"
                    ? "Every record the demo made is removed, and nothing else."
                    : `${dataset.summary} Everything is made as you, with fictional people at example.com addresses, and its history is dated over the last weeks. It takes a few minutes; keep this page open.${busy ? ` This business already has ${people} people: the demo is added beside them, and Clear removes only what it made.` : ""}`}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => {
                    const verb = asking;
                    setAsking(null);
                    if (verb === "clear") void clear(dataset);
                    else void load(dataset);
                  }}
                  data-testid="demo-confirm"
                >
                  {asking === "clear" ? "Clear it" : "Load it"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </Card>
      ))}
    </>
  );
}
