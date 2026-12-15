// The sample data of CoachPhotoView's frames (design/apps/gym.figcraft#193525), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import picture from "./assets/3925389d7a4e3c4b.png";
import type { CoachPhotoViewProps } from "./coach-photo.tsx";

export const fixture = {
  /** Frames 193525 (phone) and 237060 (desk). */
  main: {
    sessionName: "Push and planche",
    clientName: "Nina Kowalski",
    title: "Front split, photo",
    name: "Nina",
    firstName: "Nina",
  },
  /** Frames 193840 (phone) and 237543 (desk). */
  sending: {
    sessionName: "Push and planche",
    clientName: "Nina Kowalski",
    title: "Front split, photo",
    name: "Nina",
    firstName: "Nina",
    sending: true,
    picture,
  },
  /** Frames 193673 (phone) and 238026 (desk). */
  sent: {
    sessionName: "Push and planche",
    clientName: "Nina Kowalski",
    title: "Front split, photo",
    name: "Nina",
    firstName: "Nina",
    sent: true,
    picture,
  },
  /** Frames 193992 (phone) and 238992 (desk). */
  noConnection: {
    sessionName: "Push and planche",
    clientName: "Nina Kowalski",
    title: "Front split, photo",
    name: "Nina",
    firstName: "Nina",
    noConnection: true,
  },
  /** Frames 208792 (phone) and 239475 (desk). */
  storageFull: {
    sessionName: "Push and planche",
    clientName: "Nina Kowalski",
    title: "Front split, photo",
    name: "Nina",
    firstName: "Nina",
    storageFull: true,
  },
  /** Frames 208430 (phone) and 238509 (desk). */
  deleting: {
    sessionName: "Push and planche",
    clientName: "Nina Kowalski",
    title: "Front split, photo",
    name: "Nina",
    firstName: "Nina",
    deleting: true,
    picture,
  },
} satisfies Record<string, Partial<CoachPhotoViewProps>>;
