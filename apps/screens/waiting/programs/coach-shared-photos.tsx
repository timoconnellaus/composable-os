import { t } from "@composable-os/pack-programs/messages";
import { PageBack, PageBackMark, PageHeader } from "@composable-os/ui/components/page-layout";
import { Photo } from "@composable-os/ui/components/photo";
import { PanelNote, PanelText } from "@composable-os/ui/components/side-panel";
import type { ComponentProps } from "react";
import { BodyPhoneGap16 } from "../../../../packs/programs/blocks/programs-parts/body-phone-gap-16";
import { PhotoRow } from "../../../../packs/programs/blocks/programs-parts/photo-row";
import { PhotoTile } from "../../../../packs/programs/blocks/programs-parts/photo-tile";

export interface CoachSharedPhotosViewPhotoTile {
  id: string;
  picture?: string;
  name: string;
  week: string;
}

export interface CoachSharedPhotosViewPhotoRow {
  id: string;
  photoTiles: CoachSharedPhotosViewPhotoTile[];
}

export interface CoachSharedPhotosViewProps {
  none?: boolean;
  clientName: string;
  count: number;
  title: string;
  photoRows: CoachSharedPhotosViewPhotoRow[];
  pageHeaderHref?: ComponentProps<typeof PageBack>["href"];
  noneSharedWithYouHref?: ComponentProps<typeof PageBack>["href"];
}

export function CoachSharedPhotosView({
  none = false,
  clientName,
  count,
  title,
  photoRows,
  pageHeaderHref,
  noneSharedWithYouHref,
}: CoachSharedPhotosViewProps) {
  return (
    <div className="flex flex-col items-start">
      <>
        {!none && (
          <PageHeader
            className="self-stretch"
            title={title}
            description={t("gym.photos.sharedCount", { count })}
            count={false}
            back={
              <PageBack href={pageHeaderHref}>
                <PageBackMark />
                {clientName}
              </PageBack>
            }
          />
        )}
        {none && (
          <PageHeader
            className="self-stretch"
            title={title}
            description={t("gym.photos.noneSharedWithYou")}
            count={false}
            back={
              <PageBack href={noneSharedWithYouHref}>
                <PageBackMark />
                {clientName}
              </PageBack>
            }
          />
        )}
      </>
      <>
        {!none && (
          <BodyPhoneGap16
            className="self-stretch"
            content={photoRows.map((photoRow) => (
              <PhotoRow
                key={photoRow.id}
                className="self-stretch"
                content={photoRow.photoTiles.map((photoTile) => (
                  <PhotoTile
                    key={photoTile.id}
                    className="min-w-0 flex-1"
                    content={
                      <>
                        <Photo
                          className="self-stretch"
                          size="lg"
                          pick="none"
                          hasCaption={false}
                          picture={photoTile.picture}
                        />
                        <PanelNote className="self-stretch" text={photoTile.name} />
                        <PanelText className="self-stretch" text={photoTile.week} />
                      </>
                    }
                  />
                ))}
              />
            ))}
          />
        )}
        {none && <BodyPhoneGap16 className="self-stretch" />}
      </>
    </div>
  );
}
