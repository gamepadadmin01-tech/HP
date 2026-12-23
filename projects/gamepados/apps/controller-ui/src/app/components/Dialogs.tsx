import { useState, useEffect, useRef } from "react";
import { prepareWirelessConnection } from "../transportCoordinator";
import { pendingWireless, confirmWireless } from "../store/connectionMemory";
// @ts-ignore - createPortal types
import { createPortal } from "react-dom";
import { X, QrCode } from "lucide-react";

// The playtime credit / lockout dialogs that used to live here were REMOVED.
//
// They were a leftover of an ad-supported design that was never adopted: a
// "WATCH AD +35 MINUTES" button and an "UPGRADE TO LIFETIME PREMIUM" button
// whose entire implementation was setPremium(!premium) — a client-side boolean
// with no server behind it. Neither was ever rendered; both were imported by
// App.tsx and mounted nowhere.
//
// They are deleted rather than left dead because the real quota UI is arriving
// (see store/billing.ts and components/PlanPanel.tsx) and a plausible-looking
// fake lockout sitting next to the real one is a trap. Pricing and behaviour
// now come from docs/research/BILLING_DECISIONS.md: 1 hour a day free, no ads,
// and an entitlement only the server can grant.

// Button bitmask mapping (matching gamepad-engine.cpp)

// Parse a scanned QR payload into {ip, port, key}. Robust to the CSV the server
// emits ("ip,port,key"), URL, JSON, and bare IP[:port] forms, trimming stray
// whitespace/newlines. Returns null when no valid IPv4 can be extracted.
function parsePairingPayload(raw: string): { ip: string; port: number; key: string } | null {
  const payload = (raw || "").trim().replace(/[\r\n]+/g, "");
  let ip = "", port = 7777, key = "";
  try {
    if (payload.includes(",")) {
      const p = payload.split(",");
      ip = (p[0] || "").trim();
      port = parseInt((p[1] || "").trim(), 10) || 7777;
      key = (p[2] || "").trim();
    } else if (payload.startsWith("http") || payload.startsWith("gamepad")) {
      const url = new URL(payload);
      ip = url.hostname;
      port = parseInt(url.port, 10) || 7777;
      key = url.searchParams.get("key") || url.pathname.replace(/\//g, "");
    } else if (payload.startsWith("{")) {
      const d = JSON.parse(payload);
      ip = (d.ip || d.host || "").trim();
      port = parseInt(d.port, 10) || 7777;
      key = (d.key || d.password || "").trim();
    } else {
      const p = payload.split(":");
      ip = (p[0] || "").trim();
      if (p.length > 1) port = parseInt((p[1] || "").trim(), 10) || 7777;
    }
  } catch {
    ip = payload;
  }
  // Validate IPv4 and port range — reject garbage instead of dialing a bad default.
  const ipOk = /^(\d{1,3}\.){3}\d{1,3}$/.test(ip) &&
    ip.split(".").every(o => { const n = +o; return n >= 0 && n <= 255; });
  // The KEY must be validated too, and this used to be missing. The server's
  // contract is exactly 8 hex chars (`pairing.rs::is_valid_key`, which mirrors
  // Python) and it turns the key into the u32 auth token every packet carries.
  // An empty or malformed key therefore produced a WRONG token: the phone dialled
  // the right PC, sent frames, and the server silently dropped every one of them.
  // With no reply the connect verifier just timed out, so a bad/partial QR was
  // reported to the user as "no response from the PC" — indistinguishable from a
  // firewall or network fault, and the single most misleading failure in this flow.
  // Reject it here so the scanner can say "that isn't a server QR" instead.
  const keyOk = /^[0-9a-fA-F]{8}$/.test(key);
  if (!ipOk || !keyOk || port < 1 || port > 65535) return null;
  return { ip, port, key: key.toLowerCase() };
}

export function QRScanOverlay({ onClose, onConnect }: { onClose: () => void; onConnect: () => void }) {
  // null = scanning, "verifying" = sent, "failed" = bad scan / no link in time.
  const [status, setStatus] = useState<null | "verifying" | "failed">(null);
  const [statusMsg, setStatusMsg] = useState("");
  const verifyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const verifyPoll = useRef<ReturnType<typeof setInterval> | null>(null);
  const verifying = useRef(false);
  // Google's scanner is its own screen on top of the app (2.2.1): behind it this page is a plain waiting screen, not a
  // window onto our camera. Turned off if the phone cannot use Google's and our own camera takes over.
  const [googleScreen, setGoogleScreen] = useState(() => (window as any).AndroidBridge?.usesGoogleScanner?.() === true);

  const stopVerifyTimers = () => {
    if (verifyTimer.current) { clearTimeout(verifyTimer.current); verifyTimer.current = null; }
    if (verifyPoll.current) { clearInterval(verifyPoll.current); verifyPoll.current = null; }
  };

  useEffect(() => {
    const bridge = (window as any).AndroidBridge;
    // Android intentionally ignores camera results while its engine is running.
    // Release the previous transport when scanning starts, and protect the
    // scanner from USB auto-connect until it closes (even before a QR is found).
    prepareWirelessConnection();
    const scanIntent = setInterval(() => { (window as any).__wirelessIntentAt = Date.now(); }, 1000);
    (window as any).onScanCancelled = () => onClose();
    (window as any).onScanFallback = () => setGoogleScreen(false);
    if (bridge && bridge.startCameraScan) bridge.startCameraScan();

    (window as any).onQRScanned = (payload: string) => {
      if (verifying.current) return;
      if (!bridge || !bridge.connectToPC) {
        // Browser/simulator fallback.
        console.log("Mock QR Scan Received:", payload);
        onConnect(); onClose();
        return;
      }

      const parsed = parsePairingPayload(payload);
      if (!parsed) {
        // Bad QR — surface it and keep scanning instead of dialing a wrong IP.
        setStatus("failed");
        setStatusMsg("That QR code isn't a valid server code. Make sure the PC server window is showing its QR, then try again.");
        return;
      }

      // ── Connect, then VERIFY the link actually carries packets ───────────────
      //
      // WHY THIS RETRIES. The previous version gave the link ONE 5-second shot and
      // called stopEngine() the moment it expired. That budget has to cover the
      // whole bring-up: connectToPC -> native engine start -> the GRX X25519
      // handshake -> first frame -> the server's ACK (only an ACK sets linkAlive;
      // "we sent" is not enough). On a weak or congested AP that occasionally runs
      // past 5s, and when it did, the phone had already been torn down — the user
      // saw "no response from the PC" even though the PC was fine and the very next
      // scan would work. That is exactly the "scans fine, connects only sometimes"
      // report: an intermittent TIMEOUT, not a refusal.
      //
      // So: several attempts, each with a realistic budget, and the engine is only
      // stopped after the LAST one. Re-dialling between attempts is deliberate —
      // a lost handshake datagram is unrecoverable without a fresh connectToPC.
      const ATTEMPT_MS = 6000;   // per attempt — covers engine start + GRX + first ACK
      const MAX_ATTEMPTS = 3;    // ~18s total before we call it dead
      let attempt = 0;

      const markWirelessIntent = () => {
        // A QR scan is a WIRELESS intent. The transport coordinator reads this to
        // protect a fresh native Wi-Fi link (won't stopEngine / won't open the
        // USB-debug WS as a second pad) WITHOUT wiping the user's explicit
        // Wired-mode choice — clobbering gp_wired_pref to "auto" used to silently
        // reset the mode they picked.
        //
        // ⚠️ REFRESHED CONTINUOUSLY while verifying, not stamped once. The
        // coordinator's protection window is a fixed 8s; this verifier can now run
        // ~18s. Stamping once meant the window expired MID-CONNECT and the
        // coordinator was free to stopEngine() an in-flight wireless connect (it
        // does exactly that when the wired pref is "usbdebug"). Keeping the stamp
        // fresh while we verify makes the two self-consistent no matter how the
        // timeouts are tuned later — the window now expires ~8s after verification
        // STOPS, which is what it was always meant to mean.
        try { (window as any).__wirelessIntentAt = Date.now(); } catch {}
      };

      const giveUp = () => {
        stopVerifyTimers();
        setStatus("failed");
        setStatusMsg(
          "Paired, but no response from the PC. Check that:\n" +
          "• the PC server is running\n" +
          "• phone and PC are on the same network\n" +
          "• the phone is NOT plugged in by USB (that uses a different path)\n" +
          "• Windows firewall isn't blocking it\n\nThen rescan."
        );
        try { const b = (window as any).AndroidBridge; (b?.stopEngine ? b.stopEngine() : b?.stopNetworkNative?.()); } catch {}
      };

      const startAttempt = () => {
        attempt += 1;
        markWirelessIntent();
        bridge.connectToPC(parsed.ip, parsed.port, parsed.key);
        setStatus("verifying");
        setStatusMsg(
          attempt === 1
            ? `Connecting to ${parsed.ip}…`
            : `Still connecting to ${parsed.ip}… (attempt ${attempt} of ${MAX_ATTEMPTS})`
        );

        verifyPoll.current = setInterval(() => {
          markWirelessIntent();   // keep the coordinator off this link while we wait
          try {
            const t = JSON.parse(bridge.getNetworkTelemetryJson?.() || "{}");
            if (t.linkAlive) {   // PC actually responded (ACK), not just "we sent"
              confirmWireless(t);
              stopVerifyTimers();
              // No pairing cache — every connect is a fresh scan (avoids dialing a
              // stale PC when switching computers).
              onConnect();   // link confirmed → go to dashboard
              onClose();
            }
          } catch {}
        }, 150);

        verifyTimer.current = setTimeout(() => {
          stopVerifyTimers();
          // Do NOT stopEngine() between attempts — the engine may be mid-handshake
          // and killing it is what turned a slow connect into a failed one.
          if (attempt < MAX_ATTEMPTS) startAttempt();
          else giveUp();
        }, ATTEMPT_MS);
      };

      stopVerifyTimers();
      verifying.current = true;
      prepareWirelessConnection();
      pendingWireless(parsed);
      startAttempt();
    };

    return () => {
      clearInterval(scanIntent);
      stopVerifyTimers();
      if (bridge && bridge.stopCameraScan) bridge.stopCameraScan();
      delete (window as any).onQRScanned;
      delete (window as any).onScanCancelled;
      delete (window as any).onScanFallback;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const retryScan = () => {
    verifying.current = false;
    setStatus(null);
    setStatusMsg("");
    const bridge = (window as any).AndroidBridge;
    try { bridge?.startCameraScan?.(); } catch {}
  };

  // Verifying / failed status overlay
  const statusPane = status && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center px-8 text-center bg-black/80 backdrop-blur-sm">
          {status === "verifying" ? (
            <>
              <div className="w-10 h-10 rounded-full border-2 border-primary/30 border-t-primary animate-spin mb-4" />
              <p className="text-sm font-bold text-primary" style={{ fontFamily: "'Space Grotesk',sans-serif" }}>Pairing…</p>
              <p className="text-xs text-white/60 mt-2 whitespace-pre-line">{statusMsg}</p>
            </>
          ) : (
            <>
              <div className="w-12 h-12 rounded-full bg-red-500/15 border border-red-500/40 flex items-center justify-center mb-4">
                <X size={22} className="text-red-400" />
              </div>
              <p className="text-sm font-bold text-red-400" style={{ fontFamily: "'Space Grotesk',sans-serif" }}>Pairing failed</p>
              <p className="text-xs text-white/60 mt-2 whitespace-pre-line max-w-[300px]">{statusMsg}</p>
              <div className="flex gap-3 mt-6">
                <button onClick={retryScan}
                  className="px-5 py-2.5 rounded-full bg-primary text-black font-bold text-sm active:scale-95 transition-all">
                  Rescan
                </button>
                <button onClick={onClose}
                  className="px-5 py-2.5 rounded-full bg-white/10 text-white font-medium text-sm active:scale-95 transition-all">
                  Cancel
                </button>
              </div>
            </>
          )}
        </div>
      );

  if (googleScreen) return (
    <div data-testid="google-scanner-wait" className="gp-shell fixed inset-0 z-50 flex items-center justify-center" style={{ background: "#1A1210" }}>
      <div className="w-10 h-10 rounded-full border-2 border-primary/30 border-t-primary animate-spin" />
      <button data-testid="close-scanner-button" aria-label="Close scanner" onClick={onClose}
        className="absolute right-5 w-11 h-11 flex items-center justify-center rounded-full"
        style={{ top: "calc(var(--android-safe-top, env(safe-area-inset-top, 0px)) + 16px)", background: "rgba(255,255,255,0.08)" }}>
        <X size={16} className="text-foreground" />
      </button>
      {statusPane}
    </div>
  );

  return (
    <div data-testid="qr-scanner-screen" className="gp-shell console-scanner fixed inset-0 z-50 flex flex-col items-center justify-center bg-transparent scanner-overlay-active"
      style={{ fontFamily: "'Inter',sans-serif" }}>
      <style>{`
        /* Force transparent backgrounds down to the root for Android CameraX visibility */
        body, html, #root, .gp-connect.gp-camera-active, .scanner-overlay-active, .fixed.bg-black { background: transparent !important; }
        @keyframes laserSweep2{0%,100%{top:0}50%{top:calc(100% - 3px)}}
        @keyframes cornerPulse2{0%,100%{opacity:0.55}50%{opacity:1}}
        .corner2{animation:cornerPulse2 2.4s ease-in-out infinite}
        .c-tl2{animation-delay:0s}.c-tr2{animation-delay:0.6s}.c-bl2{animation-delay:1.2s}.c-br2{animation-delay:1.8s}
        .laser2{position:absolute;left:0;right:0;height:3px;
          background:linear-gradient(90deg,transparent,var(--calm-accent),var(--calm-accent),transparent);
          box-shadow:0 0 10px var(--calm-accent);
          animation:laserSweep2 3s ease-in-out infinite}
      `}</style>
      
      {/* Semi-transparent header/footer masks around transparent scanning cutout */}
      <div className="console-scanner-top absolute top-0 left-0 right-0 flex items-center justify-between z-10 px-5 pb-4 bg-black/60 backdrop-blur-sm"
        style={{ paddingTop: "calc(var(--android-safe-top, env(safe-area-inset-top, 36px)) + 12px)" }}>
        <p className="text-sm font-bold text-primary" style={{ fontFamily: "'Space Grotesk',sans-serif" }}>Scan. Pair. Play.</p>
        <button data-testid="close-scanner-button" aria-label="Close scanner" onClick={onClose}
          className="w-8 h-8 flex items-center justify-center rounded-full"
          style={{ background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.12)" }}>
          <X size={14} className="text-foreground" />
        </button>
      </div>
      
      {/* 4-way layout masks to create a transparent central scanning cutout without expensive box-shadow repaints */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        {/* Top */}
        <div className="absolute top-0 left-0 right-0" style={{ height: "calc(50% - min(36vw, 26vh))", background: "rgba(0,0,0,0.85)" }} />
        {/* Bottom */}
        <div className="absolute left-0 right-0 bottom-0" style={{ top: "calc(50% + min(36vw, 26vh))", background: "rgba(0,0,0,0.85)" }} />
        {/* Left */}
        <div className="absolute left-0" style={{ top: "calc(50% - min(36vw, 26vh))", width: "calc(50% - min(36vw, 26vh))", height: "min(72vw, 52vh)", background: "rgba(0,0,0,0.85)" }} />
        {/* Right */}
        <div className="absolute right-0" style={{ top: "calc(50% - min(36vw, 26vh))", width: "calc(50% - min(36vw, 26vh))", height: "min(72vw, 52vh)", background: "rgba(0,0,0,0.85)" }} />
      </div>

      {/* Target Reticle box */}
      <div className="scan-window relative z-10 rounded-[24px]" style={{ width: "min(72vw,52vh)", height: "min(72vw,52vh)" }}>
        <div className="absolute inset-0 rounded-[24px]" style={{ background: "rgba(255,104,38,0.01)", border: "1px solid rgba(255,104,38,0.2)" }} />
        {/* Round the dark cover's square hole: four quarter-circle fillers in the hole's corners, the same
            colour as the cover (cheap: no box-shadow, nothing repaints while the camera runs). */}
        {[["top-0 left-0", "100% 100%"], ["top-0 right-0", "0% 100%"], ["bottom-0 left-0", "100% 0%"], ["bottom-0 right-0", "0% 0%"]].map(([pos, at]) => (
          <div key={pos} aria-hidden="true" className={`absolute ${pos} pointer-events-none`}
            style={{ width: 24, height: 24, background: `radial-gradient(circle at ${at}, transparent 23.5px, rgba(0,0,0,0.85) 24px)` }} />
        ))}
        {[
          { pos:"top-0 left-0", cls:"c-tl2", style:{borderTop:"3px solid var(--calm-accent)",borderLeft:"3px solid var(--calm-accent)",borderRadius:"24px 0 0 0"} },
          { pos:"top-0 right-0", cls:"c-tr2", style:{borderTop:"3px solid var(--calm-accent)",borderRight:"3px solid var(--calm-accent)",borderRadius:"0 24px 0 0"} },
          { pos:"bottom-0 left-0", cls:"c-bl2", style:{borderBottom:"3px solid var(--calm-accent)",borderLeft:"3px solid var(--calm-accent)",borderRadius:"0 0 0 24px"} },
          { pos:"bottom-0 right-0", cls:"c-br2", style:{borderBottom:"3px solid var(--calm-accent)",borderRight:"3px solid var(--calm-accent)",borderRadius:"0 0 24px 0"} },
        ].map(({ pos, cls, style }) => (
          <div key={cls} className={`corner2 ${cls} absolute ${pos} w-10 h-10`} style={style} />
        ))}
        <div className="absolute inset-0 overflow-hidden rounded-[24px]"><div className="laser2" /></div>
        <div className="absolute inset-0 flex items-center justify-center">
          <QrCode size={56} style={{ color: "rgba(255,104,38,0.06)" }} />
        </div>
      </div>
      
      {!(window as any).AndroidBridge?.startCameraScan && <div className="console-browser-camera"><p>Camera pairing is available in the Android app. Open OSapp Server on your PC, then scan its QR code with your phone.</p><button data-testid="scanner-return-button" className="calm-text-button" onClick={onClose}>Back to connection options</button></div>}
      <div className="console-scanner-bottom absolute bottom-0 left-0 right-0 p-8 bg-black/60 backdrop-blur-sm text-center z-10">
        <p className="text-xs font-mono text-primary/70">Align the PC Server QR Code within the frame</p>
      </div>

      {statusPane}
    </div>
  );
}
