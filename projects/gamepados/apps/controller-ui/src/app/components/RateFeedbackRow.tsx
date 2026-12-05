import React from "react";
import { Star, MessageSquare } from "lucide-react";
import { openUrl } from "../platform/native";
import { introRated } from "../FeatureIntroOverlay";
import { t } from "../i18n";

/** Two round buttons under the player's plan / play-time (owner, 2026-12-05): "Rate GamepadOS" and
 *  "Submit feedback". They used to be a row in Settings and a pill at the end of the Plans page.
 *
 *  Rate: the Google Play build opens the app's Play page (Google's guidance: a button must not trigger the in-app
 *  rating card, because Play limits that card and may show nothing). Other builds open our own rating popup
 *  (App.tsx listens for "gamepados:rate") and hide the button once that popup was answered.
 *  Feedback: opens the feedback sheet owned by FeedbackCard in App.tsx ("gamepados:feedback"). */
export function RateFeedbackRow() {
  const showRate = __PLAY__ || !introRated();
  const rate = () => {
    if (__PLAY__) openUrl("market://details?id=com.gamepad.client");
    else window.dispatchEvent(new Event("gamepados:rate"));
  };
  const feedback = () => window.dispatchEvent(new Event("gamepados:feedback"));
  return <div className="calm-round-row" data-testid="rate-feedback-row">
    {showRate && <button type="button" className="calm-round-btn" onClick={rate} data-testid="rate-row">
      <span className="calm-round-icon" aria-hidden="true"><Star size={22} /></span>
      <span className="calm-round-label">{t("Rate GamepadOS")}</span>
    </button>}
    <button type="button" className="calm-round-btn" onClick={feedback} data-testid="feedback-open">
      <span className="calm-round-icon" aria-hidden="true"><MessageSquare size={22} /></span>
      <span className="calm-round-label">{t("Submit feedback")}</span>
    </button>
  </div>;
}
