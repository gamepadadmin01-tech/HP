// "Test our new app": one card per open test, for the Home screen of an app people already have. Tap it for a pop-up
// with one step at a time: join, wait, install. Every word about the new app comes from the portal.
import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import { PrimaryButton, QuietButton, Sheet } from "../app/components/SheetParts";
import { kit, say } from "./host";
import { hide, isGmail, join, useTests, type TestCardData } from "./testers";
import "./kit.css";

const day = (iso: string) => new Date(iso).toLocaleDateString(kit().lang?.() || undefined, { day: "numeric", month: "long" });

function about(c: TestCardData): string {
  const tr = c.test.translations, lang = kit().lang?.() || "en";
  return tr?.[lang]?.text || tr?.[lang.split("-")[0]]?.text || c.test.text;
}
function headline(c: TestCardData): string {
  const name = c.test.name;
  if (c.stage === "install") return say("You can install {name} now", { name });
  if (c.stage === "waiting" || c.stage === "received") return say("You asked to test {name}", { name });
  return say("Try {name} before anyone else", { name });
}

function Icon({ src }: { src: string }) {
  const [ok, setOk] = useState(true);
  return src && ok ? <img className="kit-icon" src={src} alt="" onError={() => setOk(false)} /> : null;
}

/** The part of the screen the keyboard leaves free, so the email box is never behind it. */
function useFit(on: boolean) {
  const read = () => { const v = window.visualViewport; return v ? { top: Math.round(v.offsetTop), height: Math.round(v.height) } : undefined; };
  const [fit, setFit] = useState(read);
  useEffect(() => {
    const v = window.visualViewport;
    if (!on || !v) return;
    const f = () => setFit(read());
    f(); v.addEventListener("resize", f); v.addEventListener("scroll", f);
    return () => { v.removeEventListener("resize", f); v.removeEventListener("scroll", f); };
  }, [on]);
  return fit;
}

export function TesterCards() {
  const list = useTests();
  const [open, setOpen] = useState<string | null>(null);
  const shown = list.find((c) => c.test.app === open) ?? null;
  // The pop-up keeps its last content while it fades out.
  const [last, setLast] = useState<TestCardData | null>(null);
  useEffect(() => { if (shown) setLast(shown); }, [shown]);
  const c = shown ?? last;
  const fit = useFit(!!shown);
  return <>
    {list.map((x) => <div className="kit-card" key={x.test.app} data-testid={`kit-test-${x.test.app}`} data-stage={x.stage}>
      <button type="button" className="kit-card-hit" onClick={() => setOpen(x.test.app)}>
        <Icon src={x.test.icon} />
        <span><strong>{headline(x)}</strong><small>{x.stage === "none" ? about(x)
          : x.stage === "install" ? say("Tap to see how.") : say("We'll email you when you can install it.")}</small></span>
      </button>
      <button type="button" className="kit-card-close" aria-label={say("Close")} onClick={() => hide(x.test.app, x.stage)}><X size={16} aria-hidden="true" /></button>
    </div>)}
    <Sheet open={!!shown} onClose={() => setOpen(null)} label={c ? headline(c) : ""} fit={fit}>
      {c && <Steps key={c.test.app} c={c} close={() => setOpen(null)} />}
    </Sheet>
  </>;
}

function Steps({ c, close }: { c: TestCardData; close: () => void }) {
  const { test, stage, me } = c;
  const session = kit().session();
  const name = test.name;
  const [email, setEmail] = useState(session && isGmail(session.email) ? session.email : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try { await join(test.app, email); } catch (x) { setError(say(x instanceof Error ? x.message : "Something went wrong. Try again.")); }
    setBusy(false);
  };
  return <div className="kit-sheet" data-testid="kit-test-sheet" data-stage={stage}>
    <Icon src={test.icon} />
    <h2>{headline(c)}</h2>
    {stage === "none" && <form onSubmit={send} noValidate>
      <p>{about(c)}</p>
      {test.premium && test.endsAt && <p className="kit-reward">{say("Premium is free for testers until {date}.", { date: day(test.endsAt) })}</p>}
      <label htmlFor="kit-email">{say("Your Google account (Gmail) in Google Play")}</label>
      <input id="kit-email" data-testid="kit-test-email" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      {error && <p className="kit-error" role="alert">{error}</p>}
      <PrimaryButton onClick={() => {}} disabled={busy}>{busy ? say("Sending…") : say("Join the test")}</PrimaryButton>
    </form>}
    {/* Outside the form: a button inside it would send it. */}
    {stage === "none" && !session && <QuietButton onClick={() => { close(); kit().signIn(); }}>{say("Sign in first")}</QuietButton>}
    {stage === "received" && <>
      <p>{say("Thank you, we have your request. To see your status here, sign in with the same email.")}</p>
      <PrimaryButton onClick={() => { close(); kit().signIn(); }}>{say("Sign in")}</PrimaryButton>
    </>}
    {stage === "waiting" && <>
      <p>{say("Thank you. We'll add {email} to the test and email you when you can install {name}.", { email: me?.playEmail || "", name })}</p>
      <PrimaryButton onClick={close}>{say("OK")}</PrimaryButton>
    </>}
    {stage === "install" && <>
      <ol>
        {me?.groupLink && <li>{say("Join the testers' Google Group with {email}.", { email: me.playEmail || "" })}
          <button type="button" className="kit-link" onClick={() => kit().openUrl(me.groupLink!)}>{say("Open the group")}</button></li>}
        <li>{say("In Google Play, signed in with {email}, tap Become a tester and install {name}.", { email: me?.playEmail || "", name })}</li>
        <li>{say("Open {name} and sign in with {email}.", { name, email: session?.email || "" })}</li>
        <li>{say("Keep it installed for at least 14 days. That is what helps us release it.")}</li>
      </ol>
      {me?.playLink && <PrimaryButton onClick={() => kit().openUrl(me.playLink!)}>{say("Open Google Play")}</PrimaryButton>}
      <QuietButton onClick={close}>{say("Later")}</QuietButton>
    </>}
  </div>;
}
