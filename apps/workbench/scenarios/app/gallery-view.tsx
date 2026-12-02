import { PageLayout } from "#/components/layout/page-layout";
import { type GallerySpec, GalleryView } from "#/components/views/gallery-view";
import { definePart } from "../../src/define.ts";
import { OperationError, pending } from "../../src/fake/call-operation.ts";
import { PageBox } from "../../src/fake/lists.tsx";
import {
  classInfo,
  type FakeRecord,
  makeClasses,
  recordList,
  SETTINGS,
  USER_LIST,
} from "./_lists.ts";

const SPEC: GallerySpec = { imageField: "photo", cardFields: ["startsAt", "coach", "room"] };

/** The gallery in a list page's scrolling body, which its rows are virtualised in. */
function Gallery({ spec = SPEC }: { spec?: GallerySpec }) {
  return (
    <PageBox height={640}>
      <PageLayout title="Classes" width="fluid">
        <GalleryView info={classInfo} spec={spec} />
      </PageLayout>
    </PageBox>
  );
}

function over(classes: readonly FakeRecord[]) {
  return { "settings.get": SETTINGS, "user.list": USER_LIST, "record.list": recordList(classes) };
}

const base = { "settings.get": SETTINGS, "user.list": USER_LIST };

export default definePart({
  name: "GalleryView",
  source: "apps/app/src/components/views/gallery-view.tsx",
  category: "Lists and views",
  scenarios: {
    "Photos as the host stores them": {
      note: "An image field holds a media id, not a URL, so every card shows initials in a 32px circle.",
      render: () => <Gallery />,
      answers: over(makeClasses({ perDay: 1 })),
    },
    "Photos as URLs": {
      note: "Only an http(s) URL shows a picture, and then only as a 32px avatar.",
      render: () => <Gallery />,
      answers: over(makeClasses({ perDay: 1, photos: "urls" })),
    },
    "No photos": {
      render: () => <Gallery />,
      answers: over(makeClasses({ perDay: 1, photos: "none" })),
    },
    "Many (paged by 60)": {
      note: "Around 600 classes: rows of cards are virtualised and the next 60 load near the end.",
      render: () => <Gallery />,
      answers: over(makeClasses({ perDay: 20, photos: "urls" })),
    },
    "Three cards": {
      render: () => <Gallery />,
      answers: over(makeClasses({ perDay: 1 }).slice(0, 3)),
    },
    "No card fields": {
      render: () => <Gallery spec={{ imageField: "photo", cardFields: [] }} />,
      answers: over(makeClasses({ perDay: 1, photos: "urls" })),
    },
    Empty: {
      render: () => <Gallery />,
      answers: over([]),
    },
    Loading: {
      render: () => <Gallery />,
      answers: { ...base, "record.list": pending() },
    },
    "Failed to load": {
      render: () => <Gallery />,
      answers: {
        ...base,
        "record.list": new OperationError("forbidden", "You don't have permission to see classes."),
      },
    },
  },
});
