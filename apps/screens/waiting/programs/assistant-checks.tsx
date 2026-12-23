import { t } from "@composable-os/pack-programs/messages";
import { AssistantMessage } from "@composable-os/ui/components/assistant-message";
import { Button } from "@composable-os/ui/components/button";
import { Input } from "@composable-os/ui/components/input";
import { OutlineGroup } from "@composable-os/ui/components/outline";
import { PageHeader } from "@composable-os/ui/components/page-layout";
import { SidePanel } from "@composable-os/ui/components/side-panel";
import { PlusIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { BodyDesktopGap16 } from "../../../../packs/programs/blocks/programs-parts/body-desktop-gap-16";
import { ProgramLine } from "../../../../packs/programs/blocks/programs-parts/program-line";

export interface AssistantChecksViewProgramLine {
  id: string;
  summary: string;
  state: string;
  title: string;
  types: string;
  who: string;
  tone: NonNullable<ComponentProps<typeof ProgramLine>["tone"]>;
}

export interface AssistantChecksViewButton {
  id: string;
  openThePicturePress?: Partial<ComponentProps<typeof Button>>;
}

export interface AssistantChecksViewAssistantMessage {
  id: string;
  message: string;
  from: NonNullable<ComponentProps<typeof AssistantMessage>["from"]>;
  buttons: AssistantChecksViewButton[];
}

export interface AssistantChecksViewProps {
  newProgramPress?: Partial<ComponentProps<typeof Button>>;
  programLines: AssistantChecksViewProgramLine[];
  programLines2: AssistantChecksViewProgramLine[];
  inputInput?: Partial<ComponentProps<typeof Input>>;
  assistantMessages: AssistantChecksViewAssistantMessage[];
}

export function AssistantChecksView({
  newProgramPress,
  programLines,
  programLines2,
  inputInput,
  assistantMessages,
}: AssistantChecksViewProps) {
  return (
    <div className="flex flex-col items-start">
      <PageHeader
        className="self-stretch"
        title={t("gym.programs.programs")}
        count={false}
        actions={
          <Button className="h-9" variant="default" size="default" {...newProgramPress}>
            <PlusIcon />
            {t("gym.programs.newProgram")}
          </Button>
        }
      />
      <BodyDesktopGap16
        className="self-stretch"
        content={
          <>
            <OutlineGroup
              className="self-stretch"
              hasNote={false}
              label={t("gym.programs.toFinish")}
              rows={programLines.map((programLine) => (
                <ProgramLine
                  key={programLine.id}
                  className="self-stretch"
                  tone={programLine.tone}
                  length={programLine.summary}
                  state={programLine.state}
                  title={programLine.title}
                  types={programLine.types}
                  who={programLine.who}
                />
              ))}
            />
            <OutlineGroup
              className="self-stretch"
              hasNote={false}
              label={t("gym.programs.running")}
              rows={programLines2.map((programLine) => (
                <ProgramLine
                  key={programLine.id}
                  className="self-stretch"
                  tone={programLine.tone}
                  length={programLine.summary}
                  state={programLine.state}
                  title={programLine.title}
                  types={programLine.types}
                  who={programLine.who}
                />
              ))}
            />
          </>
        }
      />
      <SidePanel
        content={
          <>
            {assistantMessages.map((assistantMessage) => (
              <AssistantMessage
                key={assistantMessage.id}
                className="self-stretch"
                from={assistantMessage.from}
                text={assistantMessage.message}
                under={assistantMessage.buttons.map((button) => (
                  <Button
                    key={button.id}
                    className="h-8"
                    variant="outline"
                    size="sm"
                    {...button.openThePicturePress}
                  >
                    {t("gym.programs.openThePicture")}
                  </Button>
                ))}
              />
            ))}
            <Input
              className="h-9 self-stretch"
              placeholder={t("gym.programs.askForAChange")}
              {...inputInput}
            />
          </>
        }
        hasClose
        hasMore={false}
        title={t("gym.programs.assistant")}
      />
    </div>
  );
}
