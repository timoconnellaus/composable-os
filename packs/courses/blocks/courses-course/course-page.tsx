// A course's page on a studio's site (stage 42), drawn as the sales page everything sold online
// shares (stage 101, ADR 1360): a banner, who it is for, what is inside with lesson titles and
// minutes, the free previews, members' reviews, and either the price and "Buy" or "Start". Whether the visitor holds the
// course, and its price, are the host's (`useCourse`); buying is the host's order and the
// provider's page (`useBuy`); a trailer plays with a token the host signs (`usePlayback`).
//
// What must be agreed to first (stage 44: the course's terms) is the host's answer too: when "Buy"
// is refused with it, the documents are shown inline (the web-agree block's step) and "Buy" is
// tried again (issue #292). A visitor's agreements travel in the buying call, held in memory until
// then; a member's are recorded as they agree. A minor is told a parent or guardian buys it.
import {
  type AgreeInput,
  type AgreementsHooks,
  agreementRefusal,
  forgetAfter,
  type PayingOrder,
  plural,
  purchaseErrorWords,
  type RefusedDocument,
  say,
  withAgreements,
} from "@composable-os/client";
import type { CoursesHooks } from "@composable-os/pack-courses/client";
import { COURSE, formatPrice, mediaPath, minutes } from "@composable-os/pack-courses/client";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { useForgetOnLeave } from "../ui-hooks/use-forget-on-leave.ts";
import { Input } from "../ui-input/input.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { SalePage, SalePageStars } from "../ui-sale-page/sale-page.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";
import { GuestAgreementStep, MemberAgreementStep } from "../web-agree/agreement-step.tsx";
import { type PayHooks, PayOrder } from "../web-pay/pay.tsx";

/** The agreements hooks the inline step uses: a member's (due, accept) and a visitor's (words). */
export type CourseAgreements = Pick<AgreementsHooks, "useDue" | "useAccept" | "useGuestVersions">;

export function CoursePage({
  courses,
  agreements,
  credit,
  slug,
  returnUrl,
  signedIn,
  onOpenLesson,
}: {
  courses: Pick<CoursesHooks, "useCourse" | "useBuy" | "usePlayback"> &
    // With these, a member who has done a third of it writes their review here.
    Partial<Pick<CoursesHooks, "useMyReview" | "useWriteReview">>;
  /** For what must be agreed to first, shown inline. Without it, the refusal is only named. */
  agreements?: CourseAgreements;
  /**
   * For credit and gift cards, used before the card (`createCreditHooks`). Left out, the payment
   * page opens straight away.
   */
  credit?: PayHooks | undefined;
  slug: string;
  /** Where the provider's page sends the buyer back to (one of the host's listed origins). */
  returnUrl: string;
  /** A signed-in customer buys as themselves; a guest gives their email. */
  signedIn: boolean;
  onOpenLesson: (courseId: string, lessonKey: string) => void;
}) {
  const { data: course, isPending, error } = courses.useCourse(slug);
  const trailer = courses.usePlayback(
    course?.trailer
      ? {
          media: course.trailer.media,
          record: { object: COURSE, id: course.id },
          field: "trailer",
        }
      : null,
  );
  const buy = courses.useBuy();
  const [email, setEmail] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The order started, when credit or a gift card may pay some of it first.
  const [paying, setPaying] = useState<PayingOrder | null>(null);
  // What the host said must be agreed to first.
  const [due, setDue] = useState<RefusedDocument[] | null>(null);
  // A visitor's agreements: this component's state only, kept if the order does not start
  // (nothing typed twice), forgotten once it starts and when they leave the page.
  const [agreed, setAgreed] = useState<AgreeInput[] | null>(null);
  // A member's "a copy is on its way".
  const [said, setSaid] = useState<string | null>(null);
  useForgetOnLeave(() => setAgreed(null));
  if (isPending) return <PageSkeleton inPage shape="record" label="the course" />;
  if (error || !course) return <FieldError>This course is not here.</FieldError>;

  async function onBuy(given: AgreeInput[] | null = agreed) {
    if (!course) return;
    setProblem(null);
    setBusy(true);
    try {
      const courseId = course.id;
      const outcome = await withAgreements((previous) =>
        forgetAfter(buy.start, {
          courseId,
          ...(signedIn ? {} : { email }),
          ...(!signedIn && given && previous?.kind !== "read_again" ? { agreements: given } : {}),
        }),
      );
      if (outcome.kind !== "done") setAgreed(null);
      if (outcome.kind === "due") {
        if (agreements) setDue(outcome.documents);
        else {
          setProblem(
            `Something must be agreed to first: ${outcome.documents.map((d) => d.title).join(", ")}.`,
          );
        }
        return;
      }
      if (outcome.kind === "minor_payer") {
        setProblem(outcome.message);
        return;
      }
      const order = outcome.value;
      // Recorded with the order: nothing of it is kept here any more.
      setAgreed(null);
      if (credit) {
        setPaying({ id: order.id, token: order.token });
        return;
      }
      const checkout = await buy.checkout.mutateAsync({
        id: order.id,
        ...(order.token ? { token: order.token } : {}),
        returnUrl,
      });
      window.location.assign(checkout.url);
    } catch (e) {
      const refusal = agreementRefusal(e);
      if (refusal) setAgreed(null);
      setProblem(
        purchaseErrorWords(e) ??
          (refusal
            ? refusal.message
            : e instanceof Error
              ? e.message
              : "We could not start your order"),
      );
    } finally {
      setBusy(false);
    }
  }

  if (due && agreements) {
    const back = () => setDue(null);
    return signedIn ? (
      <MemberAgreementStep
        agreements={agreements}
        documents={due}
        continueLabel="Agree and buy"
        onCancel={back}
        onAgreed={(copy) => {
          setDue(null);
          setSaid(copy);
          void onBuy(null);
        }}
      />
    ) : (
      <GuestAgreementStep
        agreements={agreements}
        documents={due}
        continueLabel="Agree and buy"
        onCancel={back}
        onAgreed={(given) => {
          setDue(null);
          setAgreed(given);
          void onBuy(given);
        }}
      />
    );
  }

  if (paying && credit) {
    return (
      <PayOrder
        credit={credit}
        order={paying}
        returnUrl={returnUrl}
        onBack={() => setPaying(null)}
      />
    );
  }

  const { sale } = course;
  const lessons = course.sections.flatMap((section) => section.lessons);
  const next = lessons.find((l) => !course.done.includes(l.key)) ?? lessons[0];
  // The session to try before buying, shown to whoever does not have the course yet.
  const tryThis = course.holds ? undefined : lessons.find((l) => l.preview && l.sample.length);
  const facts = [
    sale.weeks ? plural(sale.weeks, "week") : plural(lessons.length, "lesson"),
    sale.sessionsPerWeek ? `${plural(sale.sessionsPerWeek, "session")} a week` : null,
    sale.minutes ? `${plural(sale.minutes, "minute")} a session` : null,
    sale.equipment,
  ].filter((fact): fact is string => Boolean(fact));

  return (
    <SalePage
      title={course.title ?? ""}
      summary={course.summary}
      cover={course.cover ? mediaPath(course.cover.media, 1600) : null}
      kicker={
        course.holds && lessons.length ? `${course.done.length} of ${lessons.length} done` : null
      }
      facts={facts}
      whoFor={sale.whoFor}
      byTheEnd={sale.byTheEnd}
      coach={sale.coachName ? { name: sale.coachName, about: sale.coachAbout } : null}
      labels={{
        whoFor: "Who it's for",
        byTheEnd: "By the end",
        coach: say("Your {term:staffmember}"),
        inside: "What's inside",
        sample: "Try a session",
        reviews: "Reviews",
        stars: (n) => `${n} out of 5`,
      }}
      watch={
        trailer.data ? (
          // biome-ignore lint/a11y/useMediaCaption: captions come in the stream's own manifest.
          <video
            controls
            playsInline
            src={trailer.data.hls}
            poster={trailer.data.poster}
            className="w-full rounded-xl"
          />
        ) : null
      }
      sample={tryThis ? { title: tryThis.title, lines: tryThis.sample } : null}
      inside={course.sections.map((section) => ({
        key: section.key,
        title: section.title,
        lines: section.lessons.map((lesson) => ({
          key: lesson.key,
          title: `${course.done.includes(lesson.key) ? "✓ " : ""}${lesson.title}`,
          detail:
            [lesson.about, lesson.duration ? minutes(lesson.duration) : null]
              .filter(Boolean)
              .join(" · ") || null,
          action:
            course.holds || (lesson.preview && lesson.kind !== "session") ? (
              <Button size="sm" variant="ghost" onClick={() => onOpenLesson(course.id, lesson.key)}>
                {lesson.preview && !course.holds ? "Free to try" : "Open"}
              </Button>
            ) : null,
        })),
      }))}
      reviews={course.reviews}
      offer={
        course.holds ? (
          <Button
            onClick={() => {
              if (next) onOpenLesson(course.id, next.key);
            }}
          >
            {course.done.length ? "Continue" : "Start"}
          </Button>
        ) : !course.forSale ? (
          <p className="text-sm text-muted-foreground" data-cos="part:courses.course.included">
            Included with a membership
          </p>
        ) : (
          <Form
            className="grid gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void onBuy();
            }}
          >
            <span
              className="text-3xl font-bold phone:text-2xl"
              data-cos="part:courses.course.price"
            >
              {formatPrice(course.price, course.currency)}
            </span>
            {signedIn ? null : (
              <Field need="required" missing="Add your email">
                <FieldLabel htmlFor="buyer-email">Your email</FieldLabel>
                <Input
                  id="buyer-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </Field>
            )}
            <Button type="submit" disabled={busy}>
              Buy
            </Button>
            {said ? <p role="status">{said}</p> : null}
            {agreed ? (
              <p className="text-sm">
                What you agreed to is kept for this order: press Buy to try again.
              </p>
            ) : null}
            {problem ? <FieldError>{problem}</FieldError> : null}
          </Form>
        )
      }
    >
      {signedIn && courses.useMyReview && courses.useWriteReview ? (
        <MyReview
          courses={{ useMyReview: courses.useMyReview, useWriteReview: courses.useWriteReview }}
          courseId={course.id}
        />
      ) : null}
    </SalePage>
  );
}

/** A member's own review: written once they have done a third of it, then shown back to them. */
function MyReview({
  courses,
  courseId,
}: {
  courses: Pick<CoursesHooks, "useMyReview" | "useWriteReview">;
  courseId: string;
}) {
  const mine = courses.useMyReview(courseId);
  const write = courses.useWriteReview();
  const [stars, setStars] = useState(0);
  const [words, setWords] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const label = (n: number) => `${n} out of 5`;
  const own = write.data ?? mine.data?.mine;
  if (own) {
    return (
      <section className="flex flex-col gap-2" data-cos="part:courses.review.mine">
        <h2 className="text-lg font-semibold">Your review</h2>
        <SalePageStars stars={own.stars} label={label(own.stars)} />
        {own.words ? <p className="text-base">{own.words}</p> : null}
        {"shown" in own && own.shown ? null : (
          <p className="text-sm text-muted-foreground">Not on the page yet</p>
        )}
      </section>
    );
  }
  if (!mine.data?.mayWrite) return null;
  return (
    <Form
      className="flex max-w-lg flex-col gap-3"
      data-cos="part:courses.review.write"
      onSubmit={(e) => {
        e.preventDefault();
        setProblem(null);
        write
          .mutateAsync({ courseId, stars, ...(words.trim() ? { words: words.trim() } : {}) })
          .catch((error: { message?: string }) =>
            setProblem(error.message ?? "Your review was not saved"),
          );
      }}
    >
      <h2 className="text-lg font-semibold">Write a review</h2>
      <Field need="required" missing="Choose how many stars" empty={!stars}>
        <ToggleGroup
          type="single"
          variant="outline"
          aria-label="Stars"
          className="w-fit"
          value={stars ? String(stars) : ""}
          onValueChange={(v) => setStars(Number(v) || 0)}
        >
          {[1, 2, 3, 4, 5].map((n) => (
            <ToggleGroupItem key={n} value={String(n)} aria-label={label(n)}>
              {n}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </Field>
      <Field need="optional">
        <FieldLabel htmlFor="review-words">Your review</FieldLabel>
        <Textarea
          id="review-words"
          rows={3}
          maxLength={1000}
          value={words}
          onChange={(e) => setWords(e.target.value)}
        />
        {problem ? <FieldError>{problem}</FieldError> : null}
      </Field>
      <div>
        <Button type="submit" disabled={write.isPending}>
          Send review
        </Button>
      </div>
    </Form>
  );
}
