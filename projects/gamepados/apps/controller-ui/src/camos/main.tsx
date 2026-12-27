import { createRoot } from "react-dom/client";
import { MotionConfig } from "framer-motion";
import CamOSApp from "./CamOSApp";
import { CrashGuard } from "../app/components/CrashGuard";
import "../styles/index.css";
import "./camos.css";
import { KillLock, setupKit } from "../kit";
import { getSession, onSessionChange } from "../app/store/account";
import { portalLang, t } from "./i18n";
import { startScreenTranslation } from "../kit/i18n/dom";

// The shared app kit (src/kit): what CamOS is, told once. An older phone side has no kitInfo: no version is sent then.
const phone = (window as any).CamOSBridge;
const info = (() => { try { return JSON.parse(phone?.kitInfo?.() || "{}"); } catch { return {}; } })();
setupKit({
  app: "camos", name: "CamOS",
  channel: info.channel || "playstore", versionCode: Number(info.versionCode) || 0, version: String(info.version || ""),
  lang: portalLang, t,
  session: () => { const s = getSession(); return s ? { token: s.token, userId: s.user.id, email: s.user.email } : null; },
  onSession: onSessionChange,
  signIn: () => window.dispatchEvent(new Event("camos:sign-in")),
  openUrl: (url) => { try { phone?.openUrl?.(url); } catch { /* older phone side */ } },
});

// Every screen in the chosen language, started before the first one is drawn (the body: pop-ups are attached to it).
startScreenTranslation(document.body);

// CamOS entry. Built with `npm run build:camos` into dist-camos/camos.html, which is copied to
// projects/camos/apps/android/app/src/main/assets/dist/index.html.
createRoot(document.getElementById("root")!).render(<CrashGuard><MotionConfig reducedMotion="user"><CamOSApp /><KillLock /></MotionConfig></CrashGuard>);
