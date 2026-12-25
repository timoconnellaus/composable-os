// Every general pack's journey (stage 78), by pack id. A new general pack adds its own here:
// products/test/modules.test.ts fails until it does.
import { bookings } from "./bookings.ts";
import { community } from "./community.ts";
import { content } from "./content.ts";
import { courses } from "./courses.ts";
import { dailychecks } from "./dailychecks.ts";
import { deals } from "./deals.ts";
import { equipment } from "./equipment.ts";
import { feedback } from "./feedback.ts";
import { forms } from "./forms.ts";
import { invoicing } from "./invoicing.ts";
import { jobs } from "./jobs.ts";
import type { Journey } from "./journey.ts";
import { knowledge } from "./knowledge.ts";
import { leads } from "./leads.ts";
import { levels } from "./levels.ts";
import { lifecycle } from "./lifecycle.ts";
import { memberships } from "./memberships.ts";
import { offers } from "./offers.ts";
import { pipelines } from "./pipelines.ts";
import { reviews } from "./reviews.ts";
import { rostering } from "./rostering.ts";
import { shop } from "./shop.ts";
import { signage } from "./signage.ts";
import { stockkeeping } from "./stockkeeping.ts";
import { ticketing } from "./ticketing.ts";

export const JOURNEYS: Readonly<Record<string, Journey>> = Object.freeze({
  bookings,
  community,
  content,
  courses,
  dailychecks,
  deals,
  equipment,
  feedback,
  forms,
  invoicing,
  jobs,
  knowledge,
  leads,
  levels,
  lifecycle,
  memberships,
  offers,
  pipelines,
  reviews,
  rostering,
  shop,
  signage,
  stockkeeping,
  ticketing,
});
