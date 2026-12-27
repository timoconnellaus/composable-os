// Settings → Locations → one location (stage 168): what is different there, then its own details,
// and closing it. What is different is changed where the usual is set, never on a second settings
// page: each row opens that place. Drawn from .kim/mockups/gym/more-than-one-location/index.html,
// "What's different there?".
import { say } from "@composable-os/client";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@composable-os/ui/components/alert-dialog";
import { Button } from "@composable-os/ui/components/button";
import { Form } from "@composable-os/ui/components/field";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@composable-os/ui/components/item";
import { RecordSection } from "@composable-os/ui/components/record";
import { SettingSentence } from "@composable-os/ui/components/setting-sentence";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRightIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { toast } from "sonner";
import { ErrorState } from "#/components/empty-state";
import { PageLayout, SaveBar } from "#/components/layout/page-layout";
import {
  changeOfLocation,
  draftOfLocation,
  type LocationDraft,
  LocationFields,
} from "#/components/locations/location-form";
import { type Location, usePickedLocations } from "#/components/locations/location-pick";
import { RouteLink } from "#/components/places/route-link";
import { opensWith, read } from "#/lib/page-reads";
import { useMyPlaces } from "#/lib/places";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export const Route = createFileRoute("/_app/settings/locations/$id/")({
  staticData: { pageWidth: "narrow", skeleton: "form" },
  loader: (page) =>
    opensWith(page, [
      read("location.get", { id: page.params.id }),
      read("location.values.list", { location: page.params.id }),
      read("extensionSettings.list", {}),
      read("location.prices", { location: page.params.id }),
    ]),
  component: LocationPage,
});

const BACK = { to: "/settings/locations", label: "Locations" } as const;
const FORM = "location-details";

function LocationPage() {
  const { isAdmin } = Route.useRouteContext();
  const { id } = Route.useParams();
  const location = useOp("location.get", { id });
  if (!location.data) {
    return (
      <PageLayout title="Location" back={BACK}>
        {location.isError ? (
          <ErrorState
            title="This location could not be loaded"
            error={location.error}
            onRetry={() => void location.refetch()}
          />
        ) : (
          <Skeleton className="h-64" />
        )}
      </PageLayout>
    );
  }
  return <LocationEditor key={id} location={location.data} isAdmin={isAdmin} />;
}

function LocationEditor({ location, isAdmin }: { location: Location; isAdmin: boolean }) {
  const update = useOpMutation("location.update", {
    invalidates: ["location.", "openingHours.", "x."],
  });
  const several = usePickedLocations().length > 0;
  const [edited, setEdited] = useState<LocationDraft | null>(null);
  const draft = edited ?? draftOfLocation(location);
  const change = edited ? changeOfLocation(location, edited) : null;

  async function save() {
    if (!change) return;
    try {
      await update.mutateAsync({ id: location.id, ...change });
      setEdited(null);
      toast.success("Saved");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }
  const shown = async (on: boolean) => {
    try {
      await update.mutateAsync({ id: location.id, public: on });
      toast.success("Saved");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <PageLayout
      title={location.name}
      back={BACK}
      description={location.state === "closed" ? "Closed" : undefined}
      footer={
        isAdmin ? (
          <SaveBar dirty={change !== null}>
            <Button variant="ghost" onClick={() => setEdited(null)}>
              Cancel
            </Button>
            <Button type="submit" form={FORM} disabled={update.isPending}>
              {update.isPending ? "Saving…" : "Save"}
            </Button>
          </SaveBar>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-8">
        {several && location.state === "open" ? <Differences location={location} /> : null}
        <RecordSection
          label="Details"
          content={
            <Form
              id={FORM}
              onSubmit={(event) => {
                event.preventDefault();
                void save();
              }}
            >
              <LocationFields
                value={draft}
                onChange={(next) => setEdited({ ...draft, ...next })}
                zoneLocked={location.main}
                hasPhoto={location.hasPhoto}
                disabled={!isAdmin}
              />
            </Form>
          }
        />
        <SettingSentence
          control="switch"
          before={say("Show it to {term:customers}, in the app and on your website")}
          switchProps={{
            checked: location.public,
            disabled: !isAdmin || update.isPending,
            onCheckedChange: (on) => void shown(on),
          }}
        />
        {isAdmin && several ? <OpenOrClose location={location} /> : null}
      </div>
    </PageLayout>
  );
}

const differ = (n: number) =>
  n === 0 ? "Same as every location" : n === 1 ? "1 is different" : `${n} are different`;

function Row({ title, line, children }: { title: string; line: string; children: ReactNode }) {
  return (
    <>
      <ItemContent className="min-w-0">
        <ItemTitle className="wrap-break-word">{title}</ItemTitle>
        <ItemDescription>{line}</ItemDescription>
      </ItemContent>
      {children}
    </>
  );
}
const go = <ChevronRightIcon className="size-4 text-muted-foreground" aria-hidden />;

/** What can differ here, each with how much does, opening where it is set. */
function Differences({ location }: { location: Location }) {
  const values = useOp("location.values.list", { location: location.id });
  const settings = useOp("extensionSettings.list", {});
  const prices = useOp("location.prices", { location: location.id });
  const places = useMyPlaces();
  const own = values.data?.items ?? [];
  const priced = new Set((prices.data?.items ?? []).map((p) => `${p.object} ${p.id} ${p.field}`));
  const packs = (settings.data?.items ?? []).filter((item) =>
    Object.values(item.settings).some((s) => s.byLocation),
  );
  const entries = (places.data?.settings ?? []).flatMap((group) =>
    group.entries.map((entry) => ({ ...entry, place: group.place })),
  );
  // A record's own value that is no price: a class type's ages, a service not offered here.
  const records = own.flatMap((v) =>
    "object" in v.of && !priced.has(`${v.of.object} ${v.of.id} ${v.field}`)
      ? [{ ...v, of: v.of }]
      : [],
  );
  const inSettings = (extension: string) =>
    own.filter((v) => "extension" in v.of && v.of.extension === extension).length;
  if (values.isPending || prices.isPending || settings.isPending) {
    return <Skeleton className="h-40" />;
  }
  return (
    <RecordSection
      label="What’s different there?"
      content={
        <ItemGroup className="w-full gap-2">
          <Item variant="outline" size="sm" asChild className="min-h-15">
            <Link to="/settings/opening-hours" search={{ location: location.id }}>
              <Row title="Opening hours" line="Each location has its own">
                {go}
              </Row>
            </Link>
          </Item>
          {prices.data?.items.length ? (
            <Item variant="outline" size="sm" asChild className="min-h-15">
              <Link to="/settings/locations/$id/prices" params={{ id: location.id }}>
                <Row
                  title="Prices"
                  line={differ(prices.data.items.filter((p) => p.here !== null).length)}
                >
                  {go}
                </Row>
              </Link>
            </Item>
          ) : null}
          {packs.flatMap((pack) => {
            const entry = entries.find(
              (e) => e.kind === "packSettings" && e.ref === pack.extension,
            );
            if (!entry) return [];
            return [
              <Item key={pack.extension} variant="outline" size="sm" asChild className="min-h-15">
                <RouteLink route={entry.route}>
                  <Row title={`${entry.label} rules`} line={differ(inSettings(pack.extension))}>
                    {go}
                  </Row>
                </RouteLink>
              </Item>,
            ];
          })}
          {records.map((v) => (
            <Item
              key={`${v.of.object} ${v.of.id} ${v.field}`}
              variant="outline"
              size="sm"
              asChild
              className="min-h-15"
            >
              <Link to="/x/$object/$id" params={{ object: v.of.object, id: v.of.id }}>
                <Row title={v.title} line={`${v.label}: ${sayValue(v.value)}`}>
                  {go}
                </Row>
              </Link>
            </Item>
          ))}
        </ItemGroup>
      }
    />
  );
}

const sayValue = (value: string | number | boolean) =>
  value === true ? "yes" : value === false ? "no" : String(value);

function OpenOrClose({ location }: { location: Location }) {
  const close = useOpMutation("location.close", { invalidates: ["location.", "schema.", "x."] });
  const reopen = useOpMutation("location.reopen", { invalidates: ["location.", "schema.", "x."] });
  const act = async (work: Promise<unknown>, done: string) => {
    try {
      await work;
      toast.success(done);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };
  if (location.state === "closed") {
    return (
      <Button
        variant="outline"
        className="self-start max-md:h-11"
        disabled={reopen.isPending}
        onClick={() =>
          void act(reopen.mutateAsync({ id: location.id }), `${location.name} is open again`)
        }
      >
        Open it again
      </Button>
    );
  }
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="outline" className="self-start max-md:h-11">
          Close this location
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Close {location.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            Nothing new can be booked there. What is already booked stays, so cancel its classes
            first.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it open</AlertDialogCancel>
          <AlertDialogAction
            onClick={() =>
              void act(close.mutateAsync({ id: location.id }), `${location.name} closed`)
            }
          >
            Close it
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
