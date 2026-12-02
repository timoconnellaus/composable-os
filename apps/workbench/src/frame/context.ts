// What the app's `/_app` route gives every page (apps/app/src/routes/_app.tsx), as a signed-in
// admin of a set-up host: app parts that read it (`useRouteContext({ from: "/_app" })`) get this,
// or what their scenario gives in its place.
export const APP_CONTEXT = {
  principal: { kind: "user", userId: "user-ada", role: "admin" },
  user: {
    id: "user-ada",
    name: "Ada Lovelace",
    email: "ada@example.com",
    role: "admin",
    image: null,
  },
  packRole: null,
  navPermissions: {},
  signOutUrl: "/sign-out",
  identityProvider: null,
  support: null,
  isAdmin: true,
};
