// This version was switched off in the portal: a full-screen lock whose only way on is the update.
import React from "react";
import { RefreshCw } from "lucide-react";
import { PrimaryButton, Sheet, SheetIcon } from "../app/components/SheetParts";
import { kit, say } from "./host";
import { useServer } from "./server";
import "./kit.css";

export function KillLock() {
  const { kill } = useServer();
  const h = kit();
  return <Sheet open={!!kill} label={say("Update {name}", { name: h.name })} z={2147483000}>
    {kill && <div className="kit-sheet" data-testid="kit-kill">
      <SheetIcon><RefreshCw size={22} aria-hidden="true" /></SheetIcon>
      <h2>{say("Update {name}", { name: h.name })}</h2>
      <p>{kill.message}</p>
      <PrimaryButton onClick={() => h.openUrl(kill.storeUrl)}>{h.channel === "playstore" ? say("Update on Google Play") : say("Download the update")}</PrimaryButton>
      <small>{say("You have version {version}.", { version: h.version })}</small>
    </div>}
  </Sheet>;
}
