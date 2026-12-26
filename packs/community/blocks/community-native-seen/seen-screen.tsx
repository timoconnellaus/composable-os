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
import { type ReactNode, useMemo, useState } from "react";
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
  // What was pressed, until the next read says the same.
  const [chosen, setChosen] = useState<Partial<Record<ShownWhere, boolean>>>({});
  const [refused, setRefused] = useState<string | null>(null);
  const press = (where: ShownWhere, on: boolean) => {
    setRefused(null);
    setChosen((all) => ({ ...all, [where]: on }));
    show.mutateAsync({ [where]: on }).then(
      () => void read.refetch?.(),
      (error: unknown) => {
        // Not saved, so not shown as if it were: someone turning this off has to know.
        setChosen((all) => ({ ...all, [where]: !on }));
        setRefused(refusalOf(error).message);
      },
    );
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
