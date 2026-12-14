// Stage 68 step 1 (the spike): `cloudflare:email`' one export, never constructed on Node.
export class EmailMessage {
  constructor() {
    throw new Error("cloudflare:email is not available on the Node host");
  }
}
