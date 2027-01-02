// @vitest-environment happy-dom
// A question to the business as a person asks it (#1496), on the website and in the app: nothing
// chosen for them, what is missing said at its field, and a thank-you that says back what they
// typed. A form with no picture, an anonymous one and one that offers nothing next show none of it.
import { act, type ComponentType, type ReactNode, useEffect } from "react";
import { describe, expect, it, vi } from "vitest";
import { week } from "../../../apps/screens/previews/data/bookings.ts";
import { questionForm } from "../../../apps/screens/previews/data/forms.ts";
import { makeUpHooks } from "../../../apps/screens/previews/data/make-ups.ts";
import { type Answers, fakeClient, react } from "../../../apps/screens/src/fake.ts";
import { FreeClassOffer } from "../../bookings/blocks/bookings-free-class/free-class.tsx";
import type { BookingsOperations, FreeClasses } from "../../bookings/client/index.ts";
import { page, says, saysNo } from "../../bookings/test/pressing.tsx";
import { FormBlock } from "../blocks/forms-form/form.tsx";
import { FormScreen } from "../blocks/forms-native-form/form-screen.tsx";
import {
  createFormsHooks,
  FORMS_HOOKS_CALL,
  type FormsOperations,
  type OpenedForm,
} from "../client/index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const { draw, press, type, find } = page(new Date("2026-03-02T09:30:00Z"));
const QUESTION = "Do you run beginner classes on Saturdays?";
const mediaUrl = (id: string) => `/pictures/${id}`;
const next = () => "Something next";

function asked(form: Partial<OpenedForm>, answers: Answers<FormsOperations> = {}) {
  const submit = vi.fn((_: unknown) => ({ received: true }) as const);
  const forms = createFormsHooks(
    react,
    fakeClient<FormsOperations>(FORMS_HOOKS_CALL, {
      "x.forms.form": { ...questionForm, ...form },
      "x.forms.submit": submit,
      ...answers,
    }),
  );
  return { submit, forms };
}

interface Look {
  next?: (given: { picture: string | null }) => ReactNode;
  Turnstile?: ComponentType<{ onToken: (token: string | null) => void }>;
}

let drawn = 0;
/** A widget that tells its token each time it is given a new function to tell it with. */
function Turnstile({ onToken }: { onToken: (token: string | null) => void }) {
  drawn += 1;
  if (drawn > 20) throw new Error("The spam check is drawn for ever");
  useEffect(() => onToken("token"), [onToken]);
  return null;
}

const skins = [
  {
    skin: "web",
    show: async (form: Partial<OpenedForm> = {}, look: Look = { next }) => {
      const { forms, submit } = asked(form);
      await draw(
        <FormBlock forms={forms} slug="ask" business="Kestrel" mediaUrl={mediaUrl} {...look} />,
      );
      return submit;
    },
    ask: async () => {
      const box = document.querySelector("textarea") as HTMLTextAreaElement;
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(
          box,
          QUESTION,
        );
        box.dispatchEvent(new Event("input", { bubbles: true }));
      });
    },
    chosen: () => document.querySelectorAll('[aria-checked="true"], input:checked').length,
    picture: () => document.querySelector("img")?.getAttribute("src"),
  },
  {
    skin: "native",
    show: async (form: Partial<OpenedForm> = {}, look: Look = { next }) => {
      const { forms, submit } = asked(form);
      await draw(<FormScreen forms={forms} slug="ask" mediaUrl={mediaUrl} {...look} />);
      return submit;
    },
    ask: () => type("Your question", QUESTION),
    chosen: () => document.querySelectorAll('[data-checked="true"]').length,
    picture: () => document.querySelector("rn-image")?.getAttribute("data-uri"),
  },
];

describe.each(skins)(
  "a question to the business ($skin)",
  ({ skin, show, ask, chosen, picture }) => {
    /** The app reads the question out with its first box. */
    const first = skin === "native" ? "Your name, First name" : "First name";
    const fill = async () => {
      await ask();
      await type(first, "Ella");
      await type("Last name (optional)", "Novak");
      await type("Mobile", "0491 570 006");
      await type("Email", "ella@example.com");
    };

    it("is asked, then thanked by the name just typed", async () => {
      const submit = await show();
      says("Ask us anything");
      expect(picture()).toBe("/pictures/med_rack");
      await fill();
      await press("No");
      await press("Send question");
      expect(submit).toHaveBeenCalledWith(
        expect.objectContaining({
          answers: {
            message: QUESTION,
            name: "Ella Novak",
            mobile: "0491 570 006",
            email: "ella@example.com",
            offers: false,
          },
        }),
      );
      says("Thanks, Ella");
      says("We'll text you back within a day.");
      says("0491 570 006");
      says(QUESTION);
      says("Something next");
    });

    it("chooses nothing about offers for them: left alone it is asked again, and nothing goes", async () => {
      const submit = await show();
      expect(chosen()).toBe(0);
      await fill();
      await press("Send question");
      expect(submit).not.toHaveBeenCalled();
      says("Choose Yes or No");
      expect(chosen()).toBe(0);
      // Sent back once, they answer what was missed and everything typed before still goes.
      await press("No");
      await press("Send question");
      expect(submit).toHaveBeenCalledWith(
        expect.objectContaining({
          answers: {
            message: QUESTION,
            name: "Ella Novak",
            mobile: "0491 570 006",
            email: "ella@example.com",
            offers: false,
          },
        }),
      );
    });

    it("takes a spam check that tells its token on every draw, without drawing for ever", async () => {
      drawn = 0;
      const submit = await show({ turnstile: true }, { Turnstile });
      await fill();
      await press("No");
      await press("Send question");
      expect(submit).toHaveBeenCalledWith(expect.objectContaining({ turnstileToken: "token" }));
    });

    it("with no name and no mobile, thanks them and says neither", async () => {
      const items = questionForm.questions.items.filter((q) => q.key === "message");
      await show({ questions: { items }, thanks: null });
      await ask();
      await press("Send question");
      says("Thanks");
      saysNo("Thanks,");
      saysNo("Mobile");
      saysNo("text you back on");
    });

    it("an anonymous form says back nothing of theirs", async () => {
      const items = questionForm.questions.items.filter((q) => q.key !== "offers");
      const submit = await show({ questions: { items }, anonymous: true });
      await fill();
      await press("Send question");
      expect(submit).toHaveBeenCalledTimes(1);
      says("Thanks");
      for (const theirs of ["Ella", "0491 570 006", QUESTION]) saysNo(theirs);
    });

    it("with no picture, own button words or offer turned on, shows none of them", async () => {
      const items = questionForm.questions.items.filter((q) => q.key === "message");
      await show({ questions: { items }, picture: null, sendLabel: null, nextStep: false });
      expect(picture()).toBeFalsy();
      expect(find("Send question")).toBeUndefined();
      await ask();
      await press("Send");
      says("Thanks");
      saysNo("Something next");
    });
  },
);

describe("a free class offered under the thank-you", () => {
  const free: FreeClasses = {
    on: true,
    mine: true,
    classes: week.classes.slice(0, 2),
    asks: { postcode: false, birthDate: false },
    offers: null,
    turnstile: false,
    shown: null,
  } as FreeClasses;
  const offer = (data: Partial<FreeClasses>) =>
    draw(
      <FreeClassOffer
        bookings={makeUpHooks({
          "x.bookings.freeClasses": { ...free, ...data },
        } as Answers<BookingsOperations>)}
        url="/free-class"
        picture={null}
      />,
    );

  it("is one button to the page where a class is picked", async () => {
    await offer({});
    says("Want to try a class first?");
    says("Your first one is free. No card needed.");
    expect(document.querySelectorAll("a, button")).toHaveLength(1);
    expect(document.querySelector('a[href="/free-class"]')?.textContent).toBe("Pick a free class");
  });

  it("is not there with free classes off, none to pick, or theirs already had", async () => {
    for (const data of [{ on: false }, { classes: [] }, { mine: false }]) {
      await offer(data);
      expect(document.body.textContent, JSON.stringify(data)).toBe("");
    }
  });

  it("does not promise it is free where that depends on their postcode", async () => {
    await offer({ asks: { postcode: true, birthDate: false } });
    says("Want to try a class first?");
    saysNo("Your first one is free");
  });
});
