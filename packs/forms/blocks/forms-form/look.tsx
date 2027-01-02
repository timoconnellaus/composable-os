// What is around a form that has a page to itself: the business's picture with the form's title and
// line, and the thank-you. A form needs no picture, and a picture that does not load is as none.
//
// The title and line are on the theme's own quiet colour, which the picture fades out of, so they
// read the same whatever the picture is. The thank-you says back only what the person typed here.
import type { Filler, OpenedForm } from "@composable-os/pack-forms/client";
import { CheckIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";

/** Where a picture is served from, at a width: the page's own media route. */
export type MediaUrl = (id: string, width: number) => string;

/** The form's title, line and picture: above the form on a phone, at its left on a computer. */
function Head({
  form,
  business,
  picture,
  sent,
}: {
  form: OpenedForm;
  business: string | undefined;
  picture: string | null;
  /** The answers have gone: a phone shows the thank-you alone, and that has the page's heading. */
  sent: boolean;
}) {
  const [broken, setBroken] = useState<string | null>(null);
  const shown = picture && picture !== broken ? picture : null;
  const Title = sent ? "p" : "h1";
  return (
    <div
      className={`min-h-40 grid-cols-5 overflow-hidden rounded-xl bg-muted @4xl:flex @4xl:flex-col ${sent ? "hidden" : "grid"}`}
    >
      <div
        className={`grid min-w-0 content-center gap-2 p-5 @4xl:gap-4 @4xl:p-10 ${shown ? "col-span-3 pr-2 @4xl:content-start" : "col-span-5 @4xl:flex-1"}`}
      >
        {business ? <p className="text-sm font-semibold">{business}</p> : null}
        {form.title ? (
          <Title className="text-3xl leading-tight font-bold break-words @4xl:text-5xl">
            {form.title}
          </Title>
        ) : null}
        {form.intro ? <p className="break-words @4xl:text-xl">{form.intro}</p> : null}
      </div>
      {shown ? (
        <div className="relative col-span-2 min-h-0 @4xl:min-h-72 @4xl:flex-1">
          <img
            src={shown}
            alt={form.picture?.alt ?? ""}
            className="absolute inset-0 size-full object-cover"
            onError={() => setBroken(shown)}
          />
          <div className="absolute inset-y-0 left-0 w-1/3 bg-linear-to-r from-muted to-transparent @4xl:inset-x-0 @4xl:bottom-auto @4xl:h-1/4 @4xl:w-full @4xl:bg-linear-to-b" />
        </div>
      ) : null}
    </div>
  );
}

/** The head and what is beside it, for a form on a page of its own. */
export function Page({
  form,
  business,
  picture,
  sent,
  children,
}: {
  form: OpenedForm;
  business: string | undefined;
  picture: string | null;
  sent: boolean;
  children: ReactNode;
}) {
  return (
    <section className="@container mx-auto w-full max-w-6xl">
      <div className="grid gap-6 @4xl:min-h-[44rem] @4xl:grid-cols-[2fr_3fr] @4xl:gap-0">
        <Head form={form} business={business} picture={picture} sent={sent} />
        <div className="@container mx-auto w-full min-w-0 max-w-xl self-center @4xl:max-w-2xl @4xl:py-10 @4xl:pl-12">
          {children}
        </div>
      </div>
    </section>
  );
}

/**
 * The thank-you: by the name just typed, in the business's own words, with the mobile and the
 * question as typed. When they will hear back is the business's to promise, so only its words say.
 */
export function Thanks({
  form,
  sent,
  children,
}: {
  form: OpenedForm;
  sent: Filler["sent"];
  children?: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  // The button they pressed has gone: a keyboard or a screen reader carries on from here.
  useEffect(() => heading.current?.focus(), []);
  return (
    <div className="grid gap-8">
      <div role="status" className="grid gap-5">
        <span className="grid size-13 place-items-center rounded-full bg-foreground text-background">
          <CheckIcon aria-hidden="true" className="size-7" />
        </span>
        <div className="grid gap-2">
          <h1
            ref={heading}
            tabIndex={-1}
            className="text-3xl leading-tight font-bold break-words outline-none"
          >
            {sent?.firstName ? `Thanks, ${sent.firstName}` : "Thanks"}
          </h1>
          <p className="whitespace-pre-line">{form.thanks ?? "Your answers were sent."}</p>
          {sent?.phone ? (
            <p>
              {sent.phone.label}: <strong>{sent.phone.value}</strong>
            </p>
          ) : null}
        </div>
        {sent?.message ? (
          <p className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-muted px-4 py-3 break-words whitespace-pre-line">
            <span className="sr-only">{sent.message.label}: </span>
            {sent.message.value}
          </p>
        ) : null}
      </div>
      {children}
    </div>
  );
}
