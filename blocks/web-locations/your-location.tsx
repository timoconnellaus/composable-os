// "Your location" on the website's account page (stage 168, ADR 2282): which location is the
// customer's home, and moving it when the business lets them. Moving shows every payment that
// changes first, as the host worked them out, and sends back the prices that were shown: one that
// changed meanwhile is asked about again. Nothing with one location.
import {
  formatDay,
  homePriceLine,
  type LocationHooks,
  locationsToPick,
  purchaseErrorWords,
  type ShownLocation,
} from "@composable-os/client";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";

export function YourLocation({ locations }: { locations: LocationHooks }) {
  const shown = locations.useLocations();
  const home = locations.useHome();
  const [to, setTo] = useState<ShownLocation | null>(null);
  const [moved, setMoved] = useState<string | null>(null);
  const items = locationsToPick(shown.data?.items);
  const { data } = home;
  if (!items.length || !data) return null;
  if (to) {
    return (
      <MoveHome
        locations={locations}
        to={to}
        onBack={() => setTo(null)}
        onMoved={() => {
          setMoved(to.name);
          setTo(null);
          void home.refetch?.();
          void shown.refetch?.();
        }}
      />
    );
  }
  return (
    <div className="grid gap-3">
      {moved ? <p role="status">{`${moved} is your location now.`}</p> : null}
      <p>You pay the prices of your location.</p>
      <ul className="grid gap-2" aria-label="Your location">
        {items.map((l) => (
          <li
            key={l.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3"
          >
            <div className="grid gap-1">
              <strong>{l.name}</strong>
              {l.address ? (
                <span className="text-muted-foreground text-sm">
                  {l.address.replace(/\n/g, ", ")}
                </span>
              ) : null}
            </div>
            {l.id === data.location ? (
              <span className="text-sm">Your location</span>
            ) : data.canChange ? (
              <Button
                type="button"
                variant="outline"
                aria-label={`Move to ${l.name}`}
                onClick={() => {
                  setMoved(null);
                  setTo(l);
                }}
              >
                Move here
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      {data.canChange ? null : (
        <p className="text-muted-foreground text-sm">
          {data.from
            ? `You can change it from ${formatDay(data.from)}.`
            : "Ask the front desk to change it."}
        </p>
      )}
    </div>
  );
}

function MoveHome({
  locations,
  to,
  onBack,
  onMoved,
}: {
  locations: LocationHooks;
  to: ShownLocation;
  onBack: () => void;
  onMoved: () => void;
}) {
  const there = locations.useHome({ to: to.id });
  const set = locations.useSetHome();
  const [problem, setProblem] = useState<string | null>(null);
  const { data } = there;
  async function move() {
    if (!data) return;
    setProblem(null);
    try {
      await set.mutateAsync({
        location: to.id,
        prices: data.prices.map(({ subscriptionId, amount }) => ({ subscriptionId, amount })),
      });
      onMoved();
    } catch (error) {
      setProblem(
        purchaseErrorWords(error) ??
          "We could not change it just now. Check the connection and try again.",
      );
      // A price that changed meanwhile is shown before it is asked again.
      void there.refetch?.();
    }
  }
  return (
    <section className="grid gap-3" aria-label={`Move to ${to.name}`}>
      <h3 className="font-semibold">{`Move to ${to.name}?`}</h3>
      {data ? (
        data.prices.length ? (
          <ul className="grid gap-2">
            {data.prices.map((p) => (
              <li key={p.subscriptionId} className="grid gap-1 rounded-md border p-3">
                <strong>{p.title}</strong>
                <span className="text-muted-foreground text-sm">{homePriceLine(p)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p>What you pay stays the same.</p>
        )
      ) : there.isPending ? (
        <PageSkeleton inPage shape="list" label="what changes" />
      ) : (
        <FieldError>We could not load what changes. Try again in a moment.</FieldError>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={!data || set.isPending} onClick={() => void move()}>
          Make it my location
        </Button>
        <Button type="button" variant="outline" onClick={onBack}>
          Keep my location
        </Button>
      </div>
      {problem ? <FieldError>{problem}</FieldError> : null}
    </section>
  );
}
