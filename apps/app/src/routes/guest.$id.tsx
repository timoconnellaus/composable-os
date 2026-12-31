// The page of somebody a member brings, from the link they were sent (stage 181, ADR 2412): public,
// no sign-in, no app. The link is theirs for that one visit and ends with it.
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { PublicState } from "../components/customer-document/customer-document.tsx";
import { GuestVisitPage } from "../components/guests/guest-visit-page.tsx";
import { guestVisit } from "../lib/guest-api.ts";

const TITLE = "Your visit";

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
  const link = useQuery({
    queryKey: ["guestVisit", id, token],
    enabled: Boolean(token),
    queryFn: () => guestVisit({ data: { id, token: token ?? "" } }),
    retry: false,
  });
  const result = link.data;
  if (!token || (result && !result.ok && result.error.code === "not_found")) {
    return (
      <PublicState
        title={TITLE}
        state="invalid"
        message="This link has ended. Ask whoever is bringing you to send a new one."
      />
    );
  }
  if (link.isPending) return <PublicState title={TITLE} state="loading" />;
  if (link.isError || !result) return <PublicState title={TITLE} state="failed" />;
  if (!result.ok) {
    return <PublicState title={TITLE} state="failed" message={result.error.message} />;
  }
  return (
    <GuestVisitPage
      link={{ id, token }}
      visit={result.data}
      onChanged={() => void link.refetch()}
    />
  );
}
