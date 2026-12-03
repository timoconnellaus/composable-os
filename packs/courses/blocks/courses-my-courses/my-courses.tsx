// What a signed-in student holds (stage 42), with how far they are and where to carry on. Which
// courses they hold, and why, is the host's (`useMyCourses`). As the Courses section of My account
// (stage 48, `MyCoursesSection`), their course subscription follows, through My account's one
// subscriptions part; its card is My account's Payment method section.
import type { CoursesHooks } from "@composable-os/pack-courses/client";
import { MySubscription } from "../courses-subscription/my-subscription.tsx";
import { Button } from "../ui-button/button.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui-card/card.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";

const WHY = {
  bought: "Bought",
  bundle: "In a bundle",
  given: "Given to you",
  imported: "From your old account",
  subscription: "Through your subscription",
} as const;

export function MyCourses({
  courses,
  onContinue,
}: {
  courses: Pick<CoursesHooks, "useMyCourses">;
  /**
   * Opens a course where to carry on. Left out (as a section of My account, ADR 0710), there is no
   * button.
   */
  onContinue?: (courseId: string, lessonKey: string | null) => void;
}) {
  const { data, isPending, error } = courses.useMyCourses();
  if (isPending) return <p aria-busy="true">Loading your courses…</p>;
  if (error || !data) return <FieldError>We could not load your courses.</FieldError>;
  if (!data.courses.length) {
    return (
      <EmptyState
        title="You have no courses yet"
        noFirstStep="made-elsewhere"
        description="Courses you buy, or that come with your subscription, show here with where to carry on."
      />
    );
  }
  return (
    <ul className="grid gap-4" aria-label="My courses">
      {data.courses.map((course) => (
        <li key={course.id}>
          <Card>
            <CardHeader>
              <CardTitle>{course.title}</CardTitle>
              <CardDescription>
                {`${WHY[course.why]} · ${course.complete ? "Complete" : `${course.done} of ${course.counted} lessons done`}`}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <progress
                value={course.done}
                max={Math.max(course.counted, 1)}
                aria-label="Progress"
                className="w-full"
              />
              {onContinue ? (
                <Button onClick={() => onContinue(course.id, course.continueWith)}>
                  {course.done ? "Carry on" : "Start"}
                </Button>
              ) : null}
            </CardContent>
          </Card>
        </li>
      ))}
    </ul>
  );
}

/**
 * The Courses section of My account (ADR 0710): what they hold, then their course subscription,
 * when they have one, with what they can do to it (`courses-subscription`).
 */
export function MyCoursesSection({
  courses,
}: {
  courses: Pick<
    CoursesHooks,
    "useMyCourses" | "useMySubscriptions" | "useCancelSubscription" | "useResumeSubscription"
  >;
  /** Given by the account shell; the card is My account's Payment method section. */
  returnUrl?: string;
}) {
  return (
    <div className="grid gap-6">
      <MyCourses courses={courses} />
      <MySubscription courses={courses} empty={null} />
    </div>
  );
}
