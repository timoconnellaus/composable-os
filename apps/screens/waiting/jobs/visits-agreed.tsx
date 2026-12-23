import { t } from "@composable-os/pack-jobs/messages";
import { Button } from "@composable-os/ui/components/button";
import { PaneActions } from "@composable-os/ui/components/list-and-item";
import { TextMessage } from "@composable-os/ui/components/messages";
import { PageBack, PageBackMark, PageHeader } from "@composable-os/ui/components/page-layout";
import type { ComponentProps } from "react";

export interface VisitsAgreedViewTextMessage {
  id: string;
  meta: string;
  text: string;
  from: NonNullable<ComponentProps<typeof TextMessage>["from"]>;
}

export interface VisitsAgreedViewProps {
  description: string;
  title: string;
  phone: string;
  callNumberPress?: Partial<ComponentProps<typeof Button>>;
  timeZone: string | null;
  when: string;
  bookPress?: Partial<ComponentProps<typeof Button>>;
  offerAnotherPress?: Partial<ComponentProps<typeof Button>>;
  textMessages: VisitsAgreedViewTextMessage[];
  pageHeaderHref?: ComponentProps<typeof PageBack>["href"];
}

export function VisitsAgreedView({
  description,
  title,
  phone,
  callNumberPress,
  timeZone,
  when,
  bookPress,
  offerAnotherPress,
  textMessages,
  pageHeaderHref,
}: VisitsAgreedViewProps) {
  return (
    <div className="flex flex-col items-start">
      <PageHeader
        className="self-stretch"
        title={title}
        description={description}
        count={false}
        back={
          <PageBack href={pageHeaderHref}>
            <PageBackMark />
            {t("trade.arrangeAccess.back")}
          </PageBack>
        }
      />
      <div className="flex flex-col gap-4 px-4 pt-4 pb-6 items-start self-stretch">
        <div className="flex flex-col gap-4 p-4 items-start self-stretch bg-card border border-border rounded-md">
          <Button
            className="h-11 self-stretch min-w-11 w-auto"
            variant="outline"
            size="touch"
            {...callNumberPress}
          >
            {t("trade.arrangeAccess.callNumber", { phone })}
          </Button>
          {textMessages.map((textMessage) => (
            <TextMessage
              key={textMessage.id}
              className="self-stretch"
              from={textMessage.from}
              hasMeta
              meta={textMessage.meta}
              text={textMessage.text}
            />
          ))}
          <PaneActions
            className="self-stretch"
            layout="stacked"
            content={
              <>
                <Button
                  className="h-11 self-stretch min-w-11 w-auto"
                  variant="default"
                  size="touch"
                  {...bookPress}
                >
                  {t("trade.arrangeAccess.reply.book", { when })}
                </Button>
                <Button
                  className="h-11 self-stretch min-w-11 w-auto"
                  variant="outline"
                  size="touch"
                  {...offerAnotherPress}
                >
                  {t("trade.arrangeAccess.reply.offerAnother")}
                </Button>
              </>
            }
          />
        </div>
      </div>
    </div>
  );
}
