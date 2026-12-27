// The mock-ups of Home's feed (stage 156): the member app's Home with the next class over the feed,
// a new post with its photos, What others see, who is going to a class, and the staff's posts. The
// people, posts and pictures are the docs pictures' (previews/data).
import type { PhotosHooks, ShownPhoto } from "@composable-os/client";
import { t } from "@composable-os/pack-community/messages";
import type { ComponentProps } from "react";
import { Hero } from "../../../../blocks/native-base/hero.tsx";
import { ScreenTop } from "../../../../blocks/native-base/screen.tsx";
import { ProfilePhoto } from "../../../../blocks/native-photos/profile-photo.tsx";
import {
  ClassView,
  type ClassViewProps,
} from "../../../../packs/bookings/blocks/bookings-native-timetable/class-view.tsx";
import { WhosGoing } from "../../../../packs/bookings/blocks/bookings-native-timetable/whos-going.tsx";
import {
  FeedView,
  type FeedViewProps,
} from "../../../../packs/community/blocks/community-native-feed/feed-view.tsx";
import {
  FeedPhotosContext,
  NO_PHOTOS,
} from "../../../../packs/community/blocks/community-native-feed/photos.tsx";
import { SeenView } from "../../../../packs/community/blocks/community-native-seen/seen-view.tsx";
import type {
  PostBoxProps,
  PostsViewProps,
} from "../../../../packs/community/blocks/community-posts/posts-view.tsx";
import { whatOthersSee } from "../data/community.ts";
import { pictureUrl } from "../data/content.ts";
import { fixture as community } from "./community.ts";

const none = () => undefined;
const nothing = async () => null;
const unused = async () => Promise.reject(new Error("A drawing sends nothing"));

const shown = (
  id: string,
  picture: string,
  width: number,
  height: number,
): [string, ShownPhoto] => {
  const source = { uri: pictureUrl(picture, width) };
  return [id, { id, type: "image/jpeg", width, height, large: source, small: source }];
};
const PHOTOS = new Map([
  shown("mfl_track", "med_market", 1600, 1200),
  shown("mfl_tom", "med_loaves", 800, 800),
  shown("mfl_mei", "med_rye", 800, 800),
]);
/** The photo hooks, answered at once. */
const hooks: Pick<
  PhotosHooks,
  "usePhotos" | "useProfilePhotos" | "useDeletePhoto" | "useTakePhotoDown" | "useRemoveProfilePhoto"
> = {
  ...NO_PHOTOS,
  usePhotos: () => ({ data: PHOTOS, isPending: false, error: null }),
  useProfilePhotos: () => ({ data: new Map(), isPending: false, error: null }),
  useRemoveProfilePhoto: () => ({
    data: undefined,
    isPending: false,
    error: null,
    mutate: none,
    mutateAsync: unused,
  }),
};

const next = (
  <ScreenTop title="Home">
    <Hero kicker="Next" title="Reformer" line="Today 5:30 pm · Tess Walker" onPress={none} />
  </ScreenTop>
);

export function HomeFrame(props: FeedViewProps) {
  return (
    <FeedPhotosContext value={hooks}>
      <FeedView {...props} />
    </FeedPhotosContext>
  );
}

export function SeenFrame(props: Omit<ComponentProps<typeof SeenView>, "picture">) {
  return (
    <SeenView
      {...props}
      picture={(name) => (
        <ProfilePhoto
          hooks={hooks}
          device={{ take: nothing, choose: nothing }}
          upload={unused}
          beside={name}
          seenBy={t("community.seen.photo")}
        />
      )}
    />
  );
}

export function GoingFrame(props: Omit<ClassViewProps, "going">) {
  const people = [
    { name: "Tom F", picture: "mfl_tom" },
    { name: "Mei Z", picture: "mfl_mei" },
    { name: "Dean H", picture: null },
    { name: "Ana R", picture: null },
    { name: "Sol K", picture: null },
  ];
  return (
    <ClassView
      {...props}
      going={
        <WhosGoing
          bookings={{
            useGoing: () => ({
              data: { going: { count: 8, people } },
              isPending: false,
              error: null,
            }),
          }}
          photos={hooks}
          klass={{ id: "cls_1", state: "scheduled", endsAt: null }}
          now={0}
        />
      }
    />
  );
}

const home: FeedViewProps = { ...community.home, above: next };
const posts: PostsViewProps = {
  coming: [
    {
      id: "pst_6",
      words: "Bring a friend on Saturday. Every class is open to a guest.",
      line: "Everyone · Thu 10 Dec, 6:30 am · 1 photo",
    },
  ],
  shown: [
    {
      id: "pst_2",
      words: "Track night is back. Thursdays, 6:30 pm, all paces.",
      line: "Everyone · Mon 7 Dec, 8:10 am · 1 photo",
    },
    {
      id: "pst_7",
      words: "Saturday's run starts at the front door at 7:00 am.",
      line: "Run Club · Sat 5 Dec, 5:05 pm",
    },
    {
      id: "pst_5",
      words: "Doors open at 5:30 am from Monday. The kettle's on for the first ten in.",
      line: "Everyone · Fri 4 Dec, 7:00 am · Pinned until Sun 13 Dec",
    },
  ],
  onNew: none,
  onChange: none,
};
const box: PostBoxProps = {
  changing: false,
  draft: {
    words: "Bring a friend on Saturday. Every class is open to a guest.",
    photos: [{ id: "mfl_1", url: pictureUrl("med_market", 400) }],
    group: null,
    later: true,
    date: "2026-12-10",
    time: "06:30",
    pinUntil: "",
  },
  onDraft: none,
  groups: [{ id: "grp_run", name: "Run Club" }],
  mayMove: true,
  today: "2026-12-07",
  mayAdd: true,
  adding: false,
  onAdd: none,
  busy: false,
  onSave: none,
  onTakeDown: none,
  onClose: none,
};

export const fixture = {
  home,
  kept: { ...home, kept: t("community.app.kept", { when: "8:30 am" }), refreshing: false },
  /** Members' posts off: the news and the gym's posts, and nothing to press on them. */
  postsOff: {
    ...home,
    onShare: undefined,
    rows: home.rows.filter((row) => "post" in row && row.post.business),
    actions: { ...home.actions, onLike: undefined, onComments: undefined },
  } satisfies FeedViewProps,
  empty: { ...home, rows: [] },
  loading: { ...home, rows: [], loading: true },
  newPost: {
    ...community.newPost,
    photos: {
      places: [0],
      device: { take: nothing, choose: nothing },
      upload: unused,
      onSending: none,
      onAdded: none,
      onRemoved: none,
      onEmpty: none,
    },
  },
  seen: { back: "Account", onBack: none, seen: whatOthersSee, onShow: none },
  seenLoading: { back: "Account", onBack: none, seen: null, onShow: none },
  going: {
    back: "Classes",
    onBack: none,
    className: "Reformer",
    when: "Today, 5:30 to 6:20 pm",
    facts: [
      { label: "Coach", value: "Tess Walker" },
      { label: "Room", value: "Studio 2" },
      { label: "Places", value: "5 of 14 places left" },
    ],
    actions: [{ label: "Book class", onPress: none }],
  },
  posts,
  noPosts: { ...posts, coming: [], shown: [] },
  box,
  boxChanging: { ...box, changing: true },
};
