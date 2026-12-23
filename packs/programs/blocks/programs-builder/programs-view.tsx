import { t } from "@composable-os/pack-programs/messages";
import { PlusIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { BodyDesktopGap16 } from "../programs-parts/body-desktop-gap-16.tsx";
import { BodyPhoneGap16 } from "../programs-parts/body-phone-gap-16.tsx";
import { ProgramLine } from "../programs-parts/program-line.tsx";
import { ProgramLinePhone } from "../programs-parts/program-line-phone.tsx";
import { AssistantMessage } from "../ui-assistant-message/assistant-message.tsx";
import { Button } from "../ui-button/button.tsx";
import { Input } from "../ui-input/input.tsx";
import { OutlineGroup } from "../ui-outline/outline.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { PanelNote, SidePanel } from "../ui-side-panel/side-panel.tsx";

export interface ProgramsViewProgramLine {
  id: string;
  summary: string;
  state: string;
  title: string;
  types: string;
  who: string;
  programLinePress?: Partial<ComponentProps<typeof ProgramLine>>;
  tone: NonNullable<ComponentProps<typeof ProgramLine>["tone"]>;
}

export interface ProgramsViewPhone {
  id: string;
  state: string;
  title: string;
  who: string;
  programLinePhonePress?: Partial<ComponentProps<typeof ProgramLinePhone>>;
  tone: NonNullable<ComponentProps<typeof ProgramLinePhone>["tone"]>;
}

export interface ProgramsViewButton {
  id: string;
  program: string;
  openProgramPress?: Partial<ComponentProps<typeof Button>>;
}

export interface ProgramsViewAssistantMessage {
  id: string;
  message: string;
  from: NonNullable<ComponentProps<typeof AssistantMessage>["from"]>;
  buttons: ProgramsViewButton[];
}

export interface ProgramsViewProps {
  empty?: boolean;
  longName?: boolean;
  assistant?: boolean;
  newProgramPress?: Partial<ComponentProps<typeof Button>>;
  programLines: ProgramsViewProgramLine[];
  programLines2: ProgramsViewProgramLine[];
  phones: ProgramsViewPhone[];
  phones2: ProgramsViewPhone[];
  inputInput?: Partial<ComponentProps<typeof Input>>;
  assistantMessages: ProgramsViewAssistantMessage[];
}

export function ProgramsView({
  empty = false,
  longName = false,
  assistant = false,
  newProgramPress,
  programLines,
  programLines2,
  phones,
  phones2,
  inputInput,
  assistantMessages,
}: ProgramsViewProps) {
  return (
    <div data-long-name={longName} className="flex flex-col items-start">
      <>
        <PageHeader
          className="self-stretch max-md:hidden"
          title={t("gym.programs.programs")}
          count={false}
          actions={
            <Button className="h-9" variant="default" size="default" {...newProgramPress}>
              <PlusIcon />
              {t("gym.programs.newProgram")}
            </Button>
          }
        />
        <PageHeader
          className="self-stretch md:hidden"
          title={t("gym.programs.programs")}
          count={false}
          actions={
            <Button className="h-11 min-w-11" variant="default" size="touch" {...newProgramPress}>
              <PlusIcon />
              {t("gym.programs.newProgram")}
            </Button>
          }
        />
      </>
      <BodyPhoneGap16
        className="self-stretch md:hidden"
        content={
          <>
            <OutlineGroup
              className="self-stretch"
              hasNote={false}
              label={t("gym.programs.toFinish")}
              rows={phones.map((phone) => (
                <ProgramLinePhone
                  key={phone.id}
                  className="self-stretch"
                  tone={phone.tone}
                  state={phone.state}
                  title={phone.title}
                  who={phone.who}
                  {...phone.programLinePhonePress}
                />
              ))}
            />
            <OutlineGroup
              className="self-stretch"
              hasNote={false}
              label={t("gym.programs.running")}
              rows={phones2.map((phone) => (
                <ProgramLinePhone
                  key={phone.id}
                  className="self-stretch"
                  tone={phone.tone}
                  state={phone.state}
                  title={phone.title}
                  who={phone.who}
                  {...phone.programLinePhonePress}
                />
              ))}
            />
          </>
        }
      />
      <>
        {!empty && (
          <BodyDesktopGap16
            className="self-stretch max-md:hidden max-md:hidden"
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
                      {...programLine.programLinePress}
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
                      {...programLine.programLinePress}
                    />
                  ))}
                />
              </>
            }
          />
        )}
        {empty && (
          <BodyDesktopGap16
            className="self-stretch max-md:hidden max-md:hidden"
            content={<PanelNote className="self-stretch" text={t("gym.programs.noProgramsYet")} />}
          />
        )}
      </>
      {assistant && (
        <SidePanel
          className="max-md:hidden"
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
                      {...button.openProgramPress}
                    >
                      {t("gym.programs.openProgram", { program: button.program })}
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
      )}
    </div>
  );
}
