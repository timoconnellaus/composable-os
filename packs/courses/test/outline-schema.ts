// The outline's schema as a host with Programs has it: the `sessionLesson` part's lesson merged in,
// as the install stores it (ADR 1130).
import { type DocumentSchema, mergeParts, toManifest } from "@composable-os/sdk";
import courses from "../index.ts";

const merged = mergeParts(toManifest(courses), ["sessionLesson"]).manifest;

export const OUTLINE_BESIDE_PROGRAMS = merged.objects.course?.fields.outline
  ?.schema as unknown as DocumentSchema;
