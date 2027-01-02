// The template's phone app (templates/client/apps/mobile/App.tsx), whole, drawn in a browser by
// react-native-web and talking to a real host: what a member does in the app, without a phone.
import "@fontsource-variable/inter";
import "./native.ts";
import { createRoot } from "react-dom/client";
import App from "../../../templates/client/apps/mobile/App.tsx";

createRoot(document.getElementById("root") as HTMLElement).render(<App />);
