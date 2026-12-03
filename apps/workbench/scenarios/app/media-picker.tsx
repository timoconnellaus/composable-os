import { ImageFieldEditor, MediaPicker } from "#/components/fields/media-picker";
import { definePart } from "../../src/define.ts";
import { Act, answerFetch, Toasts } from "../../src/fake/act.tsx";
import { OperationError, pending } from "../../src/fake/call-operation.ts";

const NAMES = [
  "Front desk",
  "Rings at dawn",
  "Kids class",
  "Deadlift platform",
  "Open gym",
  "Team photo",
];
const library = (n: number) => ({
  items: Array.from({ length: n }, (_, i) => ({
    object: "media",
    id: `med-${i + 1}`,
    values: {
      name: `${NAMES[i % NAMES.length]}${i >= NAMES.length ? ` ${Math.floor(i / NAMES.length) + 1}` : ""}.jpg`,
      alt: NAMES[i % NAMES.length],
      kind: "image",
    },
  })),
  nextCursor: n >= 60 ? "next" : null,
});

const picker = () => (
  <>
    <MediaPicker open onOpenChange={() => {}} onPick={() => {}} />
    <Toasts />
  </>
);

export default definePart({
  name: "MediaPicker / ImageFieldEditor",
  source: "apps/app/src/components/fields/media-picker.tsx",
  category: "Fields and editing",
  scenarios: {
    "Open: an empty library": {
      render: picker,
      answers: { "media.list": library(0) },
      height: 520,
      note: "Nothing says the library is empty.",
    },
    "Open: 6 pictures": { render: picker, answers: { "media.list": library(6) }, height: 760 },
    "Open: 60 pictures (the first page)": {
      render: picker,
      answers: { "media.list": library(60) },
      height: 900,
      note: "Only the first 60 are listed and there is no search.",
    },
    "Open: a long file name": {
      render: picker,
      answers: {
        "media.list": {
          items: [
            {
              object: "media",
              id: "med-long",
              values: {
                name: "2026-03-01 autumn intake open day group photo final FINAL v3 (edited).jpg",
                alt: "",
                kind: "image",
              },
            },
            ...library(2).items,
          ],
          nextCursor: null,
        },
      },
      height: 640,
    },
    "Open: still loading": {
      render: picker,
      answers: { "media.list": pending() },
      height: 520,
    },
    "Open: the library failed to load": {
      render: picker,
      answers: { "media.list": new OperationError("internal", "R2 bucket not bound") },
      height: 520,
      note: "A failed load looks like an empty library.",
    },
    "Open: an upload refused": {
      render: () => {
        answerFetch(/\/api\/media\?/, {
          status: 413,
          body: { error: { message: "That picture is 14.2 MB; at most 10 MB." } },
        });
        return <Act steps={[{ file: "#media-file", name: "open-day.jpg" }]}>{picker()}</Act>;
      },
      answers: { "media.list": library(6) },
      height: 760,
    },
    "Image field: empty": {
      render: () => (
        <div className="max-w-md p-4">
          <ImageFieldEditor value={null} onChange={() => {}} />
        </div>
      ),
    },
    "Image field: a picture chosen": {
      render: () => (
        <div className="max-w-md p-4">
          <ImageFieldEditor
            value={{ media: "med-jordan", alt: "Jordan at the rings" }}
            onChange={() => {}}
          />
        </div>
      ),
    },
  },
});
