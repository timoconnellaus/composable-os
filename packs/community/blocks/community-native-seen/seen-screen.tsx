// "What others see", in Account (stage 156): reads what the person chose and saves each switch as it
// is pressed. Off takes them off everywhere at once: the host asks their choice at every read
// (ADR 2160). Someone under 18 has no such page, which is the host's answer too (`offered`).
//
//   const seen = useSeenRow({ community, photos });       memberTabs({ rows: seen ? [seen] : [], … })
import type { PhotosHooks, PhotoUpload } from "@composable-os/client";
import {
  type CommunityHooks,
  refusalOf,
  type ShownWhere,
} from "@composable-os/pack-community/client";
import { t } from "@composable-os/pack-community/messages";
import { type ReactNode, useMemo, useRef, useState } from "react";
import type { PhotoDevice } from "../native-photos/add-photo.tsx";
import { ProfilePhoto } from "../native-photos/profile-photo.tsx";
import { SeenView } from "./seen-view.tsx";

export type SeenHooks = Pick<CommunityHooks, "useWhatOthersSee" | "useShowMe">;

/** What the app gives so the person can add their picture here. */
export interface SeenPhotos {
  hooks: Pick<PhotosHooks, "useProfilePhotos" | "useRemoveProfilePhoto">;
  device: PhotoDevice;
  upload: PhotoUpload;
}

interface SeenProps {
  community: SeenHooks;
  photos?: SeenPhotos | undefined;
}

export function SeenScreen({
  community,
  photos,
  back = "Account",
  onBack,
}: SeenProps & { back?: string; onBack: () => void }) {
  const read = community.useWhatOthersSee();
  const show = community.useShowMe();
  // What was pressed, until the host has been read again after it: from then on the page says what
  // the host says, so nobody is told they are off a list that still shows them.
  const [chosen, setChosen] = useState<Partial<Record<ShownWhere, boolean>>>({});
  const [refused, setRefused] = useState<string | null>(null);
  // One at a time, in the order pressed: the last press of a switch is the one that stays.
  const queue = useRef<Promise<void>>(Promise.resolve());
  const presses = useRef<Partial<Record<ShownWhere, number>>>({});
  const press = (where: ShownWhere, on: boolean) => {
    const nth = (presses.current[where] ?? 0) + 1;
    presses.current[where] = nth;
    setRefused(null);
    setChosen((all) => ({ ...all, [where]: on }));
    const save = async () => {
      let saved = true;
      try {
        await show.mutateAsync({ [where]: on });
      } catch (error) {
        // Not saved, so not shown as if it were: someone turning this off has to know.
        saved = false;
        setRefused(refusalOf(error).message);
      }
      const again = (await read.refetch?.()) as { isError?: boolean } | undefined;
      // Pressed again meanwhile: that one's read decides. Saved but not read: what was saved stands.
      if (presses.current[where] !== nth || (saved && again?.isError)) return;
      setChosen(({ [where]: _, ...rest }) => rest);
    };
    queue.current = queue.current.then(save);
  };
  return (
    <SeenView
      back={back}
      onBack={onBack}
      seen={read.data ? { ...read.data, ...chosen } : null}
      picture={
        photos
          ? (name) => <ProfilePhoto {...photos} beside={name} seenBy={t("community.seen.photo")} />
          : undefined
      }
      onShow={press}
      refused={refused ?? (read.error && !read.data ? refusalOf(read.error).message : null)}
      onTryAgain={read.error ? () => void read.refetch?.() : undefined}
    />
  );
}

/** The page as a row of Account; none for someone who is never shown to others. */
export function useSeenRow({ community, photos }: SeenProps): {
  key: string;
  label: string;
  render: (context: { onBack: () => void }) => ReactNode;
} | null {
  const offered = community.useWhatOthersSee().data?.offered ?? false;
  return useMemo(
    () =>
      offered
        ? {
            key: "community.seen",
            label: t("community.seen.title"),
            render: ({ onBack }) => (
              <SeenScreen community={community} photos={photos} onBack={onBack} />
            ),
          }
        : null,
    [offered, community, photos],
  );
}
