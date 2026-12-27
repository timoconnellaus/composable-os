// The mock-ups of challenges (stage 184): the card on a member's Home and one challenge's page, and
// for staff the list, a new one with what members see beside it, and who is in one. The people and
// the challenges are the docs pictures' (previews/data).
import { blankChallenge } from "@composable-os/pack-community/client";
import type { ComponentProps } from "react";
import { Button } from "../../../../blocks/native-base/button.tsx";
import { Hero } from "../../../../blocks/native-base/hero.tsx";
import { ScreenTop } from "../../../../blocks/native-base/screen.tsx";
import { ChallengeEditor } from "../../../../packs/community/blocks/community-challenges/challenge-editor.tsx";
import { ChallengePeoplePage } from "../../../../packs/community/blocks/community-challenges/challenge-people.tsx";
import {
  type ChallengesHooks,
  ChallengesScreen,
} from "../../../../packs/community/blocks/community-challenges/challenges-screen.tsx";
import { ChallengeView } from "../../../../packs/community/blocks/community-native-challenges/challenge-view.tsx";
import { ChallengesList } from "../../../../packs/community/blocks/community-native-challenges/challenges-card.tsx";
import { FeedView } from "../../../../packs/community/blocks/community-native-feed/feed-view.tsx";
import {
  challengeList,
  challengePeople,
  challenges,
  deciding,
  joined,
  logging,
  made,
} from "../data/challenges.ts";
import { fixture as community } from "./community.ts";

const none = () => undefined;

/** Hooks that answer at once and send nothing. */
const hooks = new Proxy(
  {},
  {
    get: (_target, name) => () => ({
      data:
        name === "useChallengeList"
          ? challengeList
          : name === "useChallengePeople"
            ? challengePeople
            : name === "usePeople"
              ? { items: [] }
              : undefined,
      error: null,
      isPending: false,
      mutateAsync: async () => ({}),
    }),
  },
) as ChallengesHooks;

export function HomeFrame() {
  const card = {
    key: "challenges",
    card: <ChallengesList challenges={challenges.challenges} onOpen={none} />,
  };
  const [first, ...rest] = community.home.rows;
  return (
    <FeedView
      {...community.home}
      above={
        <ScreenTop title="Home">
          <Hero kicker="Next" title="Reformer" line="Today 5:30 pm · Tess Walker" onPress={none} />
        </ScreenTop>
      }
      rows={[...(first ? [first] : []), card, ...rest]}
    />
  );
}

export function PageFrame({
  page,
  join = false,
}: Pick<ComponentProps<typeof ChallengeView>, "page"> & { join?: boolean }) {
  return (
    <ChallengeView
      back="Home"
      onBack={none}
      page={page}
      busy={false}
      join={join ? <Button size="large" label="Join" onPress={none} /> : null}
      atDesk={false}
      onShowMe={none}
      onLog={async () => true}
      onDelete={none}
      onChat={none}
      onLeave={none}
    />
  );
}

export const ListFrame = () => <ChallengesScreen community={hooks} />;

export const EditorFrame = () => (
  <ChallengeEditor
    community={hooks}
    start={{
      ...blankChallenge(challengeList.ways, "2026-01-18"),
      name: "20 classes in 8 weeks",
      prize: "credit",
      prizeCredit: "20",
      shoutOut: true,
      group: true,
    }}
    fixed={false}
    ways={challengeList.ways}
    choices={{
      classTypes: [
        { value: "ct_1", label: "Reformer" },
        { value: "ct_2", label: "Mat" },
      ],
      tests: [{ value: "tst_1", label: "1 km row" }],
      programs: [{ value: "prg_1", label: "Start here" }],
      plans: [{ value: "pln_1", label: "Unlimited" }],
      proofs: [],
      pictures: [{ value: "med_hours", label: "The studio" }],
    }}
    currency="GBP"
    back={{ href: undefined, onBack: none }}
    onSaved={none}
  />
);

export const PeopleFrame = () => (
  <ChallengePeoplePage
    community={hooks}
    open={challengePeople}
    today={challengeList.today}
    currency="GBP"
    said={null}
    back={{ href: undefined, onBack: none }}
    links={undefined}
    onEdit={none}
    onChanged={async () => {}}
    onGone={none}
  />
);

export const fixture = {
  nothing: {},
  joined: { page: joined },
  deciding: { page: deciding, join: true },
  logging: { page: logging },
  made: { page: made },
  loading: { page: null },
};
