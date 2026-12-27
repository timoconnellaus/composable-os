// Settings → Locations → one location → Prices (stage 168, ADR 2283): every price side by side
// with the usual one. An empty box is the usual price. Drawn from
// .kim/mockups/gym/more-than-one-location/index.html, "Prices".
import { formatMajor, say } from "@composable-os/client";
import type { CoreOutput } from "@composable-os/core";
import { Button } from "@composable-os/ui/components/button";
import { Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@composable-os/ui/components/item";
import { RecordSection } from "@composable-os/ui/components/record";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState, ErrorState } from "#/components/empty-state";
import { useBaseCurrency } from "#/components/fields/field-widgets";
import { PageLayout, SaveBar } from "#/components/layout/page-layout";
import { opensWith, read } from "#/lib/page-reads";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export const Route = createFileRoute("/_app/settings/locations/$id/prices")({
  staticData: { pageWidth: "narrow", skeleton: "table" },
  loader: (page) =>
    opensWith(page, [
      read("location.get", { id: page.params.id }),
      read("location.prices", { location: page.params.id }),
    ]),
  component: LocationPricesPage,
});

type Price = CoreOutput<"location.prices">["items"][number];
const keyOf = (p: Price) => `${p.object} ${p.id} ${p.field}`;

function LocationPricesPage() {
  const { isAdmin } = Route.useRouteContext();
  const { id } = Route.useParams();
  const location = useOp("location.get", { id });
  const prices = useOp("location.prices", { location: id });
  const base = useBaseCurrency();
  const save = useOpMutation("location.values.set", {
    invalidates: ["location.", "record.", "x."],
  });
  const [typed, setTyped] = useState<Record<string, string>>({});
  const items = prices.data?.items ?? [];
  const currency = prices.data?.currency ?? base;
  const boxOf = (p: Price) => typed[keyOf(p)] ?? (p.here === null ? "" : String(p.here));
  const changes = items.flatMap((p) => {
    const box = boxOf(p).trim();
    const value = box === "" ? null : Number(box);
    return value === p.here ? [] : [{ price: p, value }];
  });
  const groups = [...new Set(items.map((p) => p.group))];

  async function submit() {
    try {
      for (const { price, value } of changes) {
        await save.mutateAsync({
          of: { object: price.object, id: price.id },
          field: price.field,
          location: id,
          value,
        });
      }
      setTyped({});
      toast.success("Prices saved");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  const name = location.data?.name ?? "";
  return (
    <PageLayout
      title={name ? `Prices at ${name}` : "Prices"}
      back={{ to: "/settings/locations/$id", params: { id }, label: name || "Location" }}
      description={say("{Term:customers} pay the price of their home location.")}
      footer={
        isAdmin ? (
          <SaveBar dirty={changes.length > 0}>
            <Button variant="ghost" onClick={() => setTyped({})}>
              Cancel
            </Button>
            <Button type="submit" form="location-prices" disabled={save.isPending}>
              {save.isPending ? "Saving…" : "Save"}
            </Button>
          </SaveBar>
        ) : undefined
      }
    >
      {prices.isError ? (
        <ErrorState
          title="Prices could not be loaded"
          error={prices.error}
          onRetry={() => void prices.refetch()}
        />
      ) : prices.isPending ? (
        <Skeleton className="h-64" />
      ) : !items.length ? (
        <EmptyState
          title="No prices yet"
          description="Once you have a plan or a pass, set what it costs here."
        />
      ) : (
        <Form
          id="location-prices"
          className="flex flex-col gap-6"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          {groups.map((group) => (
            <RecordSection
              key={group}
              label={group}
              content={
                <ItemGroup className="w-full gap-2">
                  {items
                    .filter((p) => p.group === group)
                    .map((p) => (
                      <Item key={keyOf(p)} variant="outline" size="sm">
                        <ItemContent className="min-w-0">
                          <ItemTitle className="wrap-break-word">{p.title}</ItemTitle>
                          <ItemDescription>
                            {p.detail ? `${p.detail}, usually ` : "Usually "}
                            {formatMajor(p.usual, currency)}
                          </ItemDescription>
                        </ItemContent>
                        <ItemActions>
                          <Input
                            type="number"
                            inputMode="decimal"
                            min={0}
                            step="any"
                            className="w-28 text-right max-md:h-11"
                            aria-label={`${p.title}${p.detail ? `, ${p.detail}` : ""} at ${name}`}
                            placeholder={String(p.usual)}
                            disabled={!isAdmin}
                            value={boxOf(p)}
                            onChange={(e) =>
                              setTyped((t) => ({ ...t, [keyOf(p)]: e.target.value }))
                            }
                          />
                        </ItemActions>
                      </Item>
                    ))}
                </ItemGroup>
              }
            />
          ))}
          <p className="text-sm text-muted-foreground">
            Leave a box empty to charge the usual price. People who already pay keep their price
            until you change it on their plan.
          </p>
        </Form>
      )}
    </PageLayout>
  );
}
