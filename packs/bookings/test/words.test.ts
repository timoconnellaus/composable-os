// The Bookings blocks' words (stage 86 Part H): a block takes `useWords` from the pack's client,
// with the client app's own words (`../../messages/bookings.ts`, here the platform's, empty) over
// the pack's English, in the product's glossary read from the host's `glossary.get`.
import type { ClientHolding, Translation, UseMutation, UseQuery } from "@composable-os/client";
import { describe, expect, it } from "vitest";
import { createBookingsHooks, messages } from "../client/index.ts";
import platformOwn from "../messages/bookings.ts";

/** What the gym's host answers for `glossary.get`. */
const GYM = { glossary: { person: { one: "member", other: "members" } } };

const useQuery = ((options: { enabled?: boolean }) => ({
  data: options.enabled === false ? undefined : GYM,
  isPending: false,
  error: null,
})) as UseQuery;
const useMutation = (() => ({})) as unknown as UseMutation;

function client(operations: string[]): ClientHolding {
  return {
    operations: Object.fromEntries(operations.map((o) => [o, {}])),
    query: (name: string, input: unknown) => ({
      queryKey: [name, input],
      queryFn: async () => GYM,
    }),
    mutation: () => ({ mutationKey: [], mutationFn: async () => null }),
  } as ClientHolding;
}

describe("a bookings block's words", () => {
  it("the pack's English, the app's own words over it, in the gym's glossary", () => {
    const bookings = createBookingsHooks(
      { useQuery, useMutation },
      client(["glossary.get", "x.bookings.timetable"]),
    );
    // The platform's own file sets no key: the pack's English.
    expect(bookings.useWords(platformOwn).t("pack.label")).toBe(messages["pack.label"]);
    // A client app's own words win, with glossary terms in the product's.
    const own: Translation<typeof messages> = { "pack.label": "{Term:person} classes" };
    const { t, errorText } = bookings.useWords(own);
    expect(t("pack.label")).toBe("Member classes");
    // A refusal's key from the host, named with the pack's id, reads in the same words.
    expect(errorText({ message: "English", words: { key: "bookings.pack.label" } })).toBe(
      "Member classes",
    );
  });

  it("on a client without glossary.get, the platform's neutral words", () => {
    const bookings = createBookingsHooks({ useQuery, useMutation }, client([]));
    const own: Translation<typeof messages> = { "pack.label": "{Term:person} classes" };
    expect(bookings.useWords(own).t("pack.label")).toBe("Person classes");
  });
});
