/** Which of a brand's two looks an app wears. */
export type AppMode = "light" | "dark";

let chosen: AppMode | null = null;

/**
 * Wears the look the business chose (Settings, General: "The member app is dark") in place of the
 * one brand.ts was built with. theme.ts reads it once, as it loads, so an app calls this before it
 * loads any screen (the template's index.ts does, with the choice the phone kept). Null: brand.ts's.
 * It is read only for a brand.ts that names a theme: a company's own four colours have one look.
 */
export function wearMode(mode: AppMode | null): void {
  chosen = mode;
}

/** The look chosen for the app, when one was before the theme loaded. */
export function chosenMode(): AppMode | null {
  return chosen;
}
