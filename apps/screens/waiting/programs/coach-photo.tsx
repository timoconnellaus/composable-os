import { t } from "@composable-os/pack-programs/messages";
import { Alert, AlertDescription, AlertTitle } from "@composable-os/ui/components/alert";
import { Button } from "@composable-os/ui/components/button";
import { PageBack, PageBackMark, PageHeader } from "@composable-os/ui/components/page-layout";
import { Photo } from "@composable-os/ui/components/photo";
import { CircleAlertIcon } from "lucide-react";
import type { ComponentProps } from "react";

export interface CoachPhotoViewProps {
  sending?: boolean;
  sent?: boolean;
  noConnection?: boolean;
  storageFull?: boolean;
  deleting?: boolean;
  sessionName: string;
  clientName: string;
  title: string;
  takePhotoPress?: Partial<ComponentProps<typeof Button>>;
  picture?: string;
  firstName: string;
  sendingToPress?: Partial<ComponentProps<typeof Button>>;
  name: string;
  donePress?: Partial<ComponentProps<typeof Button>>;
  deleteWrongShotPress?: Partial<ComponentProps<typeof Button>>;
  deleteForGoodPress?: Partial<ComponentProps<typeof Button>>;
  keepPress?: Partial<ComponentProps<typeof Button>>;
  pageHeaderHref?: ComponentProps<typeof PageBack>["href"];
}

export function CoachPhotoView({
  sending = false,
  sent = false,
  noConnection = false,
  storageFull = false,
  deleting = false,
  sessionName,
  clientName,
  title,
  takePhotoPress,
  picture,
  firstName,
  sendingToPress,
  name,
  donePress,
  deleteWrongShotPress,
  deleteForGoodPress,
  keepPress,
  pageHeaderHref,
}: CoachPhotoViewProps) {
  return (
    <div className="flex flex-col items-start">
      <PageHeader
        className="self-stretch"
        title={title}
        description={t("gym.photos.forMember", { clientName })}
        count={false}
        back={
          <PageBack href={pageHeaderHref}>
            <PageBackMark />
            {sessionName}
          </PageBack>
        }
      />
      <div className="flex flex-col items-start self-stretch overflow-hidden">
        <div className="flex flex-col gap-4 md:px-6 md:pt-4 md:pb-8 items-start self-stretch max-md:px-4 max-md:pt-3 max-md:pb-6">
          {((!sending && sent && !noConnection && !storageFull && !deleting) ||
            (!sending && !sent && noConnection && !storageFull && !deleting) ||
            (!sending && !sent && !noConnection && storageFull && !deleting) ||
            (!sending && !sent && !noConnection && !storageFull && deleting)) && (
            <>
              {sent && (
                <Alert className="self-stretch md:hidden md:hidden" variant="default">
                  <CircleAlertIcon />
                  <AlertTitle>{t("gym.photos.sentTo", { firstName })}</AlertTitle>
                  <AlertDescription>
                    {t("gym.photos.sharedUntilStopped", { name })}
                  </AlertDescription>
                </Alert>
              )}
              {noConnection && (
                <Alert className="self-stretch md:hidden md:hidden" variant="warning">
                  <CircleAlertIcon />
                  <AlertTitle>{t("gym.photos.noConnection")}</AlertTitle>
                  <AlertDescription>{t("gym.photos.noConnectionDetail")}</AlertDescription>
                </Alert>
              )}
              {storageFull && (
                <Alert className="self-stretch md:hidden md:hidden" variant="warning">
                  <CircleAlertIcon />
                  <AlertTitle>{t("gym.photos.storageFull")}</AlertTitle>
                  <AlertDescription>{t("gym.photos.notKept")}</AlertDescription>
                </Alert>
              )}
              {deleting && (
                <Alert className="self-stretch md:hidden md:hidden" variant="destructive">
                  <CircleAlertIcon />
                  <AlertTitle>{t("gym.photos.deleteThisPhoto")}</AlertTitle>
                  <AlertDescription>{t("gym.photos.deletesForGood", { name })}</AlertDescription>
                </Alert>
              )}
            </>
          )}
          {((sending && !sent && !noConnection && !storageFull && !deleting) ||
            (!sending && sent && !noConnection && !storageFull && !deleting) ||
            (!sending && !sent && !noConnection && !storageFull && deleting)) && (
            <Photo
              className="self-stretch md:hidden"
              size="lg"
              pick="none"
              hasCaption={false}
              picture={picture}
            />
          )}
          {!storageFull && (
            <>
              {!sending && !sent && !noConnection && !storageFull && !deleting && (
                <Button
                  className="h-11 self-stretch min-w-11 w-auto md:hidden md:hidden"
                  variant="default"
                  size="touch"
                  {...takePhotoPress}
                >
                  {t("gym.photos.takePhoto")}
                </Button>
              )}
              {sending && (
                <Button
                  className="h-11 self-stretch min-w-11 w-auto md:hidden md:hidden"
                  variant="default"
                  size="touch"
                  disabled
                  {...sendingToPress}
                >
                  {t("gym.photos.sendingTo", { firstName })}
                </Button>
              )}
              {sent && (
                <Button
                  className="h-11 self-stretch min-w-11 w-auto md:hidden md:hidden"
                  variant="outline"
                  size="touch"
                  {...deleteWrongShotPress}
                >
                  {t("gym.photos.deleteWrongShot")}
                </Button>
              )}
              {noConnection && (
                <Button
                  className="h-11 self-stretch min-w-11 w-auto md:hidden md:hidden"
                  variant="default"
                  size="touch"
                  disabled
                  {...takePhotoPress}
                >
                  {t("gym.photos.takePhoto")}
                </Button>
              )}
              {deleting && (
                <Button
                  className="h-11 self-stretch min-w-11 w-auto md:hidden md:hidden"
                  variant="destructive"
                  size="touch"
                  {...deleteForGoodPress}
                >
                  {t("gym.photos.deleteForGood")}
                </Button>
              )}
            </>
          )}
          {((!sending && sent && !noConnection && !storageFull && !deleting) ||
            (!sending && !sent && !noConnection && !storageFull && deleting)) && (
            <>
              {sent && (
                <Button
                  className="h-11 self-stretch min-w-11 w-auto md:hidden md:hidden"
                  variant="default"
                  size="touch"
                  {...donePress}
                >
                  {t("gym.photos.done")}
                </Button>
              )}
              {!sent && (
                <Button
                  className="h-11 self-stretch min-w-11 w-auto md:hidden md:hidden"
                  variant="outline"
                  size="touch"
                  {...keepPress}
                >
                  {t("gym.photos.keep")}
                </Button>
              )}
            </>
          )}
          <div className="flex flex-col items-start w-140 overflow-hidden max-md:hidden">
            <div className="flex flex-col gap-4 items-start self-stretch overflow-hidden">
              {((!sending && sent && !noConnection && !storageFull && !deleting) ||
                (!sending && !sent && noConnection && !storageFull && !deleting) ||
                (!sending && !sent && !noConnection && storageFull && !deleting) ||
                (!sending && !sent && !noConnection && !storageFull && deleting)) && (
                <>
                  {sent && (
                    <Alert className="self-stretch max-md:hidden max-md:hidden" variant="default">
                      <CircleAlertIcon />
                      <AlertTitle>{t("gym.photos.sentTo", { firstName })}</AlertTitle>
                      <AlertDescription>
                        {t("gym.photos.sharedUntilStopped", { name })}
                      </AlertDescription>
                    </Alert>
                  )}
                  {noConnection && (
                    <Alert className="self-stretch max-md:hidden max-md:hidden" variant="warning">
                      <CircleAlertIcon />
                      <AlertTitle>{t("gym.photos.noConnection")}</AlertTitle>
                      <AlertDescription>{t("gym.photos.noConnectionDetail")}</AlertDescription>
                    </Alert>
                  )}
                  {storageFull && (
                    <Alert className="self-stretch max-md:hidden max-md:hidden" variant="warning">
                      <CircleAlertIcon />
                      <AlertTitle>{t("gym.photos.storageFull")}</AlertTitle>
                      <AlertDescription>{t("gym.photos.notKept")}</AlertDescription>
                    </Alert>
                  )}
                  {deleting && (
                    <Alert
                      className="self-stretch max-md:hidden max-md:hidden"
                      variant="destructive"
                    >
                      <CircleAlertIcon />
                      <AlertTitle>{t("gym.photos.deleteThisPhoto")}</AlertTitle>
                      <AlertDescription>
                        {t("gym.photos.deletesForGood", { name })}
                      </AlertDescription>
                    </Alert>
                  )}
                </>
              )}
              {((sending && !sent && !noConnection && !storageFull && !deleting) ||
                (!sending && sent && !noConnection && !storageFull && !deleting) ||
                (!sending && !sent && !noConnection && !storageFull && deleting)) && (
                <Photo
                  className="self-stretch max-md:hidden"
                  size="lg"
                  pick="none"
                  hasCaption={false}
                  picture={picture}
                />
              )}
              {((!sending && sent && !noConnection && !storageFull && !deleting) ||
                (!sending && !sent && !noConnection && !storageFull && deleting)) && (
                <div className="flex items-start overflow-hidden max-md:hidden">
                  <div className="flex gap-2 items-start shrink-0 overflow-hidden">
                    <>
                      {sent && (
                        <Button
                          className="h-9 max-md:hidden"
                          variant="default"
                          size="default"
                          {...donePress}
                        >
                          {t("gym.photos.done")}
                        </Button>
                      )}
                      {!sent && (
                        <Button
                          className="h-9 max-md:hidden"
                          variant="destructive"
                          size="default"
                          {...deleteForGoodPress}
                        >
                          {t("gym.photos.deleteForGood")}
                        </Button>
                      )}
                    </>
                    <>
                      {sent && (
                        <Button
                          className="h-9 max-md:hidden"
                          variant="outline"
                          size="default"
                          {...deleteWrongShotPress}
                        >
                          {t("gym.photos.deleteWrongShot")}
                        </Button>
                      )}
                      {!sent && (
                        <Button
                          className="h-9 max-md:hidden"
                          variant="outline"
                          size="default"
                          {...keepPress}
                        >
                          {t("gym.photos.keep")}
                        </Button>
                      )}
                    </>
                  </div>
                </div>
              )}
              {((!sending && !sent && !noConnection && !storageFull && !deleting) ||
                (sending && !sent && !noConnection && !storageFull && !deleting) ||
                (!sending && !sent && noConnection && !storageFull && !deleting)) && (
                <>
                  {!sending && !sent && !noConnection && !storageFull && !deleting && (
                    <Button
                      className="h-9 max-md:hidden max-md:hidden"
                      variant="default"
                      size="default"
                      {...takePhotoPress}
                    >
                      {t("gym.photos.takePhoto")}
                    </Button>
                  )}
                  {sending && (
                    <Button
                      className="h-9 max-md:hidden max-md:hidden"
                      variant="default"
                      size="default"
                      disabled
                      {...sendingToPress}
                    >
                      {t("gym.photos.sendingTo", { firstName })}
                    </Button>
                  )}
                  {noConnection && (
                    <Button
                      className="h-9 max-md:hidden max-md:hidden"
                      variant="default"
                      size="default"
                      disabled
                      {...takePhotoPress}
                    >
                      {t("gym.photos.takePhoto")}
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
