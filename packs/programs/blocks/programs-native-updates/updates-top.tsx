// What Training shows of a client's updates, over the rest (agreed mock-up:
// .kim/mockups/gym/weekly-updates/mock.html#weekly-check-in, its Training screen; ADR 1770): one
// to send with when it is due, one just sent, a reply to read, and what the coach or the business
// wrote after some were missed. Each leaves on its own a week later.
import {
  coachWord,
  dueWords,
  type UpdateSent,
  type UpdatesMine,
  type UpdateToSend,
  updateDay,
  updateInLine,
  updateWord,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import { Banner } from "../native-base/notice.tsx";

export interface UpdatesTopProps {
  mine: UpdatesMine;
  now?: Date;
  onAnswer: (due: UpdateToSend) => void;
  onOpen: (sent: UpdateSent) => void;
}

const WEEK = 7 * 86_400_000;

export function UpdatesTop({ mine, now = new Date(), onAnswer, onOpen }: UpdatesTopProps) {
  const lately = (at: string | null) => at !== null && now.getTime() - Date.parse(at) < WEEK;
  const [latest] = mine.sent;
  const replied = mine.sent.filter((sent) => lately(sent.repliedAt)).slice(0, 1);
  const rows = [
    ...mine.toSend.map((due) => ({
      id: due.id,
      title: updateWord(due.every),
      detail: t("gym.updates.for", {
        coach: coachWord(due.coach),
        due: inLine(dueWords(due, mine.today)),
      }),
      onPress: () => onAnswer(due),
    })),
    ...replied.map((sent) => ({
      id: sent.id,
      title: capital(t("gym.updates.replied", { coach: coachWord(sent.coach) })),
      detail: t("gym.updates.yourUpdate", {
        name: updateInLine(sent.every),
        day: updateDay(sent.day, mine.today),
      }),
      onPress: () => onOpen(sent),
    })),
    ...(latest && !latest.repliedAt && lately(latest.sentAt)
      ? [
          {
            id: latest.id,
            title: t("gym.updates.sentTo", { coach: coachWord(latest.coach) }),
            detail: t("gym.updates.yourUpdate", {
              name: updateInLine(latest.every),
              day: updateDay(latest.day, mine.today),
            }),
            onPress: () => onOpen(latest),
          },
        ]
      : []),
  ];
  const messages = mine.messages.filter((message) => lately(message.at)).slice(0, 2);
  if (!rows.length && !messages.length) return null;
  return (
    <>
      {messages.map((message) => (
        <Banner
          key={message.id}
          message={
            message.coach === null
              ? message.words
              : t("gym.updates.from", {
                  coach: capital(coachWord(message.coach)),
                  words: message.words,
                })
          }
        />
      ))}
      {rows.length ? (
        <List>
          {rows.map((row, i) => (
            <ItemRow
              key={row.id}
              title={row.title}
              hasAttention={false}
              detail={row.detail}
              hasStatus={false}
              divider={i > 0}
              onPress={row.onPress}
            />
          ))}
        </List>
      ) : null}
    </>
  );
}

const inLine = (words: string) => words.slice(0, 1).toLowerCase() + words.slice(1);
const capital = (words: string) => words.slice(0, 1).toUpperCase() + words.slice(1);
