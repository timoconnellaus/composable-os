import { createTextsHooks, TEXTS_HOOKS_CALL, type TextsOperations } from "@composable-os/client";
import {
  type CampaignDetail,
  createPipelinesHooks,
  PIPELINES_HOOKS_CALL,
  type PipelinesOperations,
} from "@composable-os/pack-pipelines/client";
import { PipelinesCampaigns } from "../../../packs/pipelines/blocks/pipelines-campaigns/campaigns.tsx";
import { at, dayAfter, fakeClient, react } from "../src/fake.ts";
import { pipelinesList } from "./data/pipelines.ts";

const sent = (
  name: string,
  more: Partial<CampaignDetail["people"][number]> = {},
): CampaignDetail["people"][number] => ({
  personId: `per_${name.replace(/\W/g, "").toLowerCase()}`,
  name,
  outcome: "sent",
  reason: null,
  why: null,
  replied: false,
  ...more,
});
const out = (name: string, reason: string, why: string) =>
  sent(name, { outcome: "left_out", reason, why });

const campaign: CampaignDetail = {
  id: "cmp_intro",
  name: "Free intro class",
  words:
    "Hi {first name}, free intro class this Saturday at 9 am. Reply YES and I'll save you a place.",
  sentAt: at("09:02", dayAfter(-1)),
  sentBy: "Sam Okoro",
  sent: 6,
  pending: 0,
  leftOut: 4,
  failed: 0,
  replied: 2,
  stopped: 0,
  people: [
    sent("Aroha Ngata", { replied: true }),
    sent("Ben Ashworth"),
    sent("Hannah Weiss", { replied: true }),
    sent("Jessica Nguyen"),
    sent("Kirra Thompson"),
    sent("Noah Petrovic"),
    out("Dani Ortiz", "no_number", "No mobile number"),
    out("Grace O'Neill", "stopped_texts", "Asked for no texts"),
    out("Marcus Bell", "no_consent", "Not asked about offers by text"),
    out("Leila Haddad", "over_limit", "Had this week's texts already"),
  ],
};

const pipelines = createPipelinesHooks(
  react,
  fakeClient<PipelinesOperations>(PIPELINES_HOOKS_CALL, {
    "x.pipelines.pipelines": { items: pipelinesList },
    "campaign.list": { items: [campaign] },
    "campaign.get": campaign,
  }),
);
const texts = createTextsHooks(react as never, fakeClient<TextsOperations>(TEXTS_HOOKS_CALL, {}));

export const width = 1024;

export default function Preview() {
  return <PipelinesCampaigns pipelines={pipelines} texts={texts} recordId="cmp_intro" />;
}
