import { expect } from "vitest";
import type { Journey } from "./journey.ts";

/** Someone leaves a comment on a page under review, is answered, and closes it. */
export const feedback: Journey = async ({ admin }) => {
  const comment = await admin.call<{ id: string }>("x.feedback.commentAdd", {
    words: "This button is hard to find",
    chain: ["screen:today/today", "button:add"],
    address: "https://app.example.com/today",
    width: 1280,
    theme: "light",
  });
  await admin.call("x.feedback.commentMove", {
    commentId: comment.id,
    to: "fixed",
    words: "Moved to the top",
  });
  await admin.call("x.feedback.commentDone", { commentId: comment.id });
  const read = await admin.call("x.feedback.commentGet", { commentId: comment.id });
  expect(JSON.stringify(read)).toContain("Moved to the top");
};
