// What someone asked on an enquiry form (issue 1497), against the SDK's test host: their own words,
// from the questions of the version they answered, for many people in one read. Spam, surveys and
// the details of a person are not it.
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import extension from "../index.ts";

const questions = {
  items: [
    { kind: "text", key: "name", label: "Name", map: { to: "person", field: "name" } },
    { kind: "text", key: "heard", label: "How did you hear of us?" },
    { kind: "text", key: "ask", label: "Anything to ask?", long: true },
    { kind: "email", key: "email", label: "Email" },
  ],
};
const answers = (given: Record<string, unknown>) => ({
  answers: Object.entries(given).map(([key, value]) => ({ key, value })),
});
const sent = (id: string, person: string, createdAt: string, more: Record<string, unknown>) => ({
  id,
  person,
  form: "frm_1",
  version: 1,
  kind: "enquiry",
  status: "new",
  via: "site",
  createdAt,
  ...more,
});

async function ask(rows: ({ id: string } & Record<string, unknown>)[], personIds: string[]) {
  const reads: unknown[] = [];
  const host = createTestHost(extension, {
    records: { "forms.form": [{ id: "frm_1", title: "Ask us" }], "forms.submission": rows },
    operations: {
      "record.version": (input) => {
        reads.push(input);
        return { version: input.version, values: { questions } };
      },
    },
  });
  const { items } = (await host.runTool("lastAsked", { personIds })) as {
    items: { personId: string; words: string; via: string | null; submissionId: string }[];
  };
  return { items, reads, host };
}

describe("what someone asked (test host)", () => {
  it("is their latest words, for many people, each form version read once", async () => {
    const { items, reads } = await ask(
      // Newest first, as the host answers them (apps/runner/test/enquiries-board.test.ts).
      [
        sent("s2", "per_ella", "2027-01-02T00:00:00.000Z", {
          answers: answers({ name: "Ella Novak", heard: "A friend", ask: " Is there parking? " }),
        }),
        sent("s1", "per_ella", "2027-01-01T00:00:00.000Z", {
          answers: answers({ name: "Ella Novak", ask: "An older question" }),
        }),
        sent("s3", "per_sam", "2027-01-01T00:00:00.000Z", {
          via: "app",
          answers: answers({ name: "Sam Reid", heard: "Walking past" }),
        }),
        sent("s4", "per_unasked", "2027-01-02T00:00:00.000Z", {
          answers: answers({ ask: "Not read" }),
        }),
      ],
      ["per_ella", "per_sam"],
    );
    expect(items.sort((a, b) => a.personId.localeCompare(b.personId))).toMatchObject([
      { personId: "per_ella", submissionId: "s2", words: "Is there parking?", via: "site" },
      // Nothing under the long question: the short one they did answer.
      { personId: "per_sam", submissionId: "s3", words: "Walking past", via: "app" },
    ]);
    expect(reads).toHaveLength(1);
  });

  it("is never spam, a survey, or only their details", async () => {
    const { items } = await ask(
      [
        sent("s1", "per_spam", "2027-01-01T00:00:00.000Z", {
          status: "spam",
          answers: answers({ ask: "Buy now" }),
        }),
        sent("s2", "per_survey", "2027-01-01T00:00:00.000Z", {
          kind: "survey",
          answers: answers({ ask: "Good" }),
        }),
        sent("s3", "per_details", "2027-01-01T00:00:00.000Z", {
          answers: answers({ name: "Kim Lee", email: "kim@example.com", ask: "  " }),
        }),
      ],
      ["per_spam", "per_survey", "per_details"],
    );
    expect(items).toEqual([]);
  });

  it("is for staff who may read answers", async () => {
    const { host } = await ask([], ["per_ella"]);
    const tool = host.manifest.tools.lastAsked;
    expect(tool).toMatchObject({ risk: "read", permission: "forms:answer" });
    expect(tool?.audiences ?? ["staff"]).toEqual(["staff"]);
  });
});
