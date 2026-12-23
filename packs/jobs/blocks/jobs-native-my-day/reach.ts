import { Alert, Linking, Platform } from "react-native";

/**
 * Calls or texts the client: the phone asks which (a browser has no such choice: it calls).
 * The number is dialled as written, its spaces left out.
 */
export function reach(phone: string) {
  const number = phone.replace(/[^\d+]/g, "");
  const open = (scheme: "tel" | "sms") => void Linking.openURL(`${scheme}:${number}`);
  if (Platform.OS === "web") return open("tel");
  Alert.alert(phone, undefined, [
    { text: "Call", onPress: () => open("tel") },
    { text: "Text", onPress: () => open("sms") },
    { text: "Cancel", style: "cancel" },
  ]);
}
