import React from "react";
import { Star, MessageSquare } from "lucide-react";
import { openUrl } from "../platform/native";
import { introRated } from "../FeatureIntroOverlay";
import { t } from "../i18n";
import { TesterStatusButton } from "./TesterStatus";

/** Round buttons under the player's plan / play-time (owner, 2026-12-05): "Rate GamepadOS", "Submit feedback" and, on the
 *  Google Play build, the tester program's button. They used to be a row in Settings and a pill at the end of the Plans page.
 *
 *  Rate: the Google Play build opens the app's Play page (Google's guidance: a button must not trigger the in-app
 *  rating card, because Play limits that card and may show nothing). Other builds open our own rating popup
 *  (App.tsx listens for "gamepados:rate") and hide the button once that popup was answered.
 *  Feedback: opens the feedback sheet owned by FeedbackCard in App.tsx ("gamepados:feedback").
 *
 *  Placement (owner, 2026-12-07): side by side, each centred on an equal division of the width: three buttons at 1/4,
 *  1/2 and 3/4, two at 1/3 and 2/3, one in the middle. The grid has a half-width empty track at each end
 *  (0.5fr | 1fr x n | 0.5fr), which puts button i's centre at exactly i / (n + 1). Circles are 80% of their old size
 *  with the same 48 dp tap area. */
export function RateFeedbackRow() {
  const showRate = __PLAY__ || !introRated();
  const rate = () => {
    if (__PLAY__) openUrl("market://details?id=com.gamepad.client");
    else window.dispatchEvent(new Event("gamepados:rate"));
  };
  const feedback = () => window.dispatchEvent(new Event("gamepados:feedback"));
  const n = (showRate ? 1 : 0) + 1 + (__PLAY__ ? 1 : 0);
  let col = 1;                                  // column 1 is the empty half track
  const next = () => ++col;
  return <div className="calm-round-row" data-testid="rate-feedback-row" style={{ "--n": n } as React.CSSProperties}>
    {showRate && <button type="button" className="calm-round-btn" onClick={rate} data-testid="rate-row" style={{ gridColumn: next() }}>
      <span className="calm-round-icon" aria-hidden="true"><Star size={18} /></span>
      <span className="calm-round-label">{t("Rate GamepadOS")}</span>
    </button>}
    <button type="button" className="calm-round-btn" onClick={feedback} data-testid="feedback-open" style={{ gridColumn: next() }}>
      <span className="calm-round-icon" aria-hidden="true"><MessageSquare size={18} /></span>
      <span className="calm-round-label">{t("Submit feedback")}</span>
    </button>
    {/* Google Play build only (2026-12-07): the tester program's button; its panel opens under the whole row. */}
    {__PLAY__ && (() => { const c = next(); return <TesterStatusButton column={c} from={`${((c - 1) / (n + 1)) * 100}%`} />; })()}
  </div>;
}
