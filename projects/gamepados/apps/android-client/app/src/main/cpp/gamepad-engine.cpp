#include <stdint.h>
#include <cstdint>
#include <jni.h>
#include <android/log.h>
#include <sys/socket.h>
#include <netinet/in.h>
#include <arpa/inet.h>
#include <unistd.h>
#include <pthread.h>
#include <sched.h>
#include <time.h>
#include <atomic>
#include <mutex>
#include <condition_variable>
#include <chrono>
#include <cstring>
#include <cstdlib>
#include <algorithm>
#include <fcntl.h>
#include <cmath>
#include <sys/resource.h>
#include <errno.h>
#include <dlfcn.h>

// Portable little-endian helpers (Android is always LE — these are identity ops)
static inline uint16_t htole16_safe(uint16_t v) { return v; }
static inline uint32_t htole32_safe(uint32_t v) { return v; }
static inline uint64_t htole64_safe(uint64_t v) { return v; }

#ifdef htole16
#undef htole16
#endif
#define htole16(x) htole16_safe(x)

#ifdef htole32
#undef htole32
#endif
#define htole32(x) htole32_safe(x)

#ifdef htole64
#undef htole64
#endif
#define htole64(x) htole64_safe(x)

#define LOGI(...) __android_log_print(ANDROID_LOG_INFO, "GamepadEngine", __VA_ARGS__)
#define LOGE(...) __android_log_print(ANDROID_LOG_ERROR, "GamepadEngine", __VA_ARGS__)

// ==========================================
// 1. STRICT 20-BYTE PAYLOAD ALIGNMENT
// ==========================================
#pragma pack(push, 1)
struct GamepadPayload {
    uint64_t timestamp;   // 8 bytes
    uint16_t buttons;     // 2 bytes
    uint8_t leftTrigger;  // 1 byte
    uint8_t rightTrigger; // 1 byte
    uint8_t leftStickX;   // 1 byte
    uint8_t leftStickY;   // 1 byte
    uint8_t rightStickX;  // 1 byte
    uint8_t rightStickY;  // 1 byte
    uint32_t authToken;   // 4 bytes
};
#pragma pack(pop)

static_assert(sizeof(GamepadPayload) == 20, "FATAL: Payload struct is not exactly 20 bytes!");

// ==========================================
// ENGINE STATE (Globally Pre-Allocated)
// ==========================================
std::atomic<bool> isRunning(false);
int udpSocket = -1;
// AOA (Android Open Accessory) direct-USB transport. When accessoryMode is true the
// TX thread write()s/read()s 20-byte frames to this fd (raw USB bulk to/from the PC)
// instead of the UDP socket — SAME event-driven send loop, redundancy, and RT
// priority, just a different transport. Set up by initAccessoryNative(fd).
int accessoryFd = -1;
std::atomic<bool> accessoryMode(false);
struct sockaddr_in serverAddr;
// Discovery is explicit: directed USB broadcasts need not end in .255.
bool discoveringPeer = false;
uint32_t discoveryBroadcast = INADDR_BROADCAST;
// The PC address from the QR code / saved pairing (Wi-Fi only; 0 for USB).
// Added 2026-10-05: while discovering, every frame ALSO goes here. Broadcast
// alone could never find the PC again when the phone is the Wi-Fi HOTSPOT: a
// limited broadcast follows the default route, which on a hotspot phone is
// mobile data, so it never reaches the PC. That stranded the app after it sat
// in recents (frozen > 3.5 s -> fell back to broadcast -> no way back short
// of a rescan).
uint32_t homePeer = 0;

// ── Peer recovery ────────────────────────────────────────────────────────────
// Start of the current "have we heard anything?" window, CLOCK_MONOTONIC ns. Set
// when the engine starts and again on every re-discovery, so each attempt gets a
// full window rather than re-firing immediately.
std::atomic<uint64_t> discoveryEpochNs(0);
// How long to keep unicasting into silence before falling back to broadcast.
//
// This has to sit inside a window with a hard edge on BOTH sides:
//
//   > 2.5s  linkAlive is defined as an ACK within 2.5s, so anything at or below
//           that would tear down a lock that is merely having a transient gap.
//   < 6s    App.tsx's tether verify loop gives up at 24 x 250ms and calls
//           stopEngine(). At the 6s this was originally set to, the two raced and
//           the teardown won every time -- the engine was stopped before the
//           fallback could run, so re-discovery NEVER happened and this whole
//           code path was dead. Confirmed on-device: repeated 6-8s engine
//           restarts with no "falling back to broadcast discovery" ever logged.
//
// 3.5s leaves a full second of margin above linkAlive and ~2.5s below the
// teardown, so the fallback fires AND has time to re-lock before the app gives up.
// If either of those numbers moves, this one has to be re-checked against them.
static const uint64_t PEER_SILENT_NS = 3500000000ULL; // 3.5s
// A connection that has not had ONE answer yet has no lock to protect, so it searches much sooner. Two cases need it:
// the PC got another address since the QR code was read, and a router that does not pass the phone's own "who has this
// address?" on to the PC (then nothing at all arrives by the direct way). A PC that can be reached directly answers
// within some hundredths of a second. The encryption greeting is repeated only during the first 2.9 s (GrxClient.kt):
// with 3.5 s the search began after the last greeting, so such a session stayed unencrypted to its end (2026-12-25).
static const uint64_t PEER_NEVER_SEEN_NS = 700000000ULL; // 0.7s
uint32_t expectedHash = 0;
pthread_t txThread;
std::atomic<uint64_t> packetCount(0);
// Transport diagnostics are deliberately lock-free: they are written on the
// native TX/RX path and read only by the UI's low-rate telemetry poll. They are
// observations, never inputs to packet scheduling.
std::atomic<uint64_t> ackCount(0);
std::atomic<uint64_t> sendFailureCount(0);
std::atomic<float>    txRateHzAtomic(0.0f);

// ── GRX encrypted-input bridge. LIVE: the hot-path/RX hooks + initNetworkNative
//    caching are applied and Kotlin sets GRX_ENABLED=true. Once a handshake
//    establishes, onGrxControl flips grxReady and the TX loop seals via grxSeal.
//    While grxReady is false (no GRX server / pre-handshake) the path stays inert
//    and the legacy 20-byte cleartext send is byte-identical. (Threads that take
//    the seal/RX up-calls JVM-detach themselves at txThreadLoop exit.)
static JavaVM*   g_vm = nullptr;
static jobject   g_activity = nullptr;   // global ref to MainActivity (cached in initNetworkNative)
static jmethodID g_mid_seal = nullptr;   // byte[] grxSeal(byte[])
static jmethodID g_mid_ctrl = nullptr;   // void onGrxControl(byte[])
static jmethodID g_mid_rumble = nullptr; // void onGameRumble(int, int)
static std::atomic<bool> grxReady{false};
// Encrypted-session watchdog (2026-12-20). The PC replies "ACK" only to input it ACCEPTS, so if the phone
// starts sealing and hears nothing back, the PC is throwing the sealed frames away -- the handshake ended
// with the two sides holding different keys (possible on OSapp Server 2.3.0 and older when a HELLO is
// re-sent while the first reply is late). Then this session falls back to the 20-byte cleartext frames,
// which every PC version accepts: "connected but no buttons" becomes "works, unencrypted this time".
// It only trips when NO sealed frame was ever acknowledged, so a session that worked encrypted is never
// downgraded by a later Wi-Fi gap.
static std::atomic<uint64_t> grxSealedSinceNs{0};   // first sealed send of this session (0 = none yet)
static std::atomic<bool>     grxSealAcked{false};    // an ACK arrived well after sealing began
static std::atomic<bool>     grxGaveUp{false};       // fell back to cleartext for the rest of this session
static std::atomic<uint64_t> grxLastSealNs{0};       // last sealed send: a pause in sending restarts the clock
static const uint64_t GRX_ACK_GRACE_NS   = 100000000ULL;    // ACKs this soon may still answer cleartext
static const uint64_t GRX_NO_ACK_LIMIT_NS = 1500000000ULL;  // 1.5 s of sealed sending with no ACK
static void grxNoteAck(uint64_t ackNs) {
    uint64_t since = grxSealedSinceNs.load(std::memory_order_relaxed);
    if (since != 0 && ackNs > since + GRX_ACK_GRACE_NS) grxSealAcked.store(true, std::memory_order_relaxed);
}
static void grxResetWatchdog() {
    grxSealedSinceNs.store(0); grxSealAcked.store(false); grxGaveUp.store(false); grxLastSealNs.store(0);
}
static JNIEnv* grxEnv() {
    JNIEnv* e = nullptr;
    if (g_vm && g_vm->GetEnv((void**)&e, JNI_VERSION_1_6) == JNI_EDETACHED)
        g_vm->AttachCurrentThread(&e, nullptr);
    return e;
}
// The Kotlin methods the send thread calls. Looked up once per session, whichever way the phone is connected.
static void cacheUpcalls(JNIEnv* env, jobject thiz) {
    if (g_activity) return;
    g_activity = env->NewGlobalRef(thiz);
    jclass c = env->GetObjectClass(thiz);
    g_mid_seal = env->GetMethodID(c, "grxSeal", "([B)[B");
    g_mid_ctrl = env->GetMethodID(c, "onGrxControl", "([B)V");
    g_mid_rumble = env->GetMethodID(c, "onGameRumble", "(II)V");
}
extern "C" JNIEXPORT jint JNICALL JNI_OnLoad(JavaVM* vm, void*) {
    g_vm = vm;
    return JNI_VERSION_1_6;
}

// FIX 2: once we've locked onto the PC's unicast IP we connect() the UDP socket
// so the kernel caches the route and we can use send() (no per-call route
// lookup / address copy) on the hot path. Stays false during broadcast
// discovery (connect() to a broadcast addr is not what we want) and is reset
// whenever the socket is recreated. We also remember which peer we connected to
// so we can re-connect() if the locked IP ever changes.
bool socketConnected = false;
struct in_addr connectedPeer = { 0 };

// Real round-trip latency (ms). Computed from the send-timestamp the PC echoes
// back inside each ACK. Exposed via JNI so the HUD shows a true number.
std::atomic<float>    latencyMsAtomic(0.0f);
// Last RTT is the most recent ACK sample. Jitter is an EWMA of the absolute
// difference between consecutive samples, so it flags an unstable link without
// pretending to be packet loss (UDP redundancy makes loss unknowable here).
std::atomic<float>    lastRttMsAtomic(0.0f);
std::atomic<float>    rttJitterMsAtomic(0.0f);
// Monotonic-ns timestamp of the last ACK received from the PC. This is the
// ONLY reliable "the PC is actually there" signal: UDP sendto() succeeds locally
// even when nothing is listening, so a rising packet-send count does NOT mean
// connected. The link is "alive" only if an ACK arrived recently.
std::atomic<uint64_t> lastAckMonoNs(0);

static void recordRttSample(float rttMs) {
    float previous = lastRttMsAtomic.exchange(rttMs, std::memory_order_relaxed);
    if (previous > 0.0f) {
        float delta = std::fabs(rttMs - previous);
        float priorJitter = rttJitterMsAtomic.load(std::memory_order_relaxed);
        float smoothedJitter = (priorJitter <= 0.0f)
            ? delta
            : (priorJitter * 0.8f + delta * 0.2f);
        rttJitterMsAtomic.store(smoothedJitter, std::memory_order_relaxed);
    }
    float priorLatency = latencyMsAtomic.load(std::memory_order_relaxed);
    float smoothedLatency = (priorLatency <= 0.0f)
        ? rttMs
        : (priorLatency * 0.8f + rttMs * 0.2f);
    latencyMsAtomic.store(smoothedLatency, std::memory_order_relaxed);
}

// Rumble from the PC (Wi-Fi, tethering and the USB accessory): "RMB" + large motor + small motor, 0..255 each.
std::atomic<int> rumbleLeft(0), rumbleRight(0);    // what the PC last asked for

// Buzz the phone at once (2026-12-23). The values used to wait here until the page asked for them, every 33 ms.
// The PC repeats them in its answer to every packet while the motors run, up to a few hundred times a second. The first
// buzz, and a clearly stronger one (a crash over a humming engine), is passed on straight away. Otherwise one every
// ~30 ms, the pace it always had: each buzz is a short pulse, and a small motor restarted more often only feels weaker.
// A value skipped here comes again with the next answer. Zero needs no call: the last pulse simply ends. The player's
// rumble switch and strength are applied in Kotlin, which plays the stronger of the two motors.
static void onRumbleFrame(int left, int right) {
    static int sent = 0;
    static uint64_t sentNs = 0;
    rumbleLeft = left; rumbleRight = right;
    int strong = left > right ? left : right;
    if (strong == 0) { sent = 0; return; }
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    uint64_t now = (uint64_t)ts.tv_sec * 1000000000ULL + ts.tv_nsec;
    if (now - sentNs < (strong > sent + 32 ? 10000000ULL : 28000000ULL)) return;
    JNIEnv* e = grxEnv();
    if (!e || !g_activity || !g_mid_rumble) return;
    sent = strong; sentNs = now;
    e->CallVoidMethod(g_activity, g_mid_rumble, (jint)left, (jint)right);
    if (e->ExceptionCheck()) e->ExceptionClear();
}

// Mark a UDP socket as low-latency / interactive so routers and Wi-Fi QoS
// prioritise it over bulk traffic. IPTOS_LOWDELAY (0x10) + DSCP EF (0xB8) both
// signal "expedite"; we set the combined high-priority TOS byte.
static void applyLowLatencyTos(int sock) {
    if (sock < 0) return;
    int tos = 0xB8; // DSCP EF (Expedited Forwarding) << 2 | ECN 0
    setsockopt(sock, IPPROTO_IP, IP_TOS, &tos, sizeof(tos));
    // Android/Linux Wi-Fi WMM access-category selection is driven by skb->priority
    // (SO_PRIORITY), which many Wi-Fi HALs honour even when they ignore IP_TOS/DSCP.
    // prio 6 (TC_PRIO_INTERACTIVE) maps to WMM AC_VO — the same high-priority queue the
    // WIFI_MODE_FULL_LOW_LATENCY lock targets, so they compound and cut uplink queuing
    // jitter on busy APs. Best-effort: prio <= 6 is allowed unprivileged; failure is
    // harmless (older kernels may not define SO_PRIORITY).
#ifdef SO_PRIORITY
    int prio = 6;
    setsockopt(sock, SOL_SOCKET, SO_PRIORITY, &prio, sizeof(prio));
#endif
}

GamepadPayload currentPayload;
std::mutex payloadMutex;
// Input streaming gate — the native half of the "input must stream ONLY from
// the controller screen" fix (REGRESSION_CHECKLIST B0). The ~30Hz keep-alive
// below re-sends the LAST payload forever; without this gate, leaving the
// controller screen left a stale touch/gyro snapshot broadcasting from every
// screen, so the PC held a virtual pad (with deflected sticks latched in it)
// the whole time the app was open.
//
// Semantics when OFF (set from JS via AndroidBridge.setInputStreaming):
//   * the current payload is LATCHED TO NEUTRAL (sticks 128, no buttons), and
//   * new injections are DROPPED at the choke point below.
// The keep-alive itself continues, deliberately: the PC only ACKs inbound
// frames, and those ACKs are what linkAlive (and the dashboard's CONNECTED
// state, and the transport coordinator's fallback logic) feed on. Going fully
// silent would make every non-controller screen look like a dead link and
// invite coordinator churn — the double-pad class of bug. A neutral pad is
// inert: nothing to walk a volume slider with, no Guide press to open an
// overlay, no stale gyro. Defaults to true so old JS assets that never call
// the gate keep the pre-fix behaviour.
std::atomic<bool> inputStreaming(true);
// Event-driven send: injectNativePayload sets payloadDirty (under payloadMutex)
// and notifies payloadCv, so the TX thread wakes the instant input changes rather
// than waiting out a fixed poll tick. This is the core "latency → zero" change.
std::condition_variable payloadCv;
bool payloadDirty = false; // guarded by payloadMutex

// ── Minimum press (added 2026-10-05, app 1.4.8) ─────────────────────────────
// A button released within MIN_PRESS_NS of its press is still SENT as pressed
// until MIN_PRESS_NS has passed. Two reasons, both seen in F1 over Wi-Fi:
//   * a quick tap's press and release can both land between two TX snapshots,
//     so the press was never sent at all;
//   * a press sent as one or two frames ~2 ms apart dies in a single Wi-Fi
//     hiccup. Held 30 ms, it goes out in several frames spread over time (see
//     ACTIVE_KEEPALIVE_NS), so a short drop no longer erases it.
// Press times are recorded at INJECT time (not in the TX loop) for exactly the
// first reason. Guarded by payloadMutex. Only buttons: triggers and sticks are
// never delayed. The PC server (2.1.4+) also holds presses 20 ms; the two do not
// add up — the server measures from when IT wrote the press.
static const uint64_t MIN_PRESS_NS = 30000000ULL; // 30 ms
// Buttons bit 15: "fine stick bits ride in the timestamp's low 16 bits" (app 2.2.0,
// OSapp Server 2.4.0+ reads them; older servers ignore bit 15). See wire.rs FINE_FLAG.
static const uint16_t FINE_FLAG = 0x8000;
static uint64_t pressAtNs[16] = {0};
static uint16_t lastInjectedButtons = 0;

static inline uint64_t monoNowNs() {
    struct timespec t;
    clock_gettime(CLOCK_MONOTONIC, &t);
    return (uint64_t)t.tv_sec * 1000000000ULL + (uint64_t)t.tv_nsec;
}

// Call with payloadMutex held, after currentPayload was written.
static inline void notePressesLocked() {
    // Bit 15 is the fine-sticks flag (FINE_FLAG), not a button: never hold it.
    uint16_t now = currentPayload.buttons & (uint16_t)0x7FFF;
    uint16_t rising = now & (uint16_t)~lastInjectedButtons;
    if (rising) {
        uint64_t t = monoNowNs();
        for (int b = 0; b < 16; b++) if (rising & (1u << b)) pressAtNs[b] = t;
    }
    lastInjectedButtons = now;
}

// Call with payloadMutex held: forget every hold (streaming off / new session).
static inline void clearPressesLocked() {
    memset(pressAtNs, 0, sizeof(pressAtNs));
    lastInjectedButtons = 0;
}

// Buttons still inside their minimum press. Call with payloadMutex held.
static inline uint16_t heldPressesLocked(uint64_t nowNs) {
    uint16_t held = 0;
    for (int b = 0; b < 16; b++) {
        if (pressAtNs[b] != 0 && nowNs - pressAtNs[b] < MIN_PRESS_NS) held |= (uint16_t)(1u << b);
    }
    return held;
}

#ifdef GAMEPAD_TEST_PATTERN
// ── Test pattern (DEBUG BUILDS ONLY, 2026-10-10) ───────────────────────────────
// Lets the PC drive a repeatable load for wireless measurements: holds A and moves the
// left stick in a steady circle (one turn per 2 s, refreshed every 8 ms like a thumb on
// the glass). The PC switches it with a 4-byte "TPN"+0/1 datagram from the locked peer.
// This whole block is compiled out of every release flavour: it would let anyone on
// the Wi-Fi inject input into a player's phone.
static std::atomic<bool> g_testPattern(false);
static uint64_t g_testPatternLastNs = 0;

// Call with payloadMutex held, from the TX thread, before the snapshot.
static inline void applyTestPatternLocked(uint64_t nowNs) {
    if (nowNs - g_testPatternLastNs < 8000000ULL) return;
    g_testPatternLastNs = nowNs;
    double phase = 6.283185307179586 * (double)(nowNs % 2000000000ULL) / 2000000000.0;
    currentPayload.buttons = 0x1000;  // A
    currentPayload.leftStickX = (uint8_t)(128.0 + 100.0 * __builtin_cos(phase));
    currentPayload.leftStickY = (uint8_t)(128.0 + 100.0 * __builtin_sin(phase));
    notePressesLocked();
    payloadDirty = true;
}
#endif
#include "linktest.h"   // link test (test builds only; empty unless -DGAMEPAD_LINK_TEST)
float screenWidthFloat = 1920.0f;
float screenHeightFloat = 1080.0f;
// (The old native sensor-fusion path and its state were removed: gyro steering
// is implemented in Kotlin — onSensorChanged → rotation vector + 1€ filter —
// and reaches this engine inside the regular 20-byte payload from JS.)

// No crash signal handler here (removed 2026-12-25): ours took the place of Android's own crash reporter, so a crash in
// this file ended the app without any report in Google Play.

// Cheap loss-recovery redundancy: when the input CHANGES, send the SAME packet
// this many times back-to-back over consecutive polls. The PC server dedups by
// content + orders by timestamp, so duplicates are harmless no-ops; this just
// makes a single dropped UDP datagram recover within a couple of 2ms polls
// instead of waiting up to ~33ms for the next change or keep-alive. Keep-alive
// (heartbeat) packets are NOT duplicated.
// 2026-12-21: 3 -> 1, decided by the automatic link test (linktest.h + the PC's linktest.rs), run on home 5 GHz,
// phone hotspot 5 GHz and hotspot 2.4 GHz with 3 / 2 / 1 copies interleaved: the copies never rescued a lost frame
// on any network, they made frames arrive in piles and, on 5 GHz, caused 100-250 ms holds (9 / 4 / 0 in 4.5 min),
// and they doubled the traffic. 1 copy: 0 lost, best or equal tap delay everywhere. The 8 ms active keep-alive
// still repairs a lost change within 8 ms. Agreed with the PC server session.
static const int CHANGED_PACKET_REDUNDANCY = 1;

// Upper bound on how long the TX thread sleeps when input is IDLE. New input wakes
// it immediately via payloadCv; this timeout just keeps ACK/rumble draining and the
// ~30Hz keep-alive firing while the pad is held steady. Kept equal to the old 2ms
// poll tick, so idle wakeup cadence (CPU/heat) is unchanged — we only REMOVE the
// up-to-2ms latency the fixed tick used to add to every fresh input.
static const long RX_POLL_NS = 2000000L; // 2 ms

// Keep-alive while something is HELD (added 2026-10-05, app 1.4.8).
// The idle keep-alive is ~33 ms. While a trigger, button or stick is held — the
// whole of an F1 lap — that meant a lost Wi-Fi packet was not repaired for up
// to 33 ms, and the 3 back-to-back resends above all fall inside ~4 ms, shorter
// than a typical Wi-Fi hiccup. While input is active (or changed in the last
// ACTIVE_TAIL_NS, which also protects the RELEASE) the full state now goes out
// every 8 ms. Cost: ~125 small packets/s, below what gyro steering already
// sends; idle stays at 33 ms, so menus and pauses cost nothing extra.
static const uint64_t ACTIVE_KEEPALIVE_NS = 8000000ULL;   // 8 ms
static const uint64_t ACTIVE_TAIL_NS      = 250000000ULL; // 250 ms

// "Neutral" = nothing pressed, triggers released, sticks within ±2 of centre.
// in = buttons(2) LT RT LSX LSY RSX RSY, as in curInput below.
// in[1] & 0x7F: bit 15 of buttons is the fine-sticks flag, not a press.
static inline bool inputIsNeutral(const uint8_t in[8]) {
    if (in[0] | (in[1] & 0x7F) | in[2] | in[3]) return false;
    for (int i = 4; i < 8; i++) if (in[i] < 126 || in[i] > 130) return false;
    return true;
}

// ==========================================
// 2b. ADPF — tell the scheduler this thread has a deadline
// ==========================================
// SCHED_FIFO is what this send loop actually wants, and stock Android refuses it
// (EPERM, no CAP_SYS_NICE) — see the priority block in txThreadLoop. nice(-19) is a
// weak substitute: it wins CPU when there is contention, but it cannot tell the
// governor to RAISE CLOCKS or move the thread to a faster core, which is where the
// tail latency actually comes from.
//
// ADPF is the supported way to ask for exactly that. A hint session names the
// latency-critical thread and a target duration; reporting the real duration each
// cycle lets the governor ramp up when we are missing the target and drop back down
// when we are not. Vendor measurements put this at ~17% less frame-time jitter, and
// jitter — not mean — is this app's remaining problem.
//
// Resolved with dlsym rather than the NDK header on purpose: APerformanceHint is
// API 33+, minSdk here is 24. Missing symbols simply leave every pointer null and
// the whole thing becomes a no-op, so an old device loses nothing and cannot crash.
// Deliberately NOT re-adding CPU affinity — that was removed for thermal reasons
// (see the note in txThreadLoop) and ADPF is the non-thermal way to get the effect.
namespace adpf {
    struct ManagerT;
    struct SessionT;
    typedef ManagerT* (*GetManagerFn)();
    typedef SessionT* (*CreateSessionFn)(ManagerT*, const int32_t*, size_t, int64_t);
    typedef int       (*ReportFn)(SessionT*, int64_t);
    typedef void      (*CloseFn)(SessionT*);

    static CreateSessionFn pCreate  = nullptr;
    static ReportFn        pReport  = nullptr;
    static CloseFn         pClose   = nullptr;
    static SessionT*       gSession = nullptr;

    // targetNs = how long one wake→send is allowed to take. The loop's own poll
    // budget is 2 ms, so that is the deadline we are asking the governor to protect.
    static void start(int32_t tid, int64_t targetNs) {
        if (gSession) return;
        void* lib = dlopen("libandroid.so", RTLD_NOW);   // already mapped; this just resolves
        if (!lib) return;
        GetManagerFn getMgr = (GetManagerFn)dlsym(lib, "APerformanceHint_getManager");
        pCreate = (CreateSessionFn)dlsym(lib, "APerformanceHint_createSession");
        pReport = (ReportFn)dlsym(lib, "APerformanceHint_reportActualWorkDuration");
        pClose  = (CloseFn)dlsym(lib, "APerformanceHint_closeSession");
        if (!getMgr || !pCreate || !pReport) {           // pre-API-33 device → stay a no-op
            pCreate = nullptr; pReport = nullptr; pClose = nullptr;
            LOGI("ADPF unavailable on this device; TX thread runs on nice() alone.");
            return;
        }
        ManagerT* mgr = getMgr();
        if (!mgr) { pReport = nullptr; return; }
        int32_t tids[1] = { tid };
        gSession = pCreate(mgr, tids, 1, targetNs);
        if (!gSession) { pReport = nullptr; LOGI("ADPF session refused; continuing without it."); return; }
        LOGI("ADPF hint session active for TX thread tid=%d, target=%lldns.", tid, (long long)targetNs);
    }

    // Called once per successful send. Cheap by design — this is the mechanism the
    // API exists for, so it is safe on the hot path; guarded so a null session or a
    // pre-33 device costs one predictable branch.
    static inline void report(int64_t actualNs) {
        if (gSession && pReport && actualNs > 0) pReport(gSession, actualNs);
    }

    static void stop() {
        if (gSession && pClose) pClose(gSession);
        gSession = nullptr; pReport = nullptr; pCreate = nullptr; pClose = nullptr;
    }
}

// ==========================================
// 2c. ONE FRAME OUT
// ==========================================
// Held while a frame is built and sent, and by the send thread while it changes the connection.
// A touch is sent by the thread that brings it (injectNativePayload), which only ever TRIES this lock: when the send
// thread holds it, that thread is awake and picks the new input up itself a moment later. So a touch never waits here.
static std::mutex txMutex;
static bool socketBroken = false;   // a send failed for good; the send thread closes the socket and opens a new one
// Set on the thread that brings the pad's touches (fastTouchThreadNative): the only one that sends by itself.
static thread_local bool sendsItself = false;
// All of this is guarded by txMutex.
// What went out last: buttons..rightStickY (8 bytes) + the 16 fine stick bits (2 bytes, app 2.2.0).
static uint8_t lastSentInput[10];
// Last timestamp written into a frame. With fine bits in the low 16 bits, two frames
// stamped within one 65.5 us bucket could go out with the LATER one carrying a smaller
// timestamp — and the PC drops a frame older than the last one it accepted. Kept
// strictly increasing below (event-driven sends can be microseconds apart).
static uint64_t lastStampedTs = 0;
static uint64_t lastSendNs = 0;
// The actual send rate is variable by design (event-driven input plus
// redundancy and heartbeat), so report it over a one-second window instead
// of the obsolete fixed "1000 Hz" dashboard value.
static uint64_t rateWindowStartNs = 0;
static uint64_t rateWindowPackets = 0;
// FIX 1: remaining back-to-back resends for the most recent CHANGED input.
// Set to CHANGED_PACKET_REDUNDANCY when input changes; decremented each poll
// it forces an extra send. Keep-alive heartbeats do not touch this.
static int redundancyRemaining = 0;
// When the sent input last CHANGED; drives the 8 ms active keep-alive tail.
static uint64_t lastChangeNs = 0;

// A new session, before its send thread starts.
static void resetSendState() {
    std::lock_guard<std::mutex> tx(txMutex);
    memset(lastSentInput, 0xFF, sizeof(lastSentInput)); // != neutral → forces the first send
    lastStampedTs = lastSendNs = rateWindowStartNs = rateWindowPackets = lastChangeNs = 0;
    redundancyRemaining = 0;
    socketBroken = false;
}

// Take the newest input and send it if it changed or a keep-alive is due. Call with txMutex held.
// Returns the time it looked at the input. onSendThread: only that thread owns the ADPF session.
static uint64_t sendFrameLocked(bool onSendThread) {
    GamepadPayload networkPayload;
    // Lock, snapshot newest state, clear the dirty flag (we're consuming this
    // input), unlock. (Ultra-fast, prevents tearing.)
    {
        std::lock_guard<std::mutex> lock(payloadMutex);
#ifdef GAMEPAD_TEST_PATTERN
        if (g_testPattern.load(std::memory_order_relaxed)) applyTestPatternLocked(monoNowNs());
#endif
#ifdef GAMEPAD_LINK_TEST
        lt::tickLocked(monoNowNs(), socketConnected, htole32(expectedHash));
#endif
        networkPayload = currentPayload;
        payloadDirty = false;
        // Minimum press: keep recently pressed buttons down (see MIN_PRESS_NS).
        networkPayload.buttons |= heldPressesLocked(monoNowNs());
    }

    // Decide whether to actually transmit. Holding the pad still used to blast
    // ~1000 identical packets/second (the CPU + heat hog); now we send ONLY when
    // the input changed, plus a ~30Hz keep-alive so the link/ACK stays warm and
    // dropped packets recover. Real input still goes out within one 2ms poll, so
    // responsiveness is unchanged. (buttons..rightStickY = 8 contiguous bytes.)
    // Fine sticks (app 2.2.0): when Kotlin sets FINE_FLAG (buttons bit 15) it
    // writes 4 extra bits per axis into the low 16 bits of the timestamp field
    // (LX, LY, RX, RY nibbles). They are kept through the time stamp below and
    // count as input, so a movement smaller than one byte step is still sent.
    // The flag is read from what was INJECTED (held presses never add bit 15),
    // so a neutral latch (buttons = 0) also drops the fine bits.
    const bool fineOn = (networkPayload.buttons & FINE_FLAG) != 0;
    const uint16_t fineBits = fineOn ? (uint16_t)(networkPayload.timestamp & 0xFFFFULL) : 0;
    uint8_t curInput[10];
    memcpy(curInput, &networkPayload.buttons, 8);
    curInput[8] = (uint8_t)(fineBits & 0xFF);
    curInput[9] = (uint8_t)(fineBits >> 8);
    struct timespec now;
    clock_gettime(CLOCK_MONOTONIC, &now);
    uint64_t rawTimestamp = (uint64_t)now.tv_sec * 1000000000LL + now.tv_nsec;
    bool changed   = (memcmp(curInput, lastSentInput, sizeof(curInput)) != 0);
    // Adaptive keep-alive: ~30Hz normally (the thermal/CPU win noted above), but
    // ~60Hz while rumble is active. The PC only emits fresh RMB in reply to an
    // inbound frame, so when the pad is held steady during rumble a 30Hz uplink
    // caps rumble-state updates at ~33ms; 60Hz halves that. Reverts to 30Hz the
    // moment rumble clears (rumbleLeft/Right are the last values the PC sent us).
    bool rumbleActive = rumbleLeft != 0 || rumbleRight != 0;
    uint64_t heartbeatNs = rumbleActive ? 16000000ULL : 33000000ULL;
    // 8 ms while anything is held or input changed recently (ACTIVE_KEEPALIVE_NS).
    if (!inputIsNeutral(curInput) || (rawTimestamp - lastChangeNs) < ACTIVE_TAIL_NS) {
        heartbeatNs = ACTIVE_KEEPALIVE_NS;
    }
#ifdef GAMEPAD_LINK_TEST
    if (lt::steady()) heartbeatNs = ACTIVE_KEEPALIVE_NS;
#endif
    bool heartbeat = (rawTimestamp - lastSendNs) >= heartbeatNs; // adaptive keep-alive
    // FIX 1: a fresh change arms CHANGED_PACKET_REDUNDANCY back-to-back sends.
    // While that counter is positive we keep re-sending (redundant) even when
    // the input hasn't changed again, so a single dropped datagram recovers
    // fast. The counter is (re)armed below once we confirm a successful send.
    bool redundant = (redundancyRemaining > 0);
    bool doSend    = changed || heartbeat || redundant;

    // Under 66 us of the nanosecond clock carry the fine bits; ordering (frames are
    // >= 2 ms apart) and the ACK round trip can't tell. rawTimestamp itself stays
    // exact for the keep-alive timing below.
    uint64_t stamped = fineOn ? ((rawTimestamp & ~0xFFFFULL) | fineBits) : rawTimestamp;
    if (stamped <= lastStampedTs) {
        stamped = fineOn ? ((((lastStampedTs >> 16) + 1) << 16) | fineBits) : (lastStampedTs + 1);
    }
    lastStampedTs = stamped;
    networkPayload.timestamp = htole64(stamped);
    networkPayload.buttons = htole16(networkPayload.buttons);
    networkPayload.authToken = htole32(expectedHash);
    // Note: uint8_t analog values do not require endianness swapping.

    // GRX: when the encrypted session is established (grxReady), seal the 20-byte
    // frame into a 41-byte wire frame via a Kotlin up-call. grxReady=false leaves
    // outBuf/outLen at the raw payload → byte-identical to the legacy path. Applies
    // to the UDP send/sendto path; AOA stays raw 20B for now (server AOA isn't GRX yet).
    const void* outBuf = &networkPayload;
    size_t outLen = sizeof(GamepadPayload);
    uint8_t grxBuf[64];
    // Hoisted above the seal (it used to be declared just before the send below):
    // sealing without a transport is pure waste, and on AOA the sealed frame is
    // thrown away outright — the write below sends &networkPayload, the raw 20-byte
    // struct, because USB is point-to-point and the server's AOA path isn't GRX.
    bool haveTransport = accessoryMode ? (accessoryFd != -1) : (udpSocket != -1);
    // Only seal when we're actually transmitting this tick. The seal is a JNI
    // up-call into Kotlin AES-GCM plus heap allocations; gating it on grxReady
    // ALONE (the old code) ran it on every idle 2ms poll — ~500 seals/sec whose
    // output was discarded because the send below is gated on doSend. Gating on
    // doSend cuts that to only the frames we send (change + redundancy + keep-alive).
    //
    // haveTransport + !accessoryMode close the remaining hole: grxReady is a latch
    // that Kotlin only ever sets true, so after any Wi-Fi GRX session it stayed set
    // for the process lifetime. Attaching USB then left every frame sealing into a
    // buffer the AOA branch ignores — full AES-GCM plus 7 JNI ops per packet, on the
    // lowest-latency transport, for output nothing reads.
    if (doSend && haveTransport && !accessoryMode && grxReady.load() && g_mid_seal && g_activity) {
        JNIEnv* e = grxEnv();
        if (e) {
            jbyteArray in = e->NewByteArray((jsize)sizeof(GamepadPayload));
            if (in) {
                e->SetByteArrayRegion(in, 0, (jsize)sizeof(GamepadPayload), (const jbyte*)&networkPayload);
                jbyteArray wire = (jbyteArray)e->CallObjectMethod(g_activity, g_mid_seal, in);
                if (e->ExceptionCheck()) { e->ExceptionClear(); wire = nullptr; }   // a pending Java exception ends the app at the next JNI call
                if (wire) {
                    jsize wn = e->GetArrayLength(wire);
                    if (wn > 0 && wn <= (jsize)sizeof(grxBuf)) {
                        e->GetByteArrayRegion(wire, 0, wn, (jbyte*)grxBuf);
                        outBuf = grxBuf;
                        outLen = (size_t)wn;
                        // Watchdog: start the clock on the first sealed frame; give up if the PC never ACKs.
                        struct timespec wd; clock_gettime(CLOCK_MONOTONIC, &wd);
                        uint64_t wdNs = (uint64_t)wd.tv_sec * 1000000000LL + wd.tv_nsec;
                        uint64_t since = grxSealedSinceNs.load(std::memory_order_relaxed);
                        uint64_t lastSeal = grxLastSealNs.exchange(wdNs, std::memory_order_relaxed);
                        // Sending paused (controller closed) before any ACK counted: restart the clock, so the
                        // pause itself is never read as "the PC is not answering".
                        if (since == 0 || (!grxSealAcked.load(std::memory_order_relaxed) && wdNs - lastSeal > 500000000ULL))
                            grxSealedSinceNs.store(wdNs, std::memory_order_relaxed);
                        else if (!grxSealAcked.load(std::memory_order_relaxed) && wdNs - since > GRX_NO_ACK_LIMIT_NS) {
                            grxGaveUp.store(true);
                            grxReady.store(false);           // next frames go out as cleartext
                            __android_log_print(ANDROID_LOG_WARN, "GamepadOS",
                                "GRX: no ACK for 1.5 s of sealed input -> cleartext for this session");
                        }
                    }
                    e->DeleteLocalRef(wire);
                }
                e->DeleteLocalRef(in);
            }
        }
    }

    // Fire & Forget (Zero Blocking) — only when there's something to send.
    // (haveTransport is computed above, before the GRX seal.)
    if (haveTransport && doSend) {
        ssize_t sent;
        if (accessoryMode) {
            // AOA: write the 20-byte frame straight to the accessory fd (raw USB
            // bulk → PC). No addressing/auth handshake — USB is point-to-point.
            sent = write(accessoryFd, &networkPayload, sizeof(GamepadPayload));
        } else if (socketConnected) {
            // FIX 2: socket is connect()ed to the locked unicast peer, so the
            // kernel route is cached — send() skips the per-call route lookup
            // and address copy that sendto() repeats every time.
            sent = send(udpSocket, outBuf, outLen, MSG_DONTWAIT);
        } else {
            // Broadcast discovery (or not yet locked on): keep the explicit
            // destination so the datagram still reaches the broadcast address.
            sent = sendto(udpSocket, outBuf, outLen, MSG_DONTWAIT,
                          (struct sockaddr*)&serverAddr, sizeof(serverAddr));
            // ...and to the paired PC's own address (see homePeer). An ACK from
            // it locks on through the normal discovery path below.
            if (discoveringPeer && homePeer != 0 && homePeer != serverAddr.sin_addr.s_addr) {
                struct sockaddr_in home = serverAddr;
                home.sin_addr.s_addr = homePeer;
                // This one arriving is enough. The phone being the hotspot with mobile data off has no route for the
                // broadcast: counting that as a dead network closed the socket although the PC was reachable.
                ssize_t direct = sendto(udpSocket, outBuf, outLen, MSG_DONTWAIT, (struct sockaddr*)&home, sizeof(home));
                if (direct > 0) sent = direct;
            }
        }
        if (sent > 0) {
            packetCount++;
            if (rateWindowStartNs == 0) rateWindowStartNs = rawTimestamp;
            rateWindowPackets++;
            uint64_t rateWindowNs = rawTimestamp - rateWindowStartNs;
            if (rateWindowNs >= 1000000000ULL) {
                txRateHzAtomic.store(
                    (float)rateWindowPackets * 1000000000.0f / (float)rateWindowNs,
                    std::memory_order_relaxed);
                rateWindowStartNs = rawTimestamp;
                rateWindowPackets = 0;
            }
            memcpy(lastSentInput, curInput, sizeof(curInput));   // remember what we sent
#ifdef GAMEPAD_LINK_TEST
            lt::noteSent();
#endif
            lastSendNs = rawTimestamp;
            // ADPF: report what this wake→send actually cost. rawTimestamp was
            // taken before the send decision, so this covers the whole unit of
            // work the governor can influence. Reported only on a real send —
            // an idle loop has no deadline to protect and reporting zero-work
            // cycles would teach the governor it can safely slow down.
            if (onSendThread) {
                struct timespec doneTs;
                clock_gettime(CLOCK_MONOTONIC, &doneTs);
                uint64_t doneNs = (uint64_t)doneTs.tv_sec * 1000000000ULL + doneTs.tv_nsec;
                if (doneNs > rawTimestamp) adpf::report((int64_t)(doneNs - rawTimestamp));
            }
            // FIX 1: (re)arm redundancy on a genuine input change; otherwise
            // burn down the counter so each armed extra send fires once.
            if (changed) {
                lastChangeNs = rawTimestamp;
#ifdef GAMEPAD_LINK_TEST
                redundancyRemaining = lt::redundancy(CHANGED_PACKET_REDUNDANCY) - 1;
#else
                redundancyRemaining = CHANGED_PACKET_REDUNDANCY - 1; // this send counts as the 1st
#endif
            } else if (redundancyRemaining > 0) {
                redundancyRemaining--;
            }
        }
        if (sent < 0) {
            sendFailureCount.fetch_add(1, std::memory_order_relaxed);
            int err = errno;
            if (accessoryMode) {
                // EAGAIN/EWOULDBLOCK = USB OUT buffer momentarily full; harmless,
                // the keep-alive/redundancy resends recover it. Any other error
                // means the accessory detached → close so Kotlin tears down.
                if (err != EAGAIN && err != EWOULDBLOCK) {
                    LOGE("Accessory write failed (errno %d). Closing accessory fd.", err);
                    close(accessoryFd);
                    accessoryFd = -1;
                }
            } else if (err == ENETUNREACH || err == ENETDOWN || err == EADDRNOTAVAIL || err == EBADF) {
                LOGE("Network failure detected (errno %d). Closing socket...", err);
                socketBroken = true;    // only the send thread closes it: it may be reading answers from it right now
            }
        }
    }
    return rawTimestamp;
}

// ==========================================
// 2. NETWORK TX THREAD (1000Hz Heartbeat)
// ==========================================
void* txThreadLoop(void* arg) {
    (void)arg;
    // NOTE: no CPU-affinity pinning. Forcing cores 4-7 (big cores) kept them spun
    // up 1000x/second, which was the main source of high CPU + phone heat. This
    // thread is now light (it mostly sleeps), so the scheduler can keep it on an
    // efficiency core. (Affinity pinning was intentionally removed for thermal
    // reasons — do NOT re-add it.)

    // FIX 3: best-effort TX-thread priority bump. We want this latency-critical
    // send loop to wake on time even under load. Try a LOW real-time priority via
    // SCHED_FIFO first; on stock Android this almost always fails with EPERM
    // (needs CAP_SYS_NICE), so we ALSO fall back to a nice() bump. Every step is
    // best-effort and must degrade gracefully — never crash, never block.
    {
        struct sched_param sp;
        memset(&sp, 0, sizeof(sp));
        // Use a low RT priority: just above normal, well clear of audio/driver
        // threads. sched_get_priority_min gives the floor for SCHED_FIFO.
        int rtMin = sched_get_priority_min(SCHED_FIFO);
        sp.sched_priority = (rtMin > 0) ? rtMin + 1 : 1;
        int rc = pthread_setschedparam(pthread_self(), SCHED_FIFO, &sp);
        if (rc != 0) {
            // SCHED_FIFO denied (typical on Android without CAP_SYS_NICE).
            // Fall back to the strongest CFS niceness we can get. setpriority
            // returns -1 on failure but -1 is also a valid niceness, so clear
            // errno first and check it afterwards.
            errno = 0;
            if (setpriority(PRIO_PROCESS, 0, -19) != 0 && errno != 0) {
                LOGI("TX thread priority bump unavailable (SCHED_FIFO rc=%d, setpriority errno=%d); running at default.", rc, errno);
            } else {
                LOGI("TX thread niced to high CFS priority (SCHED_FIFO denied rc=%d).", rc);
            }
        } else {
            LOGI("TX thread elevated to SCHED_FIFO prio %d.", sp.sched_priority);
        }
    }

    // Ask the governor to protect this thread's deadline. Complements the priority
    // bump above rather than replacing it: nice() decides WHO runs, ADPF influences
    // HOW FAST the core runs. No-op below API 33. 2 ms = the loop's own poll budget.
    adpf::start((int32_t)gettid(), 2000000LL);
    int netPauseMs = 0;              // see the socket recovery below
    uint64_t netSentBefore = 0;

    while (isRunning) {
        std::unique_lock<std::mutex> tx(txMutex);
        const uint64_t rawTimestamp = sendFrameLocked(true);
        if (const uint64_t sent = packetCount.load(); sent != netSentBefore) { netPauseMs = 0; netSentBefore = sent; }
        if (socketBroken) {
            socketBroken = false;
            if (udpSocket != -1) close(udpSocket);
            udpSocket = -1;
            socketConnected = false;            // socket gone → must reconnect
            connectedPeer.s_addr = 0;
        }

        // ── Peer recovery: re-discover when the locked server goes silent ──────
        // socketConnected / connectedPeer were only ever cleared on a socket error
        // or on stop — never on silence. So once the phone locked onto a server IP
        // it unicast there forever, and when the PC's DHCP lease moved that address
        // was simply dead. The app sat in NO REPLY with no way back short of
        // re-pairing, which is what an ordinary home router produces every time it
        // hands out a different lease.
        //
        // After PEER_SILENT_NS (PEER_NEVER_SEEN_NS before the first answer) of transmitting into silence, fall back to broadcast
        // so the existing lock-on path above (the curIsBroadcast branch) can find
        // the server again at whatever address it now has.
        //
        // The window is measured from max(lastAck, discoveryEpoch), which covers
        // BOTH failure shapes: a link that worked and went quiet, and one that never
        // answered at all — the latter being exactly what a stale QR code gives you.
        //
        // Only for UDP: AOA is point-to-point and has no addressing to recover.
        if (!accessoryMode && udpSocket != -1) {
            bool destIsBroadcast = discoveringPeer;
            uint64_t lastAck = lastAckMonoNs.load(std::memory_order_relaxed);
            uint64_t epoch   = discoveryEpochNs.load(std::memory_order_relaxed);
            uint64_t since   = (lastAck > epoch) ? lastAck : epoch;
            uint64_t patience = lastAck == 0 ? PEER_NEVER_SEEN_NS : PEER_SILENT_NS;
            if (!destIsBroadcast && since != 0 && rawTimestamp > since &&
                (rawTimestamp - since) > patience) {
                char oldIp[INET_ADDRSTRLEN];
                inet_ntop(AF_INET, &serverAddr.sin_addr, oldIp, sizeof(oldIp));
                // The socket is connect()ed to the dead peer, so sendto() to a new
                // destination would fail with EISCONN. Dissolve the association the
                // POSIX way — connect() with AF_UNSPEC — before going back to
                // broadcast.
                if (socketConnected) {
                    struct sockaddr_in un;
                    memset(&un, 0, sizeof(un));
                    un.sin_family = AF_UNSPEC;
                    connect(udpSocket, (struct sockaddr*)&un, sizeof(un));
                }
                socketConnected = false;
                connectedPeer.s_addr = 0;
                serverAddr.sin_addr.s_addr = discoveryBroadcast;
                discoveringPeer = true;
                // Re-open the window, so a server that stays missing is retried on a
                // steady 6s cadence instead of this firing on every 2ms tick.
                discoveryEpochNs.store(rawTimestamp, std::memory_order_relaxed);
                LOGI("No reply from %s for %llums — falling back to broadcast discovery.",
                     oldIp, (unsigned long long)(patience / 1000000ULL));
            }
        }

        tx.unlock();
        // From here on without the lock, so a touch can go out meanwhile: only this thread changes the socket and the
        // address, and it takes the lock again for that.

        // FIX 4: drain incoming ACK / rumble EVERY poll, regardless of whether we
        // transmitted this tick. Previously this lived inside `if (doSend)`, so
        // when input was steady the RX queue was only serviced at the ~30Hz
        // keep-alive — adding up to ~33ms of latency to rumble and to the
        // link-alive / RTT signals. Now it runs at the full 2ms poll rate.
        {
            // Check for incoming acknowledgment packet from the PC to lock destination IP to unicast
            if (!accessoryMode && udpSocket != -1) {
                char rxBuffer[128];   // >= 65 for a GRX SERVER_HELLO (0xE2 + 2x32B pub/confirm)
                struct sockaddr_in fromAddr;
                while (true) {
                    // On a connect()ed UDP socket the kernel already filters to the
                    // peer, but recvfrom() still fills fromAddr correctly, so the
                    // existing source-guard logic below keeps working unchanged for
                    // both connected and unconnected (broadcast) sockets.
                    socklen_t fromLen = sizeof(fromAddr);
                    ssize_t rec = recvfrom(udpSocket, rxBuffer, sizeof(rxBuffer) - 1, MSG_DONTWAIT,
                                           (struct sockaddr*)&fromAddr, &fromLen);
                    if (rec <= 0) {
                        break; // Queue is empty or read would block
                    }
                    // GRX handshake control frame (0xE1/0xE2/0xE3) → hand up to Kotlin.
                    // Never fires for legacy traffic (ACK='A', RMB='R'); inert unless a
                    // GRX-capable server replied (and Kotlin no-ops if grx is null).
                    {
                        unsigned char t0 = (unsigned char)rxBuffer[0];
                        if (g_mid_ctrl && g_activity && (t0 == 0xE1 || t0 == 0xE2 || t0 == 0xE3)) {
                            JNIEnv* e = grxEnv();
                            if (e) {
                                jbyteArray a = e->NewByteArray((jsize)rec);
                                if (a) {
                                    e->SetByteArrayRegion(a, 0, (jsize)rec, (const jbyte*)rxBuffer);
                                    e->CallVoidMethod(g_activity, g_mid_ctrl, a);
                                    if (e->ExceptionCheck()) e->ExceptionClear();
                                    e->DeleteLocalRef(a);
                                }
                            }
                            continue; // not an ACK/RMB
                        }
                    }
                    // Rumble from the PC: "RMB" + largeMotor + smallMotor (5 bytes).
                    // Honour it only from our locked unicast peer (same guard as the
                    // ACK below) so no other LAN host can drive the phone's motor.
                    if (rec >= 5 && rxBuffer[0] == 'R' && rxBuffer[1] == 'M' && rxBuffer[2] == 'B') {
                        uint32_t dst = ntohl(serverAddr.sin_addr.s_addr);
                        bool dstBroadcast = discoveringPeer;
                        if (dstBroadcast || fromAddr.sin_addr.s_addr != serverAddr.sin_addr.s_addr || fromAddr.sin_port != serverAddr.sin_port) {
                            continue; // rumble from an unexpected host — ignore it
                        }
                        onRumbleFrame((uint8_t)rxBuffer[3], (uint8_t)rxBuffer[4]);
                        continue; // keep draining the queue; rumble handled
                    }
#ifdef GAMEPAD_TEST_PATTERN
                    // Test pattern switch from the PC: "TPN" + 1 (start) / 0 (stop). Debug
                    // builds only; same source guard as rumble.
                    if (rec >= 4 && rxBuffer[0] == 'T' && rxBuffer[1] == 'P' && rxBuffer[2] == 'N') {
                        if (discoveringPeer || fromAddr.sin_addr.s_addr != serverAddr.sin_addr.s_addr || fromAddr.sin_port != serverAddr.sin_port) {
                            continue;
                        }
                        bool want = (rxBuffer[3] == 1);
                        bool was = g_testPattern.exchange(want, std::memory_order_relaxed);
                        if (was && !want) {
                            std::lock_guard<std::mutex> lk(payloadMutex);
                            currentPayload.buttons = 0;
                            currentPayload.leftTrigger = 0;  currentPayload.rightTrigger = 0;
                            currentPayload.leftStickX = 128; currentPayload.leftStickY = 128;
                            currentPayload.rightStickX = 128; currentPayload.rightStickY = 128;
                            clearPressesLocked();
                            payloadDirty = true;
                        }
                        if (was != want) LOGI("test pattern %s", want ? "ON" : "OFF");
                        continue;
                    }
#endif
#ifdef GAMEPAD_LINK_TEST
                    if (lt::noteReply(rxBuffer, rec)) continue;   // 0xE9 link-test reply from the PC
#endif
                    // ACK is "ACK" (3 bytes) optionally followed by the 8-byte
                    // little-endian timestamp the PC echoed back from the packet
                    // it just processed. We need >=3 bytes starting with "ACK".
                    if (rec < 3 || rxBuffer[0] != 'A' || rxBuffer[1] != 'C' || rxBuffer[2] != 'K') {
                        continue; // Not an ACK (ignore our own 20-byte loopback, etc.)
                    }
                    // Once locked onto the PC's unicast address, only accept ACKs
                    // FROM that address. Otherwise any LAN host could spoof the
                    // link-alive heartbeat or poison the RTT statistic. (During
                    // broadcast discovery the source is by definition unknown.)
                    {
                        uint32_t dest = ntohl(serverAddr.sin_addr.s_addr);
                        bool destIsBroadcast = discoveringPeer;
                        if (fromAddr.sin_port != serverAddr.sin_port || (!destIsBroadcast && fromAddr.sin_addr.s_addr != serverAddr.sin_addr.s_addr)) {
                            continue; // ACK from an unexpected host — ignore it
                        }
                    }
                    {
                        struct timespec ackNow;
                        clock_gettime(CLOCK_MONOTONIC, &ackNow);
                        uint64_t ackNs = (uint64_t)ackNow.tv_sec * 1000000000LL + ackNow.tv_nsec;
                        lastAckMonoNs.store(ackNs, std::memory_order_relaxed);  // link-alive heartbeat
#ifdef GAMEPAD_LINK_TEST
                        lt::noteAck(ackNs);
#endif
                        grxNoteAck(ackNs);
                        ackCount.fetch_add(1, std::memory_order_relaxed);

                        // TRUE round-trip: the PC echoed back the exact send-time we
                        // stamped into this packet's `timestamp` field. RTT = now −
                        // that echoed time. (Old code compared against the LAST send,
                        // which had just been overwritten → it measured ~microseconds
                        // between two adjacent C++ lines, not the network. Fixed.)
                        if (rec >= 11) {
                            uint64_t echoed = 0;
                            std::memcpy(&echoed, rxBuffer + 3, 8);  // little-endian on Android
                            if (echoed != 0 && ackNs > echoed) {
                                float rttMs = (float)(ackNs - echoed) / 1000000.0f;
                                if (rttMs >= 0.0f && rttMs < 1000.0f) {  // sanity clamp
                                    recordRttSample(rttMs);
#ifdef GAMEPAD_LINK_TEST
                                    lt::noteRtt(rttMs);
#endif
                                }
                            }
                        }
                        // Lock onto the PC's unicast IP if we're currently sending to
                        // ANY broadcast address — both limited (255.255.255.255) and a
                        // DIRECTED subnet broadcast (e.g. 192.168.42.255, used for USB).
                        // Detect broadcast by a trailing .255 octet; the ACK source is
                        // the real unicast host, so switching to it stops the wasteful
                        // 1000Hz broadcast and is required on networks that rate-limit it.
                        uint32_t curDest = ntohl(serverAddr.sin_addr.s_addr);
                        bool curIsBroadcast = discoveringPeer;
                        if (curIsBroadcast) {
                            std::lock_guard<std::mutex> change(txMutex);
                            serverAddr.sin_addr = fromAddr.sin_addr;
                            discoveringPeer = false;
                            char ipStr[INET_ADDRSTRLEN];
                            inet_ntop(AF_INET, &serverAddr.sin_addr, ipStr, sizeof(ipStr));
                            LOGI("Received ACK from PC. Locked destination IP to unicast: %s", ipStr);
                        }
                        // FIX 2: connect() the UDP socket to the locked unicast
                        // peer so the hot path can use send() with a cached route.
                        // Only do this once per peer (and re-connect if the locked
                        // IP ever changes). Never connect() to a broadcast address.
                        {
                            uint32_t lockedDest = ntohl(serverAddr.sin_addr.s_addr);
                            bool lockedIsBroadcast = discoveringPeer;
                            bool peerChanged = (serverAddr.sin_addr.s_addr != connectedPeer.s_addr);
                            if (!lockedIsBroadcast && (!socketConnected || peerChanged)) {
                                std::lock_guard<std::mutex> change(txMutex);
                                if (connect(udpSocket, (struct sockaddr*)&serverAddr, sizeof(serverAddr)) == 0) {
                                    socketConnected = true;
                                    connectedPeer = serverAddr.sin_addr;
                                    char cIp[INET_ADDRSTRLEN];
                                    inet_ntop(AF_INET, &serverAddr.sin_addr, cIp, sizeof(cIp));
                                    LOGI("UDP socket connect()ed to peer %s — hot path now uses send().", cIp);
                                } else {
                                    // connect() failed: fall back to sendto() (leave
                                    // socketConnected false). Non-fatal, best-effort.
                                    LOGE("connect() to locked peer failed (errno %d); keeping sendto() path.", errno);
                                }
                            }
                        }
                        // Keep draining. This used to `break` after ONE ACK, so under
                        // sustained input the receive queue never emptied: each pass
                        // consumed a single ACK while more kept arriving. A backlog of
                        // N inflates the reported RTT by ~N x the 2ms poll and lags
                        // lastAckMonoNs (getMsSinceLastAck) by the same, which is the
                        // staleness the CONNECTED state and the transport coordinator's
                        // fallback both feed on. The loop still terminates correctly on
                        // `rec <= 0` above, and the lock-on/connect() work above is
                        // idempotent, so draining to the freshest ACK is safe.
                        continue;
                    }
                }
            }
        }

        // AOA RX: drain ACK / rumble from the accessory fd (raw USB bulk IN ← PC).
        // USB is point-to-point, so there's no source-address spoofing to guard
        // against and no broadcast lock-on / connect() — far simpler than UDP RX.
        if (accessoryMode && accessoryFd != -1) {
            uint8_t rxBuffer[64];
            while (true) {
                ssize_t rec = read(accessoryFd, rxBuffer, sizeof(rxBuffer));
                if (rec <= 0) break; // EAGAIN (empty) or fd closed
                // Rumble: "RMB" + largeMotor + smallMotor (5 bytes).
                if (rec >= 5 && rxBuffer[0] == 'R' && rxBuffer[1] == 'M' && rxBuffer[2] == 'B') {
                    onRumbleFrame(rxBuffer[3], rxBuffer[4]);
                    continue;
                }
                // ACK: "ACK" + 8-byte echoed send-timestamp → true round-trip latency.
                if (rec >= 3 && rxBuffer[0] == 'A' && rxBuffer[1] == 'C' && rxBuffer[2] == 'K') {
                    struct timespec ackNow;
                    clock_gettime(CLOCK_MONOTONIC, &ackNow);
                    uint64_t ackNs = (uint64_t)ackNow.tv_sec * 1000000000LL + ackNow.tv_nsec;
                    lastAckMonoNs.store(ackNs, std::memory_order_relaxed);
                    grxNoteAck(ackNs);
                    ackCount.fetch_add(1, std::memory_order_relaxed);
                    if (rec >= 11) {
                        uint64_t echoed = 0;
                        std::memcpy(&echoed, rxBuffer + 3, 8);
                        if (echoed != 0 && ackNs > echoed) {
                            float rttMs = (float)(ackNs - echoed) / 1000000.0f;
                            if (rttMs >= 0.0f && rttMs < 1000.0f) {
                                recordRttSample(rttMs);
#ifdef GAMEPAD_LINK_TEST
                                lt::noteRtt(rttMs);
#endif
                            }
                        }
                    }
                    continue;
                }
            }
        }

        // Exponential backoff recovery state (UDP only — AOA has no socket to recover).
        if (!accessoryMode && udpSocket == -1 && isRunning) {
            // No network at all: opening a socket always works then, and this ran about 500 times a second (battery, heat).
            // The first time goes on at once; then a pause that grows to 100 ms, until a frame gets out again.
            if (netPauseMs > 0) { struct timespec t = {0, netPauseMs * 1000000L}; nanosleep(&t, NULL); }
            netPauseMs = std::min(netPauseMs + 20, 100);
            int backoff = 50; // ms
            while (isRunning && udpSocket == -1) {
                int fresh = socket(AF_INET, SOCK_DGRAM, 0);
                if (fresh != -1) {
                    int flags = fcntl(fresh, F_GETFL, 0);
                    fcntl(fresh, F_SETFL, flags | O_NONBLOCK);
                    int broadcastEnable = 1;
                    setsockopt(fresh, SOL_SOCKET, SO_BROADCAST, &broadcastEnable, sizeof(broadcastEnable));
                    applyLowLatencyTos(fresh);
                    // FIX 2: a fresh socket is unconnected. Force re-discovery via
                    // sendto() until we re-lock + re-connect() to the unicast peer.
                    tx.lock();
                    udpSocket = fresh;
                    socketConnected = false;
                    connectedPeer.s_addr = 0;
                    tx.unlock();
                    LOGI("Socket successfully recovered.");
                    break;
                }
                LOGE("Socket recovery failed. Retrying in %d ms...", backoff);
                // Split ms into sec + nsec: tv_nsec must be < 1e9, and at the
                // 1000ms cap the old {0, backoff*1e6} hit exactly 1e9 → EINVAL →
                // nanosleep returned immediately → 100% CPU busy-spin.
                struct timespec backoffTime = {backoff / 1000, (long)(backoff % 1000) * 1000000L};
                nanosleep(&backoffTime, NULL);
                backoff = std::min(backoff * 2, 1000);
            }
        }

        // Event-driven wait: block until injectNativePayload signals new input
        // (payloadDirty) so a fresh touch is sent within microseconds instead of
        // waiting out a poll tick — or until RX_POLL_NS elapses so ACK/rumble keep
        // draining, redundancy resends fire ~2ms apart, and the ~30Hz keep-alive
        // still goes out when the pad is held steady. The predicate also guards
        // against lost wakeups (input that arrives between snapshot and wait).
        {
            std::unique_lock<std::mutex> lock(payloadMutex);
            if (!payloadDirty && isRunning) {
                payloadCv.wait_for(lock, std::chrono::nanoseconds(RX_POLL_NS),
                                   [] { return payloadDirty || !isRunning.load(); });
            }
        }
    }
    // GRX: the grxSeal / onGrxControl up-calls (grxEnv) JVM-attach THIS thread on
    // demand. A pthread that exits while still attached makes ART abort the process
    // ("native thread exited without detaching"), so detach before returning. Safe
    // whether or not we ever attached — GetEnv reports JNI_EDETACHED when we didn't,
    // and we skip the detach in that case.
    if (g_vm) {
        JNIEnv* je = nullptr;
        if (g_vm->GetEnv((void**)&je, JNI_VERSION_1_6) != JNI_EDETACHED)
            g_vm->DetachCurrentThread();
    }
    // Release the hint session with the thread that owns it. Leaving it open would
    // keep the governor honouring a deadline for a tid that no longer exists.
    adpf::stop();
    return nullptr;
}

// ==========================================
extern "C" JNIEXPORT void JNICALL
Java_com_gamepad_client_MainActivity_injectNativePayload(JNIEnv* env, jobject thiz, jbyteArray data) {
    // Choke point of the streaming gate: while streaming is off, EVERY payload
    // source (JS heartbeat, touch, gyro) is dropped here, so nothing can
    // overwrite the neutral latched by setInputStreamingNative.
    if (!inputStreaming.load(std::memory_order_relaxed)) return;
#ifdef GAMEPAD_TEST_PATTERN
    if (g_testPattern.load(std::memory_order_relaxed)) return;  // the test pattern owns the payload
#endif
    jsize len = env->GetArrayLength(data);
    if (len == sizeof(GamepadPayload)) {
        // FIX 5: single-copy JNI. GetByteArrayRegion copies the 20 bytes straight
        // into currentPayload (no Get/Release pin pair, no intermediate buffer +
        // extra memcpy). Done under payloadMutex so it can't tear against the TX
        // thread's read. The 20-byte length guard above is preserved.
        {
            std::lock_guard<std::mutex> lock(payloadMutex);
            if (!inputStreaming.load(std::memory_order_relaxed)) return;   // switched off just now: neutral stays
            env->GetByteArrayRegion(data, 0, sizeof(GamepadPayload), reinterpret_cast<jbyte*>(&currentPayload));
            notePressesLocked();
            payloadDirty = true;
        }
        // A touch goes out from this very thread (2026-12-23): waking the send thread for it cost 0.2 ms as a rule, but
        // 2-6 ms now and then. If that thread is at work right now it sends this input itself, straight after what it is
        // doing. Not on the USB accessory, whose write can wait for the PC.
        // Notify after releasing the lock so the woken thread doesn't immediately block on a mutex we still hold.
        if (sendsItself && !accessoryMode && txMutex.try_lock()) {
            if (isRunning) sendFrameLocked(false);
            txMutex.unlock();
        } else {
            payloadCv.notify_one();
        }
    }
}

// Called by the thread that brings the pad's touches. From now on it sends them itself (see injectNativePayload) and runs
// only on the phone's fast cores: Android keeps the main thread there by itself, but put this one on the slow cores, where
// waking up alone took 1-3 ms. No heat: the thread only runs while a finger does something.
// A phone with only one or two fast cores is left alone: the page is drawn on those, and a touch would wait behind it.
// Returns how many cores it may use, 0 = left alone.
extern "C" JNIEXPORT jint JNICALL
Java_com_gamepad_client_MainActivity_fastTouchThreadNative(JNIEnv*, jobject) {
    sendsItself = true;
    int n = (int)sysconf(_SC_NPROCESSORS_CONF);
    if (n < 2 || n > 64) return 0;
    long power[64] = {0}, best = 0;
    for (int i = 0; i < n; i++) {
        for (const char* what : {"cpu_capacity", "cpufreq/cpuinfo_max_freq"}) {
            char path[96], text[24] = {0};
            snprintf(path, sizeof(path), "/sys/devices/system/cpu/cpu%d/%s", i, what);
            int fd = open(path, O_RDONLY | O_CLOEXEC);
            if (fd < 0) continue;
            ssize_t got = read(fd, text, sizeof(text) - 1);
            close(fd);
            if (got > 0) power[i] = atol(text);
            if (power[i] > 0) break;
        }
        best = std::max(best, power[i]);
    }
    if (best <= 0) return 0;
    cpu_set_t cores; CPU_ZERO(&cores);
    int k = 0;
    for (int i = 0; i < n; i++) if (power[i] * 2 >= best) { CPU_SET(i, &cores); k++; }
    return k >= 3 && sched_setaffinity(0, sizeof(cores), &cores) == 0 ? k : 0;
}

extern "C" JNIEXPORT void JNICALL
Java_com_gamepad_client_MainActivity_setInputStreamingNative(JNIEnv*, jobject, jboolean on) {
    bool was = inputStreaming.exchange(on != JNI_FALSE, std::memory_order_relaxed);
    if (was && on == JNI_FALSE) {
        // Turning OFF: latch neutral and push it out NOW, so the PC's pad drops
        // to rest within one poll instead of holding the last real input until
        // its own 0.5s anti-stuck kicks in. Same locking discipline as
        // injectNativePayload; timestamp/auth are stamped by the TX thread.
        {
            std::lock_guard<std::mutex> lock(payloadMutex);
            currentPayload.buttons = 0;
            currentPayload.leftTrigger = 0;  currentPayload.rightTrigger = 0;
            currentPayload.leftStickX = 128; currentPayload.leftStickY = 128;
            currentPayload.rightStickX = 128; currentPayload.rightStickY = 128;
            // Leaving the controller must release at once, not after a hold.
            clearPressesLocked();
            payloadDirty = true;
        }
        payloadCv.notify_one();
        LOGI("input streaming OFF — payload latched neutral (keep-alive continues)");
    } else if (!was && on != JNI_FALSE) {
        LOGI("input streaming ON");
    }
}

// ==========================================
// 4. JNI LIFECYCLE HOOKS
// ==========================================

// GRX down-calls (Kotlin -> C++). Inert until grxReady is set by the wiring.
extern "C" JNIEXPORT void JNICALL
Java_com_gamepad_client_MainActivity_nativeGrxSendRaw(JNIEnv* env, jobject, jbyteArray data) {
    if (udpSocket < 0) return;                 // send handshake bytes on the engine's socket
    jsize n = env->GetArrayLength(data);
    jbyte* b = env->GetByteArrayElements(data, nullptr);
    if (b) {
        // Mirror the hot path: send() once connect()ed, else sendto(serverAddr) so the
        // handshake still goes out during discovery (before the unicast peer is locked).
        if (socketConnected) {
            send(udpSocket, b, (size_t)n, MSG_DONTWAIT);
        } else {
            sendto(udpSocket, b, (size_t)n, MSG_DONTWAIT,
                   (struct sockaddr*)&serverAddr, sizeof(serverAddr));
            if (discoveringPeer && homePeer != 0 && homePeer != serverAddr.sin_addr.s_addr) {
                struct sockaddr_in home = serverAddr;   // same as the hot path: also the paired PC
                home.sin_addr.s_addr = homePeer;
                sendto(udpSocket, b, (size_t)n, MSG_DONTWAIT, (struct sockaddr*)&home, sizeof(home));
            }
        }
        env->ReleaseByteArrayElements(data, b, JNI_ABORT);
    }
}
extern "C" JNIEXPORT void JNICALL
Java_com_gamepad_client_MainActivity_nativeSetGrxReady(JNIEnv*, jobject, jboolean ready) {
    if (ready == JNI_TRUE && grxGaveUp.load()) return;   // this session already fell back to cleartext
    grxReady.store(ready == JNI_TRUE);
}

extern "C" JNIEXPORT void JNICALL
Java_com_gamepad_client_MainActivity_initNetworkNative(JNIEnv* env, jobject thiz, jstring ipStr, jint port, jstring keyStr) {
    // Re-init guard: starting while already running would leak the previous
    // udpSocket and orphan the old 1000Hz thread (its handle gets overwritten).
    // Callers are supposed to stopNetworkNative() first; enforce it here.
    if (isRunning) {
        LOGE("initNetworkNative called while engine already running — ignoring (stop first).");
        return;
    }
    cacheUpcalls(env, thiz);
    const char* ip = env->GetStringUTFChars(ipStr, 0);
    const char* key = env->GetStringUTFChars(keyStr, 0);
    if (ip == nullptr || key == nullptr) {
        if (ip != nullptr) env->ReleaseStringUTFChars(ipStr, ip);
        if (key != nullptr) env->ReleaseStringUTFChars(keyStr, key);
        return;
    }

    // Parse security hash
    expectedHash = (uint32_t)strtoul(key, NULL, 16);

    // Setup UDP Socket
    udpSocket = socket(AF_INET, SOCK_DGRAM, 0);
    if (udpSocket != -1) {
        int flags = fcntl(udpSocket, F_GETFL, 0);
        fcntl(udpSocket, F_SETFL, flags | O_NONBLOCK);
        int broadcastEnable = 1;
        setsockopt(udpSocket, SOL_SOCKET, SO_BROADCAST, &broadcastEnable, sizeof(broadcastEnable));
        applyLowLatencyTos(udpSocket);
    }
    // FIX 2: start unconnected — the hot path uses sendto() during broadcast
    // discovery and only switches to send() after we connect() to the locked peer.
    socketConnected = false;
    connectedPeer.s_addr = 0;
    memset(&serverAddr, 0, sizeof(serverAddr));
    serverAddr.sin_family = AF_INET;
    serverAddr.sin_port = htons(port);
    inet_pton(AF_INET, ip, &serverAddr.sin_addr);
    discoveringPeer = std::strcmp(key, "usb") == 0;
    discoveryBroadcast = discoveringPeer ? serverAddr.sin_addr.s_addr : htonl(INADDR_BROADCAST);
    homePeer = discoveringPeer ? 0 : serverAddr.sin_addr.s_addr;

    env->ReleaseStringUTFChars(ipStr, ip);
    env->ReleaseStringUTFChars(keyStr, key);

    // Pre-allocate neutral controller state. Hold payloadMutex: the WebView's
    // JS bridge thread can call injectNativePayload concurrently during a
    // reconnect, and these writes must not tear against its memcpy.
    {
        std::lock_guard<std::mutex> lock(payloadMutex);
        // Center = 128 (matches App.tsx 128+norm*127 and server.py (b-128)/127).
        currentPayload.leftStickX = 128;  currentPayload.leftStickY = 128;
        currentPayload.rightStickX = 128; currentPayload.rightStickY = 128;
        clearPressesLocked();
    }

    // Start Tx Thread
    packetCount = 0;
    ackCount = 0;
    sendFailureCount = 0;
    txRateHzAtomic.store(0.0f, std::memory_order_relaxed);
    lastAckMonoNs.store(0, std::memory_order_relaxed);   // reset link-alive state
    {
        // Open the first peer-recovery window (see PEER_SILENT_NS).
        struct timespec ts;
        clock_gettime(CLOCK_MONOTONIC, &ts);
        discoveryEpochNs.store((uint64_t)ts.tv_sec * 1000000000ULL + ts.tv_nsec,
                               std::memory_order_relaxed);
    }
    latencyMsAtomic.store(0.0f, std::memory_order_relaxed);
    lastRttMsAtomic.store(0.0f, std::memory_order_relaxed);
    rttJitterMsAtomic.store(0.0f, std::memory_order_relaxed);
    rumbleLeft = rumbleRight = 0;       // clear stale motor state
    resetSendState();
    isRunning = true;
    pthread_create(&txThread, nullptr, txThreadLoop, nullptr);
    LOGI("Native UDP Engine Initialized and Tx Thread started.");
}

extern "C" JNIEXPORT void JNICALL
Java_com_gamepad_client_MainActivity_stopNetworkNative(JNIEnv* env, jobject thiz) {
    if (isRunning) {
        isRunning = false;
        payloadCv.notify_all(); // wake the TX thread out of its wait so it exits promptly
        pthread_join(txThread, nullptr);
    }
    // NOTE: no "BYE" packet on purpose. A cleartext, unauthenticated teardown
    // packet lets any LAN host spoof our source IP and kill the session (even a
    // GRX-encrypted one) with 3 bytes. The server's idle watchdog cleans up the
    // pad within ~3s anyway — that latency is the price of not shipping a
    // remote kill-switch.
    // The send thread is gone; a touch may still be sending its own frame. Wait for it before anything is closed.
    std::lock_guard<std::mutex> tx(txMutex);
    if (udpSocket != -1) {
        close(udpSocket);
        udpSocket = -1;
    }
    if (accessoryFd != -1) {
        // We took fd ownership via ParcelFileDescriptor.detachFd() on the Kotlin
        // side, so we are responsible for closing it.
        close(accessoryFd);
        accessoryFd = -1;
    }
    accessoryMode = false;
    if (g_activity) { env->DeleteGlobalRef(g_activity); g_activity = nullptr; }
    g_mid_seal = nullptr; g_mid_ctrl = nullptr; g_mid_rumble = nullptr;
    // FIX 2: clear connected-socket state so the next init starts fresh.
    socketConnected = false;
    connectedPeer.s_addr = 0;
    // Clear the GRX latch with the rest of the session state. Kotlin only ever calls
    // nativeSetGrxReady(true) — there is no false call site — so without this the flag
    // survived for the whole process once any GRX session had established. A later
    // reconnect to a non-GRX server, or a USB attach, then sealed every frame into a
    // buffer nothing reads. The next session sets it true again when it establishes.
    // Re-init requires a stop first (both init entry points enforce it), so resetting
    // here covers every transport transition.
    grxReady.store(false);
    grxResetWatchdog();
    LOGI("Native Engine Stopped.");
}

// Start the engine on the AOA direct-USB transport. `fd` is the raw file descriptor
// from UsbManager.openAccessory(...).detachFd() — ownership transfers to native.
extern "C" JNIEXPORT void JNICALL
Java_com_gamepad_client_MainActivity_initAccessoryNative(JNIEnv* env, jobject thiz, jint fd) {
    // Re-init guard (same contract as initNetworkNative): stop first.
    if (isRunning) {
        LOGE("initAccessoryNative called while engine already running — ignoring (stop first).");
        return;
    }
    if (fd < 0) {
        LOGE("initAccessoryNative: invalid fd %d", (int)fd);
        return;
    }
    accessoryFd = (int)fd;
    cacheUpcalls(env, thiz);
    // Belt-and-braces with the reset in stopNetworkNative: the AOA transport is never
    // GRX (the server's AOA path speaks raw 20-byte frames), and Kotlin drops its GrxClient
    // on USB attach, so the latch must not arrive here still set from a prior Wi-Fi session.
    grxReady.store(false);
    // Non-blocking so the TX thread's RX drain never blocks on read().
    int aflags = fcntl(accessoryFd, F_GETFL, 0);
    if (aflags != -1) fcntl(accessoryFd, F_SETFL, aflags | O_NONBLOCK);
    accessoryMode = true;
    udpSocket = -1;              // AOA path uses no UDP socket
    socketConnected = false;
    connectedPeer.s_addr = 0;
    expectedHash = 0;           // USB transport: authToken unused by the server's AOA loop

    // Neutral controller state (same as the UDP init), guarded against the JS
    // bridge thread's concurrent injectNativePayload. Center = 128 (matches
    // App.tsx and server.py).
    {
        std::lock_guard<std::mutex> lock(payloadMutex);
        currentPayload.leftStickX = 128;  currentPayload.leftStickY = 128;
        currentPayload.rightStickX = 128; currentPayload.rightStickY = 128;
        clearPressesLocked();
    }

    packetCount = 0;
    ackCount = 0;
    sendFailureCount = 0;
    txRateHzAtomic.store(0.0f, std::memory_order_relaxed);
    lastAckMonoNs.store(0, std::memory_order_relaxed);
    latencyMsAtomic.store(0.0f, std::memory_order_relaxed);
    lastRttMsAtomic.store(0.0f, std::memory_order_relaxed);
    rttJitterMsAtomic.store(0.0f, std::memory_order_relaxed);
    rumbleLeft = rumbleRight = 0;
    resetSendState();
    isRunning = true;
    pthread_create(&txThread, nullptr, txThreadLoop, nullptr);
    LOGI("Native AOA Accessory Engine initialized (fd=%d) and Tx Thread started.", accessoryFd);
}

extern "C" JNIEXPORT void JNICALL
Java_com_gamepad_client_MainActivity_initGameplaySurface(JNIEnv* env, jobject thiz, jobject surface, jint width, jint height) {
    (void)env; (void)thiz; (void)surface;
    screenWidthFloat = (float)width;
    screenHeightFloat = (float)height;
    LOGI("Surface dimensions locked at %f x %f", screenWidthFloat, screenHeightFloat);
}

extern "C" JNIEXPORT void JNICALL
Java_com_gamepad_client_MainActivity_destroyGameplaySurface(JNIEnv* env, jobject thiz) {
    (void)env; (void)thiz;
    LOGI("Surface destroyed.");
}

extern "C" JNIEXPORT jlong JNICALL
Java_com_gamepad_client_MainActivity_getNativePacketCount(JNIEnv* env, jobject thiz) {
    return (jlong)packetCount.load();
}

// Real measured round-trip latency in milliseconds (0 if no ACK yet).
extern "C" JNIEXPORT jfloat JNICALL
Java_com_gamepad_client_MainActivity_getNativeLatencyMs(JNIEnv* env, jobject thiz) {
    return (jfloat)latencyMsAtomic.load(std::memory_order_relaxed);
}

// Most recent ACK RTT, as distinct from the smoothed latency shown in the HUD.
extern "C" JNIEXPORT jfloat JNICALL
Java_com_gamepad_client_MainActivity_getNativeLastRttMs(JNIEnv* env, jobject thiz) {
    return (jfloat)lastRttMsAtomic.load(std::memory_order_relaxed);
}

// EWMA of consecutive RTT differences. This is a stability signal, not loss.
extern "C" JNIEXPORT jfloat JNICALL
Java_com_gamepad_client_MainActivity_getNativeRttJitterMs(JNIEnv* env, jobject thiz) {
    return (jfloat)rttJitterMsAtomic.load(std::memory_order_relaxed);
}

extern "C" JNIEXPORT jfloat JNICALL
Java_com_gamepad_client_MainActivity_getNativePacketRateHz(JNIEnv* env, jobject thiz) {
    return (jfloat)txRateHzAtomic.load(std::memory_order_relaxed);
}

extern "C" JNIEXPORT jlong JNICALL
Java_com_gamepad_client_MainActivity_getNativeAckCount(JNIEnv* env, jobject thiz) {
    return (jlong)ackCount.load(std::memory_order_relaxed);
}

extern "C" JNIEXPORT jlong JNICALL
Java_com_gamepad_client_MainActivity_getNativeSendFailureCount(JNIEnv* env, jobject thiz) {
    return (jlong)sendFailureCount.load(std::memory_order_relaxed);
}

// Milliseconds since the last ACK from the PC, or -1 if no ACK ever received.
// The UI treats the link as CONNECTED only when this is small (PC responding).
extern "C" JNIEXPORT jlong JNICALL
Java_com_gamepad_client_MainActivity_getMsSinceLastAck(JNIEnv* env, jobject thiz) {
    uint64_t last = lastAckMonoNs.load(std::memory_order_relaxed);
    if (last == 0) return (jlong)-1;
    struct timespec now;
    clock_gettime(CLOCK_MONOTONIC, &now);
    uint64_t nowNs = (uint64_t)now.tv_sec * 1000000000LL + now.tv_nsec;
    if (nowNs <= last) return 0;
    return (jlong)((nowNs - last) / 1000000ULL);
}

