// Community's settings (stage 149), over core's extensionSettings: a switch or a choice is saved
// as it is picked, words in a box with Save. The host checks each and refuses what it will not
// take; the refusal shows here. Switching posts on asks once, with what to have checked first.
import type { ScreenLinks } from "@composable-os/client";
import {
  type CommunityHooks,
  type ExtensionSettings,
  type PhotoSettings,
  refusalOf,
  type SettingValue,
} from "@composable-os/pack-community/client";
import { t } from "@composable-os/pack-community/messages";
import { useState } from "react";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import {
  ChatsBox,
  ClearBox,
  CommunitySettingsView,
  EditBox,
  type EditName,
  type TextName,
  TurnOnBox,
} from "./settings-view.tsx";

const EXTENSION = "community";
const TEXTS: Record<EditName, TextName[]> = {
  words: ["blockedWords", "allowedWords"],
  rules: ["houseRules"],
  contact: ["contact"],
};

const listed = (value: string) => value.split(/[,\n]/).filter((word) => word.trim()).length;

export function CommunitySettings({
  community,
  links,
}: {
  community: Pick<
    CommunityHooks,
    | "useSettings"
    | "useSaveSettings"
    | "useStarterWords"
    | "usePhotoSettings"
    | "useSavePhotoSettings"
  >;
  links?: ScreenLinks;
}) {
  const settings = community.useSettings();
  const save = community.useSaveSettings();
  const photos = community.usePhotoSettings();
  const savePhotos = community.useSavePhotoSettings();
  const [savedPhotos, setSavedPhotos] = useState<PhotoSettings | null>(null);
  const [box, setBox] = useState<"on" | "chatsOn" | "chatsOff" | "clear" | EditName | null>(null);
  const [texts, setTexts] = useState<Partial<Record<TextName, string>>>({});
  const [showStarter, setShowStarter] = useState(false);
  const starter = community.useStarterWords(showStarter);
  const [refused, setRefused] = useState<string | null>(null);
  // What the last save answered, so a switch does not flick back until the next read.
  const [saved, setSaved] = useState<ExtensionSettings | null>(null);

  if (settings.isPending)
    return <PageSkeleton shape="form" label={t("community.settings.title")} />;
  const current = saved ?? settings.data?.items.find((one) => one.extension === EXTENSION);
  if (!current) return <FieldError>{refusalOf(settings.error).message}</FieldError>;

  const v = current.values;
  const text = (name: TextName) => (typeof v[name] === "string" ? (v[name] as string) : "");
  const values: Record<TextName, string> = {
    blockedWords: texts.blockedWords ?? text("blockedWords"),
    allowedWords: texts.allowedWords ?? text("allowedWords"),
    houseRules: texts.houseRules ?? text("houseRules"),
    contact: texts.contact ?? text("contact"),
  };
  const close = () => {
    setBox(null);
    setTexts({});
    setShowStarter(false);
    setRefused(null);
  };
  async function keep(changes: Record<string, SettingValue>): Promise<void> {
    setRefused(null);
    try {
      setSaved(await save.mutateAsync({ extension: EXTENSION, values: changes }));
      close();
    } catch (error) {
      setRefused(refusalOf(error).message);
    }
  }
  const childPhotos = savedPhotos ?? photos.data;
  const months = typeof v.keepChatsMonths === "number" ? v.keepChatsMonths : 24;
  const boxProps = { busy: save.isPending, refused, onClose: close };
  return (
    <CommunitySettingsView
      on={v.on === true}
      switches={{
        likeAndComment: v.likeAndComment !== false,
        postToHome: v.postToHome !== false,
        sharePhotos: v.sharePhotos !== false,
        holders: v.holders !== false,
      }}
      hideAfter={typeof v.hideAfter === "number" ? v.hideAfter : 2}
      added={listed(text("blockedWords"))}
      contact={text("contact")}
      childPhotos={
        childPhotos ? { on: childPhotos.childrenMayShare, warning: childPhotos.warning } : null
      }
      onChildPhotos={(on) => {
        setRefused(null);
        savePhotos.mutateAsync({ childrenMayShare: on }).then(setSavedPhotos, (error: unknown) => {
          setRefused(refusalOf(error).message);
        });
      }}
      chats={{
        on: v.chats === true,
        childrenPhotos: v.childrenPhotos === true,
        clear: v.clearOldChats === true,
        months,
      }}
      onChats={(on) => setBox(on ? "chatsOn" : "chatsOff")}
      onChildrenChatPhotos={(on) => void keep({ childrenPhotos: on })}
      onClear={(on) => (on ? setBox("clear") : void keep({ clearOldChats: false }))}
      onMonths={(count) => void keep({ keepChatsMonths: count })}
      onGroups={links ? () => links.go(links.list("community.group")) : undefined}
      onMessages={links ? () => links.go("/settings/inbox") : undefined}
      refused={box ? null : refused}
      onOn={(on) => (on ? setBox("on") : void keep({ on: false }))}
      onSwitch={(name, on) => void keep({ [name]: on })}
      onHideAfter={(reports) => void keep({ hideAfter: reports })}
      onWho={() => links?.go("/settings/users")}
      onEdit={(what) => {
        setRefused(null);
        setBox(what);
      }}
    >
      {box === "on" ? (
        <TurnOnBox {...boxProps} onSave={() => void keep({ on: true })} />
      ) : box === "chatsOn" || box === "chatsOff" ? (
        <ChatsBox
          {...boxProps}
          on={box === "chatsOn"}
          onSave={() => void keep({ chats: box === "chatsOn" })}
        />
      ) : box === "clear" ? (
        <ClearBox {...boxProps} months={months} onSave={() => void keep({ clearOldChats: true })} />
      ) : box ? (
        <EditBox
          {...boxProps}
          what={box}
          values={values}
          onValue={(name, value) => setTexts((all) => ({ ...all, [name]: value }))}
          starter={showStarter && starter.data ? starter.data.words.join(", ") : null}
          onStarter={() => setShowStarter(true)}
          onSave={() =>
            void keep(Object.fromEntries(TEXTS[box].map((name) => [name, values[name] || null])))
          }
        />
      ) : null}
    </CommunitySettingsView>
  );
}
