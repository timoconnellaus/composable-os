// A fixture: an app screen marked noPurchase that would sell an online course in the app.
export function PayOnlineScreen({ hooks }: { hooks: { useStartInApp(): unknown } }) {
  return hooks.useStartInApp();
}
