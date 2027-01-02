// What react-native-web leaves out and the app calls: the phone's own look (its keyboard, its date
// picker), which a browser page has none of. Imported before the app.
import { Appearance } from "react-native";

Object.assign(Appearance, { setColorScheme: () => undefined });
