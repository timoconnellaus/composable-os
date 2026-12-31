// The page a member's friend opens from the link they were sent (stage 189, ADRs 2490 and 2492):
// public, no sign-in. For joining, or for a free visit of their own.
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { PublicState } from "../components/customer-document/customer-document.tsx";
import { FriendPageView } from "../components/rewards/friend-page.tsx";
import { friendPage } from "../lib/guest-api.ts";

const TITLE = "An invitation";

export const Route = createFileRoute("/friend/$code")({
  // The code is in the address: never sent on to another site, never listed by a search engine.
  head: () => ({
    meta: [
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: FriendPage,
});

function FriendPage() {
  const { code } = Route.useParams();
  const link = useQuery({
    queryKey: ["friendPage", code],
    queryFn: () => friendPage({ data: { code } }),
    retry: false,
  });
  const result = link.data;
  if (result && !result.ok && result.error.code === "not_found") {
    return (
      <PublicState
        title={TITLE}
        state="invalid"
        message="This link doesn't work. Ask your friend to send it again."
      />
    );
  }
  if (link.isPending) return <PublicState title={TITLE} state="loading" />;
  if (link.isError || !result) return <PublicState title={TITLE} state="failed" />;
  if (!result.ok) {
    return <PublicState title={TITLE} state="failed" message={result.error.message} />;
  }
  return <FriendPageView code={code} page={result.data} />;
}
