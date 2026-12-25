import {
  CONTENT_HOOKS_CALL,
  type ContentOperations,
  createContentHooks,
} from "@composable-os/pack-content/client";
import { Screen } from "../../../blocks/native-base/screen.tsx";
import { TabParts, TabPartsContext } from "../../../blocks/native-base/tab-parts.tsx";
import { newsPart } from "../../../packs/content/blocks/content-native-news/news-part.tsx";
import { fakeClient, react, TIME_ZONE } from "../src/fake.ts";
import { pictureUrl } from "./data/content.ts";
import { newsAnswers } from "./data/news.ts";

const content = createContentHooks(
  react,
  fakeClient<ContentOperations>(CONTENT_HOOKS_CALL, newsAnswers),
);

// The section where a tab puts it, as the phone shell gives a tab its parts.
const tab = {
  parts: [newsPart({ content, openUrl: () => undefined, mediaUrl: pictureUrl, zone: TIME_ZONE })],
  context: { from: "Home", show: () => undefined, open: () => undefined },
};

export default function Preview() {
  return (
    <TabPartsContext value={tab}>
      <Screen title="Home">
        <TabParts />
      </Screen>
    </TabPartsContext>
  );
}
