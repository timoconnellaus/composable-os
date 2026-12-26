// Where somebody signs for a place that was booked for them (stage 183, ADR 2433; public, no
// sign-in): the page their own link opens. It says what it is and who booked it, asks them to say
// they are 18 or over, and has them agree to each of the business's documents. All of it is sent
// once, at the end. What it is and what is due are the host's; what is typed is in this page's
// memory only. A record page, narrow (ADR 1316). Drawn in
// .kim/mockups/gym/events/ (a-guests-page).
import type { AgreeInput } from "@composable-os/client";
import { Alert, AlertDescription } from "@composable-os/ui/components/alert";
import { Button } from "@composable-os/ui/components/button";
import { Card, CardContent } from "@composable-os/ui/components/card";
import { Checkbox } from "@composable-os/ui/components/checkbox";
import { Field, FieldLabel, Form } from "@composable-os/ui/components/field";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useId, useState } from "react";
import { Agree } from "../../../../blocks/web-agree/agree.tsx";
import { PublicFrame, PublicState } from "../components/customer-document/customer-document.tsx";
import { type GuestPlace, guestPlace, guestSignPlace } from "../lib/guest-api.ts";

const TITLE = "Your place";

export const Route = createFileRoute("/guest/$id")({
  validateSearch: (search: Record<string, unknown>): { token?: string } =>
    typeof search.token === "string" && search.token ? { token: search.token } : {},
  // The token is in the address: never sent on to another site, never listed by a search engine.
  head: () => ({
    meta: [
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: GuestPage,
});

function GuestPage() {
  const { id } = Route.useParams();
  const { token } = Route.useSearch();
  const place = useQuery({
    queryKey: ["guestPlace", id, token],
    enabled: Boolean(token),
    queryFn: () => guestPlace({ data: { id, token: token ?? "" } }),
    retry: false,
  });
  const result = place.data;
  if (!token || (result && !result.ok && result.error.code === "not_found")) {
    return <PublicState title={TITLE} state="invalid" />;
  }
  if (place.isPending) return <PublicState title={TITLE} state="loading" />;
  if (place.isError || !result) return <PublicState title={TITLE} state="failed" />;
  if (!result.ok) {
    return <PublicState title={TITLE} state="failed" message={result.error.message} />;
  }
  return (
    <SignForPlace id={id} token={token} place={result.data} onSigned={() => void place.refetch()} />
  );
}

export function SignForPlace({
  id,
  token,
  place,
  onSigned,
}: {
  id: string;
  token: string;
  place: GuestPlace;
  onSigned: () => void;
}) {
  const field = useId();
  const [adult, setAdult] = useState(false);
  // Which document is being read; null: the first page.
  const [reading, setReading] = useState<number | null>(null);
  const [agreed, setAgreed] = useState<AgreeInput[]>([]);
  const { documents } = place;
  const title = place.title ?? TITLE;
  const booked = place.bookedBy
    ? `${place.bookedBy} booked this for you.`
    : "This was booked for you.";

  if (!documents.length) {
    return (
      <PublicFrame business={place.business} title={title}>
        <Alert>
          <AlertDescription>
            {place.signed
              ? "Thank you. You've signed, so there's nothing more to do before you come."
              : `${booked} There's nothing to sign.`}
          </AlertDescription>
        </Alert>
      </PublicFrame>
    );
  }

  /** Sends it all, once; the words to show when the host refuses it. */
  async function send(agreements: AgreeInput[]): Promise<string | null> {
    const result = await guestSignPlace({
      data: {
        id,
        token,
        adult: true,
        agreements: agreements.map((a) => ({
          versionId: a.versionId,
          typedName: a.typedName,
          ...(a.signature ? { signature: a.signature } : {}),
          ...(a.answers ? { answers: a.answers } : {}),
        })),
      },
    }).catch(() => null);
    if (result?.ok) {
      onSigned();
      return null;
    }
    // Signed in another tab, or the place was given up meanwhile: show what it is now.
    if (result?.error.code === "not_found") onSigned();
    return result?.error.message ?? "We could not save this. Try again in a moment.";
  }

  const document = reading === null ? undefined : documents[reading];
  if (document) {
    const last = reading === documents.length - 1;
    return (
      <PublicFrame
        business={place.business}
        title={title}
        sub={
          documents.length > 1 ? `Document ${(reading ?? 0) + 1} of ${documents.length}` : undefined
        }
      >
        <Card>
          <CardContent>
            <Agree
              key={document.id}
              version={document as Parameters<typeof Agree>[0]["version"]}
              submitLabel={last ? "Agree" : "Agree and continue"}
              secondary={{
                label: "Back",
                onClick: () => setReading(reading ? reading - 1 : null),
              }}
              onAgree={async (input) => {
                const given = [...agreed.filter((a) => a.versionId !== input.versionId), input];
                setAgreed(given);
                if (!last) {
                  setReading((reading ?? 0) + 1);
                  return;
                }
                const refused = await send(given);
                if (refused) throw new Error(refused);
              }}
            />
          </CardContent>
        </Card>
      </PublicFrame>
    );
  }

  return (
    <PublicFrame business={place.business} title={title}>
      <Card>
        <CardContent>
          <Form
            className="grid gap-4"
            aria-label={title}
            onSubmit={(event) => {
              event.preventDefault();
              if (adult) setReading(0);
            }}
          >
            <p>{`${booked} Please read and sign before you come: ${documents
              .map((one) => one.title)
              .join(", ")}.`}</p>
            <Field
              orientation="horizontal"
              need="required"
              missing="Tick this if you're 18 or over"
              className="min-h-11"
            >
              <Checkbox
                id={`${field}-adult`}
                size="touch"
                checked={adult}
                onCheckedChange={(on) => setAdult(on === true)}
              />
              <FieldLabel htmlFor={`${field}-adult`} className="font-normal">
                {`I'm ${place.name}, and I'm 18 or over`}
              </FieldLabel>
            </Field>
            <Button type="submit" className="justify-self-start max-md:h-11">
              Read and sign
            </Button>
          </Form>
        </CardContent>
      </Card>
      <p className="text-sm text-muted-foreground">
        Under 18? Your parent or guardian books your place, so ask them to contact us.
      </p>
    </PublicFrame>
  );
}
