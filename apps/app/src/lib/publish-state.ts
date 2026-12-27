/** What a published record's state is called (`publishState`, ADR 0441). */
export const PUBLISH_STATE_LABEL: Readonly<Record<string, string>> = {
  draft: "Draft",
  scheduled: "Scheduled",
  published: "Published",
  unpublished: "Unpublished",
};
