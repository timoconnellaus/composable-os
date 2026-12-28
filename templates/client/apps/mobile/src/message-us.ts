// "Message us", where a screen can't do something itself (more people than an event's page books): a
// text to the business's number, from the page of the member's home location, or of the only one.
// With no number it is the business's website, whose own pages say how to reach it.
import { Linking } from "react-native";
import type { HostSession } from "./host.ts";

export async function messageUs(api: HostSession["api"], websiteUrl: string): Promise<void> {
  let phone: string | null = null;
  try {
    const shown = await api.query("location.shown", {}).queryFn();
    const at = shown.home ?? shown.items[0]?.id;
    if (at) phone = (await api.query("location.page", { id: at }).queryFn()).phone;
  } catch {
    // No signal, or no location shown: the website.
  }
  const number = phone?.replace(/[^\d+]/g, "");
  await Linking.openURL(number ? `sms:${number}` : websiteUrl).catch(() => undefined);
}
