// Challenges, for staff (stage 184): what is on, what is a draft and what is over, each with how
// many people are in it. One opens at the screen's own address (`?record=`, `new` for a new one):
// a draft in its editor, any other with the people in it. What counts and who may join is the
// host's.
import type { ScreenLinks } from "@composable-os/client";
import {
  blankChallenge,
  type ChallengeList,
  type CommunityHooks,
  challengeFormOf,
  challengeLine,
  peopleWords,
  refusalOf,
  type StaffChallenge,
} from "@composable-os/pack-community/client";
import { t } from "@composable-os/pack-community/messages";
import { PlusIcon } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { Pressable } from "../ui-pressable/pressable.tsx";
import { QueueGroup, WorkRow } from "../ui-queue/queue.tsx";
import { ChallengeEditor, type Choices } from "./challenge-editor.tsx";
import { ChallengePeoplePage } from "./challenge-people.tsx";

export type ChallengesHooks = Pick<
  CommunityHooks,
  | "useChallengeList"
  | "useChallengePeople"
  | "useSaveChallenge"
  | "useCallOffChallenge"
  | "useAddToChallenge"
  | "useTakeOutOfChallenge"
  | "usePutCountRight"
  | "useMessageChallenge"
  | "useGivePrizes"
  | "useUndoPrize"
  | "useShoutOutChallenge"
  | "useChoices"
  | "useLibraryPictures"
  | "usePeople"
  | "useProofKinds"
>;

const NEW = "new";
const GROUPS: { label: string; phases: StaffChallenge["phase"][] }[] = [
  { label: "community.staffChallenges.on", phases: ["on"] },
  { label: "community.staffChallenges.coming", phases: ["coming"] },
  { label: "community.staffChallenges.drafts", phases: ["draft"] },
  { label: "community.staffChallenges.over", phases: ["over", "off"] },
];

/** What was just done, said on the list: the admin closes this screen and opens the list's. */
const justDone: { words: string | null } = { words: null };

export function ChallengesScreen({
  community,
  recordId,
  links,
}: {
  community: ChallengesHooks;
  /** The challenge open (`?record=` on the screen's address); `new` for a new one. */
  recordId?: string;
  links?: ScreenLinks;
}) {
  // Without the admin's links (the blocks page), the open one is held here.
  const [heldOpen, setHeldOpen] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(() => justDone.words);
  useEffect(() => {
    justDone.words = null;
  }, []);
  const read = community.useChallengeList();
  const open = recordId ?? heldOpen;
  const go = (id: string | null, words: string | null = null) => {
    if (links) {
      justDone.words = words;
      links.go(links.screen("challenges", id ?? undefined));
    } else {
      setSaid(words);
      setHeldOpen(id);
    }
  };
  const back = { href: links?.screen("challenges"), onBack: () => go(null) };

  if (!read.data) {
    return read.error ? (
      <Unread onAgain={() => void read.refetch?.()}>{refusalOf(read.error).message}</Unread>
    ) : (
      <PageSkeleton shape="list" label={t("community.staffChallenges.title")} />
    );
  }
  const list = read.data;
  if (open === NEW) {
    return (
      <Editing
        community={community}
        list={list}
        id={null}
        back={back}
        onSaved={(id, words) => {
          void read.refetch?.();
          go(id, words);
        }}
      />
    );
  }
  if (open) {
    return (
      <OpenChallenge
        key={open}
        community={community}
        list={list}
        id={open}
        said={said}
        back={back}
        links={links}
        onChanged={() => void read.refetch?.()}
        onGone={(words) => {
          void read.refetch?.();
          go(null, words);
        }}
      />
    );
  }
  const groups = GROUPS.map((group) => ({
    label: t(group.label),
    rows: list.challenges.filter((one) => group.phases.includes(one.phase)),
  })).filter((group) => group.rows.length);
  return (
    <div className="flex flex-col">
      <PageHeader
        title={t("community.staffChallenges.title")}
        actions={
          <Button className="phone:h-11" onClick={() => go(NEW)}>
            <PlusIcon />
            {t("community.staffChallenges.new")}
          </Button>
        }
      />
      <div className="flex flex-col gap-6 px-4 pt-4 pb-8 sm:px-6">
        {said ? (
          <p role="status" className="text-sm font-medium">
            {said}
          </p>
        ) : null}
        {groups.length ? (
          groups.map((group) => (
            <QueueGroup
              key={group.label}
              className="self-stretch"
              label={group.label}
              count={group.rows.length}
              rows={group.rows.map((one, at) => (
                <Pressable
                  key={one.id}
                  className="self-stretch text-left"
                  press={{ onClick: () => go(one.id) }}
                >
                  <WorkRow
                    className="self-stretch"
                    divider={at > 0}
                    title={one.name}
                    line={challengeLine(one)}
                    fact1={
                      one.phase === "off"
                        ? t("community.staffChallenges.calledOff")
                        : one.phase === "draft"
                          ? t("community.staffChallenges.draft")
                          : one.people
                            ? peopleWords(one.people)
                            : t("community.staffChallenges.nobody")
                    }
                    hasFact2={false}
                    hasFact3={false}
                  />
                </Pressable>
              ))}
            />
          ))
        ) : (
          <EmptyState
            title={t("community.staffChallenges.none")}
            description={t("community.staffChallenges.noneLine")}
          />
        )}
      </div>
    </div>
  );
}

function Unread({ children, onAgain }: { children: ReactNode; onAgain: () => void }) {
  return (
    <div className="grid justify-items-start gap-3 p-6">
      <FieldError>{children}</FieldError>
      <Button variant="outline" className="phone:h-11" onClick={onAgain}>
        {t("community.app.tryAgain")}
      </Button>
    </div>
  );
}

interface Back {
  href: string | undefined;
  onBack: () => void;
}

/** One that is there already: its people, or its editor while it is a draft or being changed. */
function OpenChallenge({
  community,
  list,
  id,
  said,
  back,
  links,
  onChanged,
  onGone,
}: {
  community: ChallengesHooks;
  list: ChallengeList;
  id: string;
  said: string | null;
  back: Back;
  links: ScreenLinks | undefined;
  onChanged: () => void;
  onGone: (words: string) => void;
}) {
  const read = community.useChallengePeople(id);
  const [changing, setChanging] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  if (!read.data) {
    return read.error ? (
      <Unread onAgain={() => void read.refetch?.()}>{refusalOf(read.error).message}</Unread>
    ) : (
      <PageSkeleton shape="record" label={t("community.challenges.one")} />
    );
  }
  if (changing || read.data.challenge.phase === "draft") {
    return (
      <Editing
        community={community}
        list={list}
        id={id}
        open={read.data}
        back={changing ? { href: back.href, onBack: () => setChanging(false) } : back}
        onSaved={(_id, words) => {
          onChanged();
          void read.refetch?.();
          if (changing) {
            setSaved(words);
            setChanging(false);
          } else onGone(words);
        }}
      />
    );
  }
  return (
    <ChallengePeoplePage
      community={community}
      open={read.data}
      today={list.today}
      currency={list.currency}
      said={saved ?? said}
      back={back}
      links={links}
      onEdit={() => setChanging(true)}
      onChanged={async () => {
        onChanged();
        await read.refetch?.();
      }}
      onGone={onGone}
    />
  );
}

/** The editor with what there is to choose from: each list only where its pack is on. */
function Editing({
  community,
  list,
  id,
  open,
  back,
  onSaved,
}: {
  community: ChallengesHooks;
  list: ChallengeList;
  id: string | null;
  open?: Parameters<typeof challengeFormOf>[0];
  back: Back;
  onSaved: (id: string, words: string) => void;
}) {
  const classTypes = community.useChoices("bookings.classtype", "name");
  const tests = community.useChoices("programs.test", "name");
  const programs = community.useChoices("programs.program", "title");
  const plans = community.useChoices("memberships.plan", "title");
  const proofs = community.useProofKinds();
  const pictures = community.useLibraryPictures();
  const choicesOf = (
    read: { data?: { items: { id: string; values: Record<string, unknown> }[] } | undefined },
    field: string,
  ) =>
    (read.data?.items ?? []).map((one) => ({
      value: one.id,
      label: String(one.values[field] ?? one.values.name ?? one.values.alt ?? ""),
    }));
  const choices: Choices = {
    classTypes: choicesOf(classTypes, "name"),
    tests: choicesOf(tests, "name"),
    programs: choicesOf(programs, "title"),
    plans: choicesOf(plans, "title"),
    proofs: (proofs.data?.items ?? []).map((one) => ({ value: one.id, label: one.name })),
    pictures: choicesOf(pictures, "name"),
  };
  return (
    <ChallengeEditor
      key={id ?? NEW}
      community={community}
      start={open ? challengeFormOf(open) : blankChallenge(list.ways, list.today)}
      fixed={open?.fixed ?? false}
      ways={list.ways}
      choices={choices}
      currency={list.currency}
      back={back}
      onSaved={onSaved}
    />
  );
}
