// Cards to check (stage 170, ADR 2301; mock-up: .kim/mockups/gym/offers/gym.html, "Cards to
// check"): what people have asked for that needs proof, oldest first. Staff look at the card and
// say yes with its last day, or no with why; the price is theirs from the yes, and they are
// emailed either way. Only an account with proof:check opens it (the host refuses anyone else).
import { formatDay } from "@composable-os/client";
import type { CoreOutput } from "@composable-os/core";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { createFileRoute, Link } from "@tanstack/react-router";
import { BadgeCheckIcon } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, ErrorState } from "#/components/empty-state";
import { PageCount, PageLayout } from "#/components/layout/page-layout";
import { GoodUntil } from "#/components/proof/good-until";
import { ProofCard } from "#/components/proof/proof-card";
import { formatDate } from "#/lib/format";
import { opensWith, read } from "#/lib/page-reads";
import { errorMessage, preloadOp, useOp, useOpMutation } from "#/lib/query";

export const Route = createFileRoute("/_app/proofs")({
  staticData: { pageWidth: "narrow", skeleton: "list" },
  loader: (page) => opensWith(page, [read("proof.toCheck", {})]),
  component: ProofsPage,
});

type Proof = CoreOutput<"proof.toCheck">["items"][number];

function ProofsPage() {
  const list = useOp("proof.toCheck", {});
  const items = list.data?.items ?? [];
  return (
    <PageLayout
      title="Cards to check"
      count={
        <PageCount value={list.data?.items.length} isPending={list.isPending} noun="to check" />
      }
      description="Look at the card, then say yes with its last day. The price is theirs from then."
    >
      {list.isError ? (
        <ErrorState
          title="Cards could not be loaded"
          error={list.error}
          onRetry={() => void list.refetch()}
        />
      ) : list.isPending ? (
        <Skeleton className="h-32" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={BadgeCheckIcon}
          title="Nothing to check"
          description="When someone asks for a price that needs proof, they're listed here."
        />
      ) : (
        <ul className="grid gap-3">
          {items.map((proof) => (
            <ToCheck key={proof.id} proof={proof} />
          ))}
        </ul>
      )}
    </PageLayout>
  );
}

function ToCheck({ proof }: { proof: Proof }) {
  const decide = useOpMutation("proof.decide", { invalidates: ["proof."] });
  async function answer(input: { yes: boolean; goodUntil?: string; words?: string }) {
    try {
      await decide.mutateAsync({ id: proof.id, ...input });
      toast.success(
        input.yes
          ? `${proof.kind} price for ${proof.personName} until ${formatDay(input.goodUntil ?? proof.suggestedUntil)}`
          : `${proof.personName} has been told`,
      );
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }
  return (
    <li className="grid gap-3 rounded-lg border border-border bg-card p-4">
      <div className="grid gap-0.5">
        <Link
          to="/people/$id"
          params={{ id: proof.personId }}
          className="w-fit font-medium underline-offset-4 hover:underline max-md:py-2"
        >
          {proof.personName}
        </Link>
        <span className="text-sm text-muted-foreground">
          {[
            proof.kind,
            `asked ${formatDate(proof.sentAt)}`,
            proof.sentBy === "guardian" ? "by their parent or guardian" : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </div>
      {proof.cardId ? (
        <ProofCard id={proof.cardId} whose={`${proof.personName}'s`} />
      ) : (
        <p className="text-sm">No photo: they'll show it at the desk.</p>
      )}
      <GoodUntil
        suggested={proof.suggestedUntil}
        about={`${proof.personName}, ${proof.kind}`}
        busy={decide.isPending}
        onYes={(goodUntil) => void answer({ yes: true, goodUntil })}
        onNo={(words) => void answer({ yes: false, ...(words ? { words } : {}) })}
      />
    </li>
  );
}
