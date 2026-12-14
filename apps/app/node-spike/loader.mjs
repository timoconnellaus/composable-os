// Stage 68 step 1 (the spike): a Node resolve hook for `cloudflare:*` imports left in
// dependencies the server bundle keeps external (the `agents` package, the OAuth provider).
const STUBS = {
  "cloudflare:workers": new URL("./cloudflare-workers.ts", import.meta.url).href,
  "cloudflare:workflows": new URL("./cloudflare-workflows.ts", import.meta.url).href,
  "cloudflare:email": new URL("./cloudflare-email.ts", import.meta.url).href,
};
export async function resolve(specifier, context, next) {
  if (specifier in STUBS) return { url: STUBS[specifier], shortCircuit: true };
  return next(specifier, context);
}
