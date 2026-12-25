// The look first: the theme is fixed as the first screen loads (src/look.ts).
import "./src/look.ts";
import { registerRootComponent } from "expo";
import App from "./App.tsx";

registerRootComponent(App);
