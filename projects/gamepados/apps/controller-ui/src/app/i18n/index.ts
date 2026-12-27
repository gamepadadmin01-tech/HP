// GamepadOS's own words, added to the shared languages (src/kit/i18n). Screens that CamOS also uses import the kit
// directly: importing this file there would put all of GamepadOS's words into CamOS.
import { addWords } from "../../kit/i18n";
import { LOCALES } from "./locales";

addWords(LOCALES);
export * from "../../kit/i18n";
