// A program with more or fewer workouts a week than the class has days: which day gets which.
import { Button } from "@composable-os/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { Label } from "@composable-os/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@composable-os/ui/components/radio-group";
import { useState } from "react";
import { DAYS, type GymClass, type Order, placesIn } from "./class-plan.ts";
import { type Phase, weeksOf } from "./phases.ts";

export function OrderDialog({
  c,
  name,
  phases,
  onClose,
  onAdd,
}: {
  c: GymClass;
  name: string;
  phases: Phase[];
  onClose: () => void;
  onAdd: (order: Order) => void;
}) {
  const workouts = weeksOf(phases)[0]?.week.workouts ?? [];
  const n = workouts.length;
  const days = c.days.length;
  const orders: { id: Order; says: string }[] = [
    // With fewer days than workouts, the last ones would never be done.
    ...(n < days ? [{ id: "again" as const, says: "Start each week with the first workout" }] : []),
    { id: "on", says: "Carry on from the week before" },
  ];
  const [order, setOrder] = useState<Order>(orders[0]?.id ?? "on");
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{name}</DialogTitle>
          <DialogDescription>
            It has {n} workouts a week, and {c.name} is on {days === 1 ? "once" : `${days} days`} a
            week.
          </DialogDescription>
        </DialogHeader>
        <RadioGroup
          aria-label="Which day gets which workout"
          value={order}
          onValueChange={(v) => setOrder(v === "on" ? "on" : "again")}
          className="gap-3"
        >
          {orders.map(({ id, says }) => (
            <Label
              key={id}
              className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-4 has-data-[state=checked]:border-foreground"
            >
              <RadioGroupItem value={id} className="mt-0.5" />
              <span className="min-w-0 flex-1">
                <span className="text-base font-medium">{says}</span>
                <span className="mt-2 block font-normal">
                  {placesIn(n, days, id, 2).map((places, week) => (
                    <span
                      key={places.join() + String(week)}
                      className="grid gap-3 border-t border-border py-1.5 first:border-t-0"
                      style={{ gridTemplateColumns: `3.5rem repeat(${days}, minmax(0, 1fr))` }}
                    >
                      <span className="text-muted-foreground">Week {week + 1}</span>
                      {places.map((at, i) => (
                        <span key={c.days[i]?.day} className="min-w-0">
                          <span className="block text-xs text-muted-foreground">
                            {DAYS[c.days[i]?.day ?? 0]}
                          </span>
                          <span className="block leading-snug">
                            {workouts[at]?.name || `Workout ${at + 1}`}
                          </span>
                        </span>
                      ))}
                    </span>
                  ))}
                </span>
              </span>
            </Label>
          ))}
        </RadioGroup>
        <DialogFooter>
          <Button onClick={() => onAdd(order)}>Add program</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
