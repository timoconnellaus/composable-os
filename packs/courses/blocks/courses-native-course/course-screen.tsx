// A course in the studio's app (stage 42), the sales page without a price (stage 101, ADR 1360):
// its name and summary, who it is for, what they can do by the end, the coach, what is inside
// with lesson titles and minutes, and members' reviews; "open" for a holder and a free preview. No price and no buy button: buying is on
// the web only (`noPurchase`). Whether the student holds the course is the host's (`useCourse`).
import { plural, say } from "@composable-os/client";
import type { CoursesHooks } from "@composable-os/pack-courses/client";
import { minutes } from "@composable-os/pack-courses/client";
import { View } from "react-native";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { Hero } from "../native-base/hero.tsx";
import { List } from "../native-base/list.tsx";
import { Row } from "../native-base/row.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";

export function CourseScreen({
  courses,
  slug,
  onOpenLesson,
}: {
  courses: Pick<CoursesHooks, "useCourse">;
  slug: string;
  /** Pushes the lesson's screen (LessonScreen). */
  onOpenLesson: (courseId: string, lessonKey: string) => void;
}) {
  const { data: course, isPending, error } = courses.useCourse(slug);
  const lessons = course?.sections.flatMap((section) => section.lessons) ?? [];
  // The session to try, shown to whoever does not have the course yet.
  const tryThis = course?.holds ? undefined : lessons.find((l) => l.preview && l.sample.length);
  const next = lessons.find((l) => !course?.done.includes(l.key)) ?? lessons[0];
  const sale = course?.sale;
  const facts = [
    sale?.weeks ? plural(sale.weeks, "week") : plural(lessons.length, "lesson"),
    sale?.sessionsPerWeek ? `${plural(sale.sessionsPerWeek, "session")} a week` : null,
    sale?.minutes ? `${plural(sale.minutes, "minute")} a session` : null,
    sale?.equipment,
  ].filter((fact): fact is string => Boolean(fact));
  return (
    <Screen title={course?.title ?? "Course"}>
      {isPending ? (
        <Text tone="muted" accessibilityRole="progressbar">
          Loading the course…
        </Text>
      ) : null}
      {error ? <Text accessibilityRole="alert">This course is not here.</Text> : null}
      {course ? (
        <>
          <Hero
            image="none"
            kicker={
              course.holds && lessons.length
                ? `${course.done.length} of ${lessons.length} done`
                : facts.join(" · ")
            }
            title={course.title ?? "Course"}
            line={course.summary ?? ""}
            {...(course.holds && next ? { onPress: () => onOpenLesson(course.id, next.key) } : {})}
          />
          {course.holds ? null : <Text>Find this course on the studio's website.</Text>}
          {course.sale.whoFor ? (
            <View>
              <GroupHeading label="Who it's for" hasCount={false} />
              <Text>{course.sale.whoFor}</Text>
            </View>
          ) : null}
          {course.sale.byTheEnd.length ? (
            <View>
              <GroupHeading label="By the end" hasCount={false} />
              {course.sale.byTheEnd.map((line) => (
                <Text key={line}>{`✓ ${line}`}</Text>
              ))}
            </View>
          ) : null}
          {course.sale.coachName ? (
            <View>
              <GroupHeading label={say("Your {term:staffmember}")} hasCount={false} />
              <Row title={course.sale.coachName} detail={course.sale.coachAbout} />
            </View>
          ) : null}
          {tryThis ? (
            <View>
              <GroupHeading label="Try a session" hasCount={false} />
              <Text>{tryThis.title}</Text>
              {tryThis.sample.map((line) => (
                <Text key={line}>{line}</Text>
              ))}
            </View>
          ) : null}
          <GroupHeading label="What's inside" hasCount={false} />
          <List empty="No lessons yet.">
            {course.sections.flatMap((section) =>
              section.lessons.map((lesson) => (
                <Row
                  key={lesson.key}
                  title={`${course.done.includes(lesson.key) ? "✓ " : ""}${lesson.title}`}
                  detail={[
                    section.title,
                    lesson.about,
                    minutes(lesson.duration),
                    lesson.preview && lesson.kind !== "session" ? "Free preview" : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  onPress={
                    course.holds || (lesson.preview && lesson.kind !== "session")
                      ? () => onOpenLesson(course.id, lesson.key)
                      : undefined
                  }
                />
              )),
            )}
          </List>
          {course.reviews.length ? (
            <View>
              <GroupHeading label="Reviews" hasCount={false} />
              {course.reviews.map((review) => (
                <Row
                  key={review.id}
                  title={`${"★".repeat(review.stars)}${"☆".repeat(5 - review.stars)} · ${review.by}`}
                  detail={review.words}
                />
              ))}
            </View>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}
