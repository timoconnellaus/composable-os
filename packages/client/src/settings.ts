// An extension's settings as core's extensionSettings.list and update answer them: what a pack's own
// settings page (`onSettings`, ADR 2132) reads and saves.

/** A setting's value. */
export type SettingValue = string | number | boolean | null;

/** An extension's settings: what each is, and its value now (its default where unset). */
export interface ExtensionSettings {
  extension: string;
  label: string;
  settings: Record<
    string,
    {
      type: "text" | "number" | "boolean" | "select";
      label: string;
      description: string | null;
      required: boolean;
      default: SettingValue;
      min: number | null;
      max: number | null;
      options: { value: string; label: string }[] | null;
    }
  >;
  values: Record<string, SettingValue>;
  updatedAt: string | null;
}
