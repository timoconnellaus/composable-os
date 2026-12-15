// `cloudflare:email` on the Node host (stage 68 step 7): the `agents` package (voice's, until stage
// 72 step 6) imports `EmailMessage` at load. Nothing on the Node host sends mail through it; mail
// is a connection until stages 71 and 73.
export class EmailMessage {
  readonly from: string;
  readonly to: string;
  constructor(from: string, to: string, _raw: unknown) {
    this.from = from;
    this.to = to;
    throw new Error("Email through Cloudflare is not on the Node host: mail is stage 71's");
  }
}
