// Where a guest, or somebody who comes to watch, signs before they arrive (stage 178, ADR 2381;
// public, no sign-in): the page the link in their email opens. They read each document, type
// their name and agree, and all of it is sent once, at the end. What is due and whose it is are the
// host's; what is typed is in this page's memory only. It had no drawing; it is laid out as the
// page a parent signs for a child on (sign.$id.tsx). A record page, narrow (ADR 1316).
import type { AgreeInput } from "@composable-os/client";
import { Alert, AlertDescription } from "@composable-os/ui/components/alert";
import { Card, CardContent } from "@composable-os/ui/components/card";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Agree } from "../../../../blocks/web-agree/agree.tsx";
import { PublicFrame, PublicState } from "../components/customer-document/customer-document.tsx";
import { type GuestWaiver, guestSignWaiver, guestWaiver } from "../lib/guest-api.ts";

const TITLE = "Sign before you come";

export const Route = createFileRoute("/waiver/$id")({
  validateSearch: (search: Record<string, unknown>): { token?: string } =>
    typeof search.token === "string" && search.token ? { token: search.token } : {},
  // The token is in the address: never sent on to another site, never listed by a search engine.
  head: () => ({
    meta: [
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: WaiverPage,
});

function WaiverPage() {
  const { id } = Route.useParams();
  const { token } = Route.useSearch();
  const waiver = useQuery({
    queryKey: ["guestWaiver", id, token],
    enabled: Boolean(token),
    queryFn: () => guestWaiver({ data: { id, token: token ?? "" } }),
    retry: false,
  });
  const result = waiver.data;
  if (!token || (result && !result.ok && result.error.code === "not_found")) {
    return <PublicState title={TITLE} state="invalid" />;
  }
  if (waiver.isPending) return <PublicState title={TITLE} state="loading" />;
  if (waiver.isError || !result) return <PublicState title={TITLE} state="failed" />;
  if (!result.ok) {
    return <PublicState title={TITLE} state="failed" message={result.error.message} />;
  }
  return (
    <SignWaiver id={id} token={token} waiver={result.data} onSigned={() => void waiver.refetch()} />
  );
}

export function SignWaiver({
  id,
  token,
  waiver,
  onSigned,
}: {
  id: string;
  token: string;
  waiver: GuestWaiver;
  onSigned: () => void;
}) {
  const [reading, setReading] = useState(0);
  const [agreed, setAgreed] = useState<AgreeInput[]>([]);
  const { documents, business, watching } = waiver;
  const count = documents.length;

  if (waiver.state === "signed") {
    return (
      <PublicFrame business={business} title="You're signed">
        <Alert>
          <AlertDescription>
            Thank you. There is nothing left to sign. We'll see you when you come in.
          </AlertDescription>
        </Alert>
      </PublicFrame>
    );
  }

  /** Sends it all, once; the words to show when the host refuses it. */
  async function send(agreements: AgreeInput[]): Promise<string | null> {
    const result = await guestSignWaiver({
      data: {
        id,
        token,
        typedName: agreements.at(-1)?.typedName ?? "",
        agreements: agreements.map((a) => ({
          versionId: a.versionId,
          ...(a.signature ? { signature: a.signature } : {}),
          ...(a.answers ? { answers: a.answers } : {}),
        })),
      },
    }).catch(() => null);
    if (result?.ok) {
      onSigned();
      return null;
    }
    // Signed in another tab, or the link ran out meanwhile: show what it is now.
    if (result?.error.code === "not_found" || result?.error.code === "conflict") onSigned();
    return result?.error.message ?? "We could not save this. Try again in a moment.";
  }

  const document = documents[reading];
  if (!document) return null;
  const last = reading === count - 1;
  return (
    <PublicFrame
      business={business}
      title={TITLE}
      sub={count > 1 ? `Document ${reading + 1} of ${count}` : undefined}
    >
      {reading ? null : (
        <p className="text-sm">
          {`Hi ${waiver.firstName}. ${
            watching ? "You're coming to watch, so there" : "There"
          } ${count === 1 ? "is one thing" : `are ${count} things`} to read and sign before you come in. You don't need an account.`}
        </p>
      )}
      <Card>
        <CardContent>
          <Agree
            key={document.id}
            version={document as Parameters<typeof Agree>[0]["version"]}
            submitLabel={last ? "Sign" : "Agree and continue"}
            secondary={
              reading ? { label: "Back", onClick: () => setReading(reading - 1) } : undefined
            }
            onAgree={async (input) => {
              const given = [...agreed.filter((a) => a.versionId !== input.versionId), input];
              setAgreed(given);
              if (!last) {
                setReading(reading + 1);
                return;
              }
              const refused = await send(given);
              if (refused) throw new Error(refused);
            }}
          />
        </CardContent>
      </Card>
      <p className="text-sm text-muted-foreground">
        {`If you aren't ${waiver.firstName}, close this page. Nothing is signed.`}
      </p>
    </PublicFrame>
  );
}
