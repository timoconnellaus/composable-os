import { expect } from "vitest";
import { create, first, get, type Journey, list } from "./journey.ts";

/** A form is published, staff enter someone's answers, and the answer is dealt with. */
export const forms: Journey = async ({ admin, staff }) => {
  const form = await create(admin, "forms.form", {
    title: "How did you hear about us?",
    questions: { items: [{ kind: "text", key: "how", label: "Where did you hear about us?" }] },
  });
  await admin.call("record.update", {
    object: "forms.form",
    id: form.id,
    values: { status: "open" },
  });
  await admin.call("record.publish", { object: "forms.form", id: form.id });
  await staff.call("x.forms.enter", {
    formId: form.id,
    answers: { how: "A friend" },
  });
  const submissionId = first(await list(admin, "forms.submission"), "the submission").id;
  await staff.call("x.forms.move", { submissionId, to: "done" });
  const submission = await get(admin, "forms.submission", submissionId);
  expect(submission.values.status).toBe("done");
};
