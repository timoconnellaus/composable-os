// Where a parent or guardian signs that a child may join (stage 163, ADR 2232; public, no sign-in):
// the page the link in their email opens. They read the sentence, say what they are to the child
// and type their name, then agree to each of the business's documents due for the child. All of it
// is sent once, at the end. Who has to sign, the sentence and the documents are the host's; what is
// typed is in this page's memory only. A record page, narrow (ADR 1316).
import { type AgreeInput, RELATIONSHIPS } from "@composable-os/client";
import { Alert, AlertDescription } from "@composable-os/ui/components/alert";
import { Button } from "@composable-os/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@composable-os/ui/components/card";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { RadioGroup, RadioGroupItem } from "@composable-os/ui/components/radio-group";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useId, useState } from "react";
import { Agree } from "../../../../blocks/web-agree/agree.tsx";
import { PublicFrame, PublicState } from "../components/customer-document/customer-document.tsx";
import { type GuestSigning, guestSign, guestSigning } from "../lib/guest-api.ts";

const TITLE = "Sign for a child";

export const Route = createFileRoute("/sign/$id")({
  validateSearch: (search: Record<string, unknown>): { token?: string } =>
    typeof search.token === "string" && search.token ? { token: search.token } : {},
  // The token is in the address: never sent on to another site, never listed by a search engine.
  head: () => ({
    meta: [
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: SignPage,
});

function SignPage() {
  const { id } = Route.useParams();
  const { token } = Route.useSearch();
  const signing = useQuery({
    queryKey: ["guestSigning", id, token],
    enabled: Boolean(token),
    queryFn: () => guestSigning({ data: { id, token: token ?? "" } }),
    retry: false,
  });
  const result = signing.data;
  if (!token || (result && !result.ok && result.error.code === "not_found")) {
    return <PublicState title={TITLE} state="invalid" />;
  }
  if (signing.isPending) return <PublicState title={TITLE} state="loading" />;
  if (signing.isError || !result) return <PublicState title={TITLE} state="failed" />;
  if (!result.ok) {
    return <PublicState title={TITLE} state="failed" message={result.error.message} />;
  }
  return (
    <SignForChild
      id={id}
      token={token}
      signing={result.data}
      onSigned={() => void signing.refetch()}
    />
  );
}

export function SignForChild({
  id,
  token,
  signing,
  onSigned,
}: {
  id: string;
  token: string;
  signing: GuestSigning;
  onSigned: () => void;
}) {
  const field = useId();
  const [typedName, setTypedName] = useState("");
  const [relationship, setRelationship] = useState<string | null>(null);
  // Which document is being read; null: the sentence itself.
  const [reading, setReading] = useState<number | null>(null);
  const [agreed, setAgreed] = useState<AgreeInput[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const child = signing.childName;
  const { documents } = signing;

  if (signing.state === "signed") {
    return (
      <PublicFrame business={signing.business} title={`Signed for ${child}`}>
        <Alert>
          <AlertDescription>
            {signing.childEmailed
              ? `Thank you. ${child} can join and book now. We're emailing them to say so.`
              : `Thank you. ${child} can join and book now. Let them know.`}
          </AlertDescription>
        </Alert>
      </PublicFrame>
    );
  }

  /** Sends it all, once; the words to show when the host refuses it. */
  async function send(agreements: AgreeInput[]): Promise<string | null> {
    const result = await guestSign({
      data: {
        id,
        token,
        typedName: typedName.trim(),
        relationship: relationship ?? "",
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
    // Signed in another tab, or the link ran out meanwhile: show what it is now.
    if (result?.error.code === "not_found") onSigned();
    return result?.error.message ?? "We could not save this. Try again in a moment.";
  }

  const document = reading === null ? undefined : documents[reading];
  if (document) {
    const last = reading === documents.length - 1;
    return (
      <PublicFrame
        business={signing.business}
        title={`Sign for ${child}`}
        sub={
          documents.length > 1 ? `Document ${(reading ?? 0) + 1} of ${documents.length}` : undefined
        }
      >
        <Card>
          <CardContent>
            <Agree
              key={document.id}
              version={document as Parameters<typeof Agree>[0]["version"]}
              forName={child}
              submitLabel={last ? `Sign for ${child}` : "Agree and continue"}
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
    <PublicFrame business={signing.business} title={`Sign for ${child}`}>
      <Card>
        <CardHeader>
          <CardTitle>{signing.statement}</CardTitle>
        </CardHeader>
        <CardContent>
          <Form
            className="grid gap-4"
            aria-label={`Sign for ${child}`}
            onSubmit={(event) => {
              event.preventDefault();
              if (!relationship) {
                setProblem(`Choose what you are to ${child}`);
                return;
              }
              setProblem(null);
              if (documents.length) {
                setReading(0);
                return;
              }
              setBusy(true);
              void send([])
                .then(setProblem)
                .finally(() => setBusy(false));
            }}
          >
            <div className="grid gap-1">
              <span id={`${field}-who`} className="text-sm font-medium">{`I am ${child}'s`}</span>
              <RadioGroup
                className="gap-0"
                aria-labelledby={`${field}-who`}
                value={relationship ?? ""}
                onValueChange={(next) => {
                  setRelationship(next);
                  setProblem(null);
                }}
              >
                {RELATIONSHIPS.map((r) => (
                  <FieldLabel
                    key={r}
                    className="flex min-h-11 cursor-pointer items-center gap-3 border-0 p-0 font-normal"
                  >
                    <RadioGroupItem value={r} />
                    {r}
                  </FieldLabel>
                ))}
              </RadioGroup>
            </div>
            <Field need="required" missing="Type your name to sign" className="grid gap-2">
              <FieldLabel htmlFor={`${field}-name`}>Your full name</FieldLabel>
              <Input
                id={`${field}-name`}
                autoComplete="name"
                maxLength={200}
                value={typedName}
                onChange={(e) => setTypedName(e.target.value)}
              />
            </Field>
            {problem ? <FieldError>{problem}</FieldError> : null}
            <Button type="submit" className="justify-self-start max-md:h-11" disabled={busy}>
              {documents.length ? "Continue" : `Sign for ${child}`}
            </Button>
          </Form>
        </CardContent>
      </Card>
      <p className="text-sm text-muted-foreground">
        {`If you aren't ${child}'s parent or guardian, close this page. Nothing is signed.`}
      </p>
    </PublicFrame>
  );
}
