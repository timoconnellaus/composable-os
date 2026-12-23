// Consent to be contacted (stage 30 step 5, ADR 0675): the seam Journeys, the shared inbox and
// Reviews use. One register (register.ts), one suppression list (suppression.ts), one question
// every sender asks at the moment of sending (decide.ts: `contactDecision`), and the host's stop
// links (stop.ts: `stopLink`, taken by the public `contact.stop`). Nobody writes the register or
// reads it except through these.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { ValidationError } from "../errors.ts";
import { hasLiveGuardian } from "../visibility/guardians.ts";
import { appendChoice, type ContactChannel } from "./register.ts";

export {
  addressSuppressed,
  CONTACT_REFUSALS,
  type ContactDecision,
  type ContactOptions,
  type ContactQuestion,
  type ContactRefusal,
  contactDecision,
  registerRefusal,
} from "./decide.ts";
export {
  allows,
  appendChoice,
  CHOICE_HOWS,
  type ChoiceHow,
  type ChoicesInForce,
  type ChoiceValue,
  CONTACT_CHANNELS,
  CONTACT_PURPOSES,
  type ContactChannel,
  type ContactChoice,
  type ContactPurpose,
  choiceHistory,
  choiceKey,
  choicesInForce,
  isKindScope,
  isPurposeScope,
  later,
  mergeChoiceStatements,
  PURPOSE_SCOPES,
  STOP_HOWS,
  valueProblem,
} from "./register.ts";
export {
  checkSend,
  checkSends,
  isSendPurpose,
  mintStopLinks,
  PURPOSE_REQUIRED,
  PURPOSE_REQUIRED_MESSAGE,
  RECIPIENT_STOPPED,
  RECIPIENT_STOPPED_MESSAGE,
  recipientKey,
  SEND_PURPOSES,
  type SendAnswer,
  type SenderStanding,
  type SendPurpose,
  type SendQuestion,
  type SendRecipient,
  STOP_LINK_NEEDS_SITE_MESSAGE,
  type Stoppable,
  stopLinksPossible,
} from "./senders.ts";
export {
  dropStopTokens,
  readStopToken,
  STOP_PARAM,
  STOP_PATH,
  type StopScope,
  stopLink,
  stopToken,
  stopTokens,
  stopUrl,
  tokenOfLink,
} from "./stop.ts";
export {
  addressHash,
  saltedHash,
  suppress,
  suppressed,
  suppressedAmong,
  unsuppress,
} from "./suppression.ts";

/**
 * A form's or a checkout's consent question (stage 29, orders), for host code only: the answer to
 * "news and offers by email?", with the words the person was shown. The question is never ticked
 * in advance; a yes without its words is refused, and so is a yes for a child (news and offers
 * never go to one). The statement, for the caller's batch.
 */
export async function recordFromForm(
  db: Kysely<CoreDatabase>,
  answer: {
    personId: string;
    channel: ContactChannel;
    yes: boolean;
    wording: string;
    /** `staff_on_request`: a staff member filled the form in with the person's answer. */
    how: "form" | "checkout" | "staff_on_request";
    at: string;
    byId?: string | null;
    /** Which form, in words (`formReason`). */
    reason?: string | null;
  },
) {
  const wording = answer.wording.trim();
  if (!wording || wording.length > 1000) {
    throw new ValidationError("A consent answer keeps the words the person was shown");
  }
  if (answer.yes && (await hasLiveGuardian(db, answer.personId))) {
    throw new ValidationError("News and offers never go to a child");
  }
  return appendChoice(db, {
    personId: answer.personId,
    channel: answer.channel,
    scope: "news_and_offers",
    value: answer.yes ? "yes" : "no",
    how: answer.how,
    at: answer.at,
    byId: answer.byId ?? null,
    reason: answer.reason ?? null,
    wording,
  });
}

export {
  formReason,
  OFFERS_HOW_WORDS,
  type OffersAnswer,
  offersAnswers,
  offersChoice,
  offersFrom,
  offersYesCounts,
  recordFromTerms,
} from "./offers.ts";
