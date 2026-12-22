// Review mode's calls to the Feedback pack's tools (stage 105, packs/feedback/tools.ts). They are
// a pack's, not core's, so they are called by name and their answers typed here.

import type { ReviewState } from "@composable-os/ui/components/review";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { keepFailedOperation } from "#/components/review/capture";
import { OperationCallError } from "#/lib/operations";
import { callOperation } from "#/server/call-operation";

export interface ReviewComment {
  id: string;
  number: number | null;
  title: string | null;
  words: string | null;
  state: ReviewState;
  screen: string | null;
  element: string | null;
  chain: string[];
  pin: { x: number; y: number } | null;
  address: string | null;
  width: number | null;
  theme: "light" | "dark" | null;
  platform: "web" | "phone" | null;
  role: string | null;
  madeBy: string | null;
  madeByName: string | null;
  picture: string | null;
  whatChanged: string | null;
  waiting: boolean;
  lastReplyAt: string | null;
  changedAt: string | null;
  lastChange: "added" | "moved" | "replied" | "answered" | null;
  changedByAgent: boolean;
}

export interface ReviewReply {
  id: string;
  words: string | null;
  asks: boolean;
  answers: boolean;
  byAgent: boolean;
  author: string | null;
  authorName: string | null;
  moved: ReviewState | null;
  at: string | null;
}

export interface ReviewCommentFull extends ReviewComment {
  consoleErrors: { message: string; at: string | null }[];
  failedRequests: { method: string; url: string; status: number; at: string | null }[];
  replies: ReviewReply[];
}

export interface NewComment {
  words: string;
  chain: string[];
  pin?: { x: number; y: number };
  address: string;
  width: number;
  theme: "light" | "dark";
  platform: "web";
  role?: string;
  consoleErrors: { message: string; at?: string }[];
  failedRequests: { method: string; url: string; status: number; at?: string }[];
  picture?: string;
}

async function call<T>(name: string, input: unknown): Promise<T> {
  const result = await callOperation({ data: { name, input } });
  if (!result.ok) {
    keepFailedOperation(name, result.error.code);
    throw new OperationCallError(result.error);
  }
  return result.data as T;
}

const KEY = ["review"] as const;

/**
 * Every comment not done, asked again every 10 seconds while the page is open. It is refused
 * (a live host, no feedback:review, no Feedback pack) for whoever may not review: then there is
 * no review mode, and it is not asked again.
 */
export function useReviewComments() {
  return useQuery({
    queryKey: [...KEY, "list"],
    queryFn: () =>
      call<{ comments: ReviewComment[]; waiting: number; truncated: boolean }>(
        "x.feedback.commentList",
        {},
      ),
    retry: false,
    refetchInterval: (query) => (query.state.status === "error" ? false : 10_000),
    refetchOnWindowFocus: true,
  });
}

export function useReviewComment(id: string | null) {
  return useQuery({
    queryKey: [...KEY, "comment", id],
    queryFn: () => call<ReviewCommentFull>("x.feedback.commentGet", { commentId: id }),
    enabled: id !== null,
    refetchInterval: 10_000,
  });
}

/** A write to a comment, then the list and the comment asked for again. */
function useReviewWrite<I, O>(name: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: I) => call<O>(name, input),
    onSuccess: () => client.invalidateQueries({ queryKey: KEY }),
  });
}

export const useAddComment = () =>
  useReviewWrite<NewComment, ReviewComment>("x.feedback.commentAdd");

export const useReply = () =>
  useReviewWrite<{ commentId: string; words: string }, { comment: ReviewComment }>(
    "x.feedback.replyAdd",
  );

export const useMoveComment = () =>
  useReviewWrite<{ commentId: string; to: "open"; from?: ReviewState }, { comment: ReviewComment }>(
    "x.feedback.commentMove",
  );

export const useDoneComment = () =>
  useReviewWrite<{ commentId: string; from?: ReviewState }, { comment: ReviewComment }>(
    "x.feedback.commentDone",
  );

/** What went wrong, in words a person reads. */
export function problemOf(error: unknown): string | null {
  if (!error) return null;
  if (error instanceof OperationCallError && error.code === "conflict")
    return "Someone changed this comment just now. Look again and try once more.";
  return error instanceof Error ? error.message : "That did not work. Try again.";
}
