// Where a guest signs before they come, from a link of their own (public, no sign-in). One page for
// both links: the one staff email to a guest or somebody who comes to watch (stage 178, ADR 2381), and
// the one to a place somebody booked for them (stage 183, ADR 2433), which also says what it is, who
// booked it, and asks them to say they are 18 or over. They read each document, type their name and
// agree, and all of it is sent once, at the end. What is due and whose it is are the host's; what is
// typed is in this page's memory only. A record page, narrow (ADR 1316). The place's is drawn in
// .kim/mockups/gym/events/ (a-guests-page); staff's link had no drawing.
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
import {
  type GuestPlace,
  type GuestWaiver,
  guestPlace,
  guestSignPlace,
  guestSignWaiver,
  guestWaiver,
} from "../lib/guest-api.ts";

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

interface Link {
  id: string;
  token: string;
}

/** What the page says of a link, whichever it is. */
export interface Asked {
  business: string;
  title: string;
  /** The heading once there is nothing left to do, and what is said there. */
  done: { title: string; words: string };
  /** What they are asked, before the first document. */
  asks: string;
  /** What they tick before they read: that they are 18 or over. Null: staff knew who they sent it to. */
  adult: string | null;
  foot: string;
  documents: (GuestWaiver | GuestPlace)["documents"];
  send: (signed: Signed) => Promise<{ ok: true } | { ok: false; error: Refused }>;
}
type Signed = Omit<Parameters<typeof guestSignWaiver>[0]["data"], "id" | "token">;
interface Refused {
  code: string;
  message: string;
}

/** Staff's link (agreement.link.view). */
export function askedByStaff(link: Link, waiver: GuestWaiver): Asked {
  const { documents, firstName } = waiver;
  const count = documents.length;
  return {
    business: waiver.business,
    title: TITLE,
    done: {
      title: "You're signed",
      words: "Thank you. There is nothing left to sign. We'll see you when you come in.",
    },
    asks: `Hi ${firstName}. ${waiver.watching ? "You're coming to watch, so there" : "There"} ${
      count === 1 ? "is one thing" : `are ${count} things`
    } to read and sign before you come in. You don't need an account.`,
    adult: null,
    foot: `If you aren't ${firstName}, close this page. Nothing is signed.`,
    documents: waiver.state === "signed" ? [] : documents,
    send: (signed) => guestSignWaiver({ data: { ...link, ...signed } }),
  };
}

/** The link to a place somebody booked for them (guest.view). */
export function askedForPlace(link: Link, place: GuestPlace): Asked {
  const title = place.title ?? "Your place";
  const booked = place.bookedBy
    ? `${place.bookedBy} booked this for you.`
    : "This was booked for you.";
  return {
    business: place.business,
    title,
    done: {
      title,
      words: place.signed
        ? "Thank you. You've signed, so there's nothing more to do before you come."
        : `${booked} There's nothing to sign.`,
    },
    asks: `${booked} Please read and sign before you come: ${place.documents
      .map((one) => one.title)
      .join(", ")}.`,
    adult: `I'm ${place.name}, and I'm 18 or over`,
    foot: "Under 18? Your parent or guardian books your place, so ask them to contact us.",
    documents: place.documents,
    send: (signed) => guestSignPlace({ data: { ...link, ...signed, adult: true } }),
  };
}

/** A place's id says what it is; any other link is staff's. */
async function openLink(link: Link) {
  if (link.id.startsWith("opn_")) {
    const place = await guestPlace({ data: link });
    return place.ok ? { ok: true as const, data: askedForPlace(link, place.data) } : place;
  }
  const waiver = await guestWaiver({ data: link });
  return waiver.ok ? { ok: true as const, data: askedByStaff(link, waiver.data) } : waiver;
}

function WaiverPage() {
  const { id } = Route.useParams();
  const { token } = Route.useSearch();
  const link = useQuery({
    queryKey: ["guestLink", id, token],
    enabled: Boolean(token),
    queryFn: () => openLink({ id, token: token ?? "" }),
    retry: false,
  });
  const result = link.data;
  if (!token || (result && !result.ok && result.error.code === "not_found")) {
    return <PublicState title={TITLE} state="invalid" />;
  }
  if (link.isPending) return <PublicState title={TITLE} state="loading" />;
  if (link.isError || !result) return <PublicState title={TITLE} state="failed" />;
  if (!result.ok) {
    return <PublicState title={TITLE} state="failed" message={result.error.message} />;
  }
  return <SignWaiver asked={result.data} onSigned={() => void link.refetch()} />;
}

export function SignWaiver({ asked, onSigned }: { asked: Asked; onSigned: () => void }) {
  const field = useId();
  const [adult, setAdult] = useState(false);
  // Which document is being read; null: the page before the first, where they say who they are.
  const [reading, setReading] = useState<number | null>(asked.adult ? null : 0);
  const [agreed, setAgreed] = useState<AgreeInput[]>([]);
  const { documents, business, title } = asked;
  const count = documents.length;

  if (!count) {
    return (
      <PublicFrame business={business} title={asked.done.title}>
        <Alert>
          <AlertDescription>{asked.done.words}</AlertDescription>
        </Alert>
      </PublicFrame>
    );
  }

  /** Sends it all, once; the words to show when the host refuses it. */
  async function send(agreements: AgreeInput[]): Promise<string | null> {
    const result = await asked
      .send({
        typedName: agreements.at(-1)?.typedName ?? "",
        agreements: agreements.map((a) => ({
          versionId: a.versionId,
          ...(a.signature ? { signature: a.signature } : {}),
          ...(a.answers ? { answers: a.answers } : {}),
        })),
      })
      .catch(() => null);
    if (result?.ok) {
      onSigned();
      return null;
    }
    // Signed in another tab, or the link ended meanwhile: show what it is now.
    if (result?.error.code === "not_found" || result?.error.code === "conflict") onSigned();
    return result?.error.message ?? "We could not save this. Try again in a moment.";
  }

  const document = reading === null ? undefined : documents[reading];
  if (reading === null || !document) {
    return (
      <PublicFrame business={business} title={title}>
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
              <p>{asked.asks}</p>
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
                  {asked.adult}
                </FieldLabel>
              </Field>
              <Button type="submit" className="justify-self-start max-md:h-11">
                Read and sign
              </Button>
            </Form>
          </CardContent>
        </Card>
        <p className="text-sm text-muted-foreground">{asked.foot}</p>
      </PublicFrame>
    );
  }

  const last = reading === count - 1;
  const back = reading ? reading - 1 : asked.adult ? null : undefined;
  return (
    <PublicFrame
      business={business}
      title={title}
      sub={count > 1 ? `Document ${reading + 1} of ${count}` : undefined}
    >
      {reading || asked.adult ? null : <p className="text-sm">{asked.asks}</p>}
      <Card>
        <CardContent>
          <Agree
            key={document.id}
            version={document as Parameters<typeof Agree>[0]["version"]}
            submitLabel={last ? "Sign" : "Agree and continue"}
            secondary={
              back === undefined ? undefined : { label: "Back", onClick: () => setReading(back) }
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
      {asked.adult ? null : <p className="text-sm text-muted-foreground">{asked.foot}</p>}
    </PublicFrame>
  );
}
