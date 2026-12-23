// The sample data of CoachPhotoView's mock-ups: each one's rows and data, in the operation's output
// shape.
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
