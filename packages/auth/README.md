# @composable-os/auth

Deploy-time identity (ADR 0008).

- `IdentityProvider`: request → `Principal { userId, email, name, roles }`, or null.
- `better-auth` (default): email + password and Google sign-in, stored in `core_user`,
  `core_session`, `core_account` and `core_verification`. Sign-up is closed after the first user
  unless `AUTH_ALLOW_SIGNUP=true`.
- `createIdentityProvider(env)` picks the adapter from `IDENTITY_PROVIDER` (only `better-auth`; the
  Cloudflare Access adapter was deleted in stage 71) and fails closed on any other value.

Identity is never configurable at runtime or by AI. Secrets come only from the environment.
