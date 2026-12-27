// The course builder (stage 42), a staff block in the company's web app: sections and lessons in
// order (moved by buttons, so by keyboard too), each lesson's kind, video from the media library,
// session from a published Programs program, text, preview flag and minutes; save, then publish.
// The edits are the pack's pure `outlineEdits`, which never change a lesson's key; the host checks
// the outline on save (its schema, a video that is ready, a program that exists) and a person
// publishes (an assistant's request to publish waits for one, ADR 0480).
import type { CoursesHooks, LessonKind, Outline } from "@composable-os/pack-courses/client";
import { asOutline, COURSE, lessonKindsOf, outlineEdits } from "@composable-os/pack-courses/client";
import { useEffect, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Checkbox } from "../ui-checkbox/checkbox.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";

const KINDS: { value: LessonKind; label: string }[] = [
  { value: "video", label: "Video" },
  { value: "text", label: "Text" },
  { value: "session", label: "Training session" },
  { value: "download", label: "Download" },
];

export function CourseBuilder({
  courses,
  courseId,
}: {
  courses: Pick<
    CoursesHooks,
    | "useWorkingCopy"
    | "useSaveOutline"
    | "usePublishCourse"
    | "useLibraryVideos"
    | "usePublishedPrograms"
    | "useCourseSchema"
  >;
  courseId: string;
}) {
  const working = courses.useWorkingCopy(courseId);
  const videos = courses.useLibraryVideos();
  const programs = courses.usePublishedPrograms();
  const schema = courses.useCourseSchema();
  const save = courses.useSaveOutline();
  const publish = courses.usePublishCourse();
  const [outline, setOutline] = useState<Outline | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [newSection, setNewSection] = useState("");
  // Only what the host takes now: a training session is a lesson only while Programs is on.
  const taken = schema.data ? lessonKindsOf(schema.data) : null;
  const kinds = KINDS.filter((kind) =>
    taken ? taken.includes(kind.value) : kind.value !== "session",
  );

  useEffect(() => {
    if (working.data && !outline) setOutline(asOutline(working.data.values.outline));
  }, [working.data, outline]);

  if (working.isPending || schema.isPending || !outline)
    return <PageSkeleton shape="record" label="the course" />;
  if (working.error) return <FieldError>This course is not here.</FieldError>;

  /** Runs the step and says how it went: `done`, or the host's reason (`failed` without one). */
  const act = async (step: () => Promise<unknown>, done: string, failed: string) => {
    setMessage(null);
    try {
      await step();
      setMessage(done);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : failed);
    }
  };
  const saveOutline = () => save.mutateAsync({ object: COURSE, id: courseId, values: { outline } });
  const onSave = () => act(saveOutline, "Saved", "Not saved");
  // A person publishes what they see: the working copy is saved first.
  const onPublish = () =>
    act(
      async () => {
        await saveOutline();
        await publish.mutateAsync({ object: COURSE, id: courseId });
      },
      "Published",
      "Not published",
    );

  return (
    <section className="grid gap-6" aria-label="Course builder">
      {outline.sections.map((section, s) => (
        <fieldset key={section.key} className="grid gap-3 rounded-lg border p-4">
          <legend className="px-1 font-semibold">{section.title}</legend>
          <ol className="grid gap-3">
            {(section.lessons ?? []).map((lesson, i) => (
              <li
                key={lesson.key}
                className="grid gap-2 rounded border p-3"
                aria-label={lesson.title}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    aria-label="Lesson title"
                    value={lesson.title}
                    onChange={(e) =>
                      setOutline(
                        outlineEdits.updateLesson(outline, lesson.key, { title: e.target.value }),
                      )
                    }
                  />
                  <span className="text-sm">
                    {KINDS.find((k) => k.value === lesson.kind)?.label}
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label="Move up"
                    disabled={i === 0}
                    onClick={() =>
                      setOutline(outlineEdits.moveLesson(outline, lesson.key, section.key, i - 1))
                    }
                  >
                    ↑
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label="Move down"
                    onClick={() =>
                      setOutline(outlineEdits.moveLesson(outline, lesson.key, section.key, i + 1))
                    }
                  >
                    ↓
                  </Button>
                  {s > 0 ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setOutline(
                          outlineEdits.moveLesson(
                            outline,
                            lesson.key,
                            outline.sections[s - 1]?.key ?? section.key,
                            999,
                          ),
                        )
                      }
                    >
                      To the section above
                    </Button>
                  ) : null}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setOutline(outlineEdits.removeLesson(outline, lesson.key))}
                  >
                    Remove
                  </Button>
                </div>
                <Field orientation="horizontal">
                  <Checkbox
                    id={`lesson-preview-${lesson.key}`}
                    checked={lesson.preview === true}
                    onCheckedChange={(on) =>
                      setOutline(
                        outlineEdits.updateLesson(outline, lesson.key, {
                          preview: on === true,
                        }),
                      )
                    }
                  />
                  <FieldLabel htmlFor={`lesson-preview-${lesson.key}`} className="font-normal">
                    Free preview
                  </FieldLabel>
                </Field>
                {lesson.kind === "video" || lesson.kind === "session" ? (
                  <Field
                    className="gap-1 text-sm"
                    need={lesson.kind === "video" ? undefined : "optional"}
                  >
                    <FieldLabel htmlFor={`lesson-video-${lesson.key}`}>
                      {lesson.kind === "video" ? "Video" : "Video to follow along to"}
                    </FieldLabel>
                    <Select
                      value={("video" in lesson && lesson.video?.media) || ""}
                      onValueChange={(value) =>
                        setOutline(
                          outlineEdits.updateLesson(outline, lesson.key, {
                            video: value ? { media: value } : undefined,
                          }),
                        )
                      }
                      none="No video"
                    >
                      <SelectTrigger id={`lesson-video-${lesson.key}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {(videos.data?.items ?? []).map((v) => (
                          <SelectItem key={v.id} value={v.id}>
                            {String(v.values.name ?? v.id)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                ) : null}
                {lesson.kind === "session" ? (
                  <Field className="gap-1 text-sm">
                    <FieldLabel htmlFor={`lesson-program-${lesson.key}`}>
                      Program (week 1, first session)
                    </FieldLabel>
                    <Select
                      value={("program" in lesson && lesson.program) || ""}
                      onValueChange={(value) =>
                        setOutline(
                          outlineEdits.updateLesson(outline, lesson.key, {
                            program: value,
                            week: 1,
                            session: 0,
                          }),
                        )
                      }
                    >
                      <SelectTrigger id={`lesson-program-${lesson.key}`}>
                        <SelectValue placeholder="Choose a published program" />
                      </SelectTrigger>
                      <SelectContent>
                        {(programs.data?.items ?? []).map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {String(p.values.title ?? p.title ?? p.id)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                ) : null}
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-2">
            {kinds.map((kind) => (
              <Button
                key={kind.value}
                size="sm"
                variant="outline"
                onClick={() =>
                  setOutline(
                    outlineEdits.addLesson(
                      outline,
                      section.key,
                      kind.value,
                      `New ${kind.label.toLowerCase()}`,
                    ),
                  )
                }
              >
                {`Add ${kind.label.toLowerCase()}`}
              </Button>
            ))}
          </div>
        </fieldset>
      ))}
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!newSection.trim()) return;
          setOutline(outlineEdits.addSection(outline, newSection.trim()));
          setNewSection("");
        }}
      >
        <Field className="gap-1 w-auto">
          <FieldLabel htmlFor="new-section">New section</FieldLabel>
          <Input
            id="new-section"
            value={newSection}
            onChange={(e) => setNewSection(e.target.value)}
          />
        </Field>
        <Button type="submit" variant="outline">
          Add section
        </Button>
      </form>
      <div className="flex gap-2">
        <Button onClick={() => void onSave()} disabled={save.isPending}>
          Save
        </Button>
        <Button
          variant="secondary"
          onClick={() => void onPublish()}
          disabled={save.isPending || publish.isPending}
        >
          Publish
        </Button>
      </div>
      {message ? <p role="status">{message}</p> : null}
    </section>
  );
}
