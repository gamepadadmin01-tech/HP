// Link test (owner, 2026-12-21: "can we have a testing environment rather than me testing by playing F1
// everytime"). TEST BUILDS ONLY: compiled in with -DGAMEPAD_LINK_TEST (gradle -PlinkTest=1); release builds
// never contain it.
//
// The phone plays by itself through the REAL send path: a scripted F1-like pattern (throttle held, left stick
// swept like gyro steering every 4 ms, a Y tap every 500 ms, then a fully idle stretch where Wi-Fi radios
// doze). It cycles through "variants" of the send policy, so one run compares them on the same air:
//   adaptive       shipped: 8 ms keep-alive while held + 250 ms tail, 33 ms idle, 1 copy per change (since code 79)
//   adaptive-red3  adaptive with the old 3 copies per change
//   adaptive-ack30 / -ack10  phone sends exactly like adaptive; the PC answers at most every 33 / 100 ms instead of
//                  every frame (PC side, chosen by the label). Read taps and piles; ack>N and RTT counts are not comparable
//   steady8        8 ms keep-alive always
//   adaptive-red1  adaptive, but 1 copy per change (no back-to-back resends)
//   adaptive-red2  adaptive, but 2 copies per change
// Bookkeeping goes to the PC as a separate cleartext 0xE8 control message (contract agreed with the PC server
// session 2026-12-21); the PC writes its own report and never presses anything in Windows during a test.
//
// Start: push a file  /sdcard/Android/data/com.gamepad.client/files/linktest.cmd  containing
//          "<slot seconds> <rounds> <variant,variant,...>"   e.g.  "90 3 adaptive,steady8,adaptive-red1"
//        while the app is connected. Stop early: create  linktest.stop  in the same folder.
// Result: linktest-<id>.txt in the same folder (RTT from ACKs, ACK silences, frames, taps, per variant).
#pragma once
#ifdef GAMEPAD_LINK_TEST

#include <stdio.h>
#include <sys/stat.h>

namespace lt {

static const char* DIR = "/sdcard/Android/data/com.gamepad.client/files/";
enum Variant : uint8_t { ADAPTIVE = 0, STEADY8 = 1, ADAPTIVE_RED1 = 2, ADAPTIVE_RED2 = 3, ADAPTIVE_RED3 = 4,
                         ADAPTIVE_ACK30 = 5, ADAPTIVE_ACK10 = 6, VARIANT_COUNT = 7 };
static const char* NAMES[VARIANT_COUNT] = { "adaptive", "steady8", "adaptive-red1", "adaptive-red2", "adaptive-red3",
                                            "adaptive-ack30", "adaptive-ack10" };
static const uint64_t CYCLE_NS = 40000000000ULL;  // 25 s driving + 15 s idle
static const uint64_t DRIVE_NS = 25000000000ULL;

struct Stats {
    std::atomic<uint32_t> rtt[501];        // 1 ms buckets 0..499, [500] = 500 ms or more
    std::atomic<uint32_t> rttCount;
    std::atomic<uint32_t> ackGap100, ackGap250, ackGap500, ackGapMaxMs;
    std::atomic<uint32_t> frames, taps;
    std::atomic<uint64_t> activeNs;
};
static Stats g_stats[VARIANT_COUNT];

static std::atomic<bool>    g_active(false);
static std::atomic<uint8_t> g_variant(ADAPTIVE);
static std::atomic<uint64_t> g_lastAckNs(0);
static std::atomic<uint32_t> g_pcRx(0);
static std::atomic<uint32_t> g_replies(0);

// TX-thread-only state.
static uint32_t g_id = 0;
static uint8_t  g_order[16]; static int g_orderLen = 0;
static uint64_t g_slotNs = 90000000000ULL; static int g_rounds = 3;
static uint64_t g_startNs = 0, g_slotStartNs = 0, g_lastStatsNs = 0, g_lastPollNs = 0, g_lastApplyNs = 0;
static int g_slotIndex = 0;
static uint32_t g_sentTotal = 0, g_tapsTotal = 0;
static bool g_tapDown = false;

static inline bool active() { return g_active.load(std::memory_order_relaxed); }
static inline uint8_t variant() { return g_variant.load(std::memory_order_relaxed); }
static inline int redundancy(int shipped) {
    if (!active()) return shipped;
    return variant() == ADAPTIVE_RED1 ? 1 : variant() == ADAPTIVE_RED2 ? 2 : variant() == ADAPTIVE_RED3 ? 3 : shipped;
}
static inline bool steady() { return active() && variant() == STEADY8; }

// RX thread: an ACK arrived (and its RTT, if it carried one).
static inline void noteAck(uint64_t ackNs) {
    if (!active()) return;
    uint64_t prev = g_lastAckNs.exchange(ackNs, std::memory_order_relaxed);
    if (prev == 0 || ackNs <= prev) return;
    uint32_t gapMs = (uint32_t)((ackNs - prev) / 1000000ULL);
    Stats& s = g_stats[variant()];
    if (gapMs >= 100) s.ackGap100.fetch_add(1, std::memory_order_relaxed);
    if (gapMs >= 250) s.ackGap250.fetch_add(1, std::memory_order_relaxed);
    if (gapMs >= 500) s.ackGap500.fetch_add(1, std::memory_order_relaxed);
    uint32_t m = s.ackGapMaxMs.load(std::memory_order_relaxed);
    while (gapMs > m && !s.ackGapMaxMs.compare_exchange_weak(m, gapMs, std::memory_order_relaxed)) {}
}
static inline void noteRtt(float ms) {
    if (!active() || ms < 0) return;
    Stats& s = g_stats[variant()];
    int b = ms >= 500.0f ? 500 : (int)ms;
    s.rtt[b].fetch_add(1, std::memory_order_relaxed);
    s.rttCount.fetch_add(1, std::memory_order_relaxed);
}
// RX thread: 0xE9 | cmd | test_id u32 | rx_frames u32
static inline bool noteReply(const char* b, ssize_t n) {
    if (n < 1 || (uint8_t)b[0] != 0xE9) return false;
    if (n >= 10) {
        uint32_t id, rx; memcpy(&id, b + 2, 4); memcpy(&rx, b + 6, 4);
        if (id == g_id) { g_pcRx.store(rx, std::memory_order_relaxed); g_replies.fetch_add(1, std::memory_order_relaxed); }
    }
    return true;
}

// TX thread, after a frame really went out.
static inline void noteSent() {
    if (!active()) return;
    g_sentTotal++;
    g_stats[variant()].frames.fetch_add(1, std::memory_order_relaxed);
}

static void sendCtl(uint8_t cmd, bool connected, uint32_t auth) {
    if (udpSocket < 0 || accessoryMode || discoveringPeer) return;
    uint8_t m[64]; int n = 0;
    const char* label = NAMES[variant()];
    uint8_t len = (uint8_t)std::min<size_t>(strlen(label), 32);
    m[n++] = 0xE8; m[n++] = 1; m[n++] = cmd;
    memcpy(m + n, &auth, 4); n += 4;
    memcpy(m + n, &g_id, 4); n += 4;
    m[n++] = variant();
    memcpy(m + n, &g_sentTotal, 4); n += 4;
    memcpy(m + n, &g_tapsTotal, 4); n += 4;
    m[n++] = len; memcpy(m + n, label, len); n += len;
    if (connected) send(udpSocket, m, n, MSG_DONTWAIT);
    else sendto(udpSocket, m, n, MSG_DONTWAIT, (struct sockaddr*)&serverAddr, sizeof(serverAddr));
}

static void writeResult(uint64_t nowNs) {
    char path[160]; snprintf(path, sizeof(path), "%slinktest-%u.txt", DIR, g_id);
    FILE* f = fopen(path, "w");
    if (!f) return;
    fprintf(f, "GamepadOS link test %u  (phone side)  ran %.1f min, %d rounds of %llu s per variant\n",
            g_id, (nowNs - g_startNs) / 6e10, g_rounds, (unsigned long long)(g_slotNs / 1000000000ULL));
    fprintf(f, "PC acknowledged control messages: %u; PC says it received %u of %u frames sent (whole test)\n\n",
            g_replies.load(), g_pcRx.load(), g_sentTotal);
    fprintf(f, "%-14s %7s %9s %7s %7s %7s %7s %8s %8s %8s %8s\n", "variant", "minutes", "frames/s", "taps",
            "rtt p50", "rtt p95", "rtt max", "ack>100", "ack>250", "ack>500", "ackmax");
    for (int v = 0; v < VARIANT_COUNT; v++) {
        Stats& s = g_stats[v];
        uint64_t act = s.activeNs.load();
        if (act == 0) continue;
        uint32_t cnt = s.rttCount.load(), acc = 0; int p50 = -1, p95 = -1, mx = 0;
        for (int b = 0; b <= 500; b++) {
            uint32_t c = s.rtt[b].load(); if (!c) continue;
            acc += c; mx = b;
            if (p50 < 0 && acc * 2 >= cnt) p50 = b;
            if (p95 < 0 && acc * 100 >= cnt * 95ULL) p95 = b;
        }
        fprintf(f, "%-14s %7.1f %9.1f %7u %6dms %6dms %5d%sms %8u %8u %8u %6ums\n", NAMES[v], act / 6e10,
                s.frames.load() / (act / 1e9), s.taps.load(), p50, p95, mx, mx >= 500 ? "+" : "",
                s.ackGap100.load(), s.ackGap250.load(), s.ackGap500.load(), s.ackGapMaxMs.load());
    }
    fprintf(f, "\nrtt = phone send -> PC ACK back (true round trip). ack>N = times the PC's ACKs went silent for N ms+.\n");
    fclose(f);
}

static void finish(uint64_t nowNs, bool connected, uint32_t auth) {
    if (g_slotStartNs) g_stats[variant()].activeNs.fetch_add(nowNs - g_slotStartNs);
    for (int i = 0; i < 3; i++) sendCtl(4, connected, auth);
    writeResult(nowNs);
    g_active.store(false);
    LOGI("link test %u finished", g_id);
}

// TX thread, once per loop, BEFORE the input snapshot (payloadMutex held): start/stop/switch and the script.
static void tickLocked(uint64_t nowNs, bool connected, uint32_t auth) {
    if (nowNs - g_lastPollNs >= 1000000000ULL) {
        g_lastPollNs = nowNs;
        char path[160];
        if (!active()) {
            snprintf(path, sizeof(path), "%slinktest.cmd", DIR);
            FILE* f = fopen(path, "r");
            if (f && !discoveringPeer && !accessoryMode) {
                char vars[200] = {0}; unsigned slot = 90; int rounds = 3;
                if (fscanf(f, "%u %d %199s", &slot, &rounds, vars) < 2) vars[0] = 0;
                fclose(f); remove(path);
                g_orderLen = 0;
                char* save = nullptr;
                for (char* t = strtok_r(vars, ",", &save); t && g_orderLen < 16; t = strtok_r(nullptr, ",", &save))
                    for (int v = 0; v < VARIANT_COUNT; v++) if (!strcmp(t, NAMES[v])) g_order[g_orderLen++] = (uint8_t)v;
                if (g_orderLen == 0) { for (int v = 0; v < VARIANT_COUNT; v++) g_order[g_orderLen++] = (uint8_t)v; }
                for (auto& s : g_stats) {
                    for (auto& b : s.rtt) b.store(0);
                    s.rttCount = 0; s.ackGap100 = 0; s.ackGap250 = 0; s.ackGap500 = 0; s.ackGapMaxMs = 0;
                    s.frames = 0; s.taps = 0; s.activeNs = 0;
                }
                g_slotNs = (uint64_t)std::max(10u, slot) * 1000000000ULL;
                g_rounds = std::max(1, rounds);
                g_id = (uint32_t)(time(nullptr) & 0x7FFFFFFF);
                g_sentTotal = 0; g_tapsTotal = 0; g_pcRx = 0; g_replies = 0; g_lastAckNs = 0;
                g_startNs = g_slotStartNs = nowNs; g_slotIndex = 0; g_tapDown = false;
                g_variant.store(g_order[0]);
                g_active.store(true);
                for (int i = 0; i < 3; i++) sendCtl(1, connected, auth);
                sendCtl(2, connected, auth);
                LOGI("link test %u started: %d variants x %d rounds, %u s each", g_id, g_orderLen, g_rounds, slot);
            } else if (f) { fclose(f); }
        } else {
            snprintf(path, sizeof(path), "%slinktest.stop", DIR);
            struct stat st;
            if (stat(path, &st) == 0) { remove(path); finish(nowNs, connected, auth); }
        }
    }
    if (!active()) return;

    if (nowNs - g_slotStartNs >= g_slotNs) {             // next variant
        g_stats[variant()].activeNs.fetch_add(nowNs - g_slotStartNs);
        g_slotIndex++;
        if (g_slotIndex >= g_orderLen * g_rounds) {
            currentPayload.buttons = 0; currentPayload.leftTrigger = 0; currentPayload.rightTrigger = 0;
            currentPayload.leftStickX = currentPayload.leftStickY = 128;
            currentPayload.rightStickX = currentPayload.rightStickY = 128;
            payloadDirty = true;
            g_slotStartNs = 0;
            finish(nowNs, connected, auth);
            return;
        }
        g_variant.store(g_order[g_slotIndex % g_orderLen]);
        g_slotStartNs = nowNs;
        sendCtl(2, connected, auth);
    }
    if (nowNs - g_lastStatsNs >= 1000000000ULL) { g_lastStatsNs = nowNs; sendCtl(3, connected, auth); }

    // The script, refreshed every 4 ms like gyro steering.
    if (nowNs - g_lastApplyNs < 4000000ULL) return;
    g_lastApplyNs = nowNs;
    uint64_t inCycle = (nowNs - g_startNs) % CYCLE_NS;
    if (inCycle < DRIVE_NS) {
        double phase = 6.283185307179586 * (double)(inCycle % 4000000000ULL) / 4000000000.0;
        bool tap = (inCycle % 500000000ULL) < 50000000ULL;
        if (tap && !g_tapDown) { g_tapsTotal++; g_stats[variant()].taps.fetch_add(1); }
        g_tapDown = tap;
        // Tap = Y (bit 3, agreed with the PC; the PC never writes the pad during a test). Not bit 15: that is the
        // phone's fine-stick flag and would make ordinary frames look like taps.
        currentPayload.buttons = tap ? 0x0008 : 0;
        currentPayload.rightTrigger = 200;
        currentPayload.leftTrigger = 0;
        currentPayload.leftStickX = (uint8_t)(128.0 + 90.0 * __builtin_sin(phase));
        currentPayload.leftStickY = 128;
        currentPayload.rightStickX = currentPayload.rightStickY = 128;
    } else {
        g_tapDown = false;
        currentPayload.buttons = 0; currentPayload.leftTrigger = 0; currentPayload.rightTrigger = 0;
        currentPayload.leftStickX = currentPayload.leftStickY = 128;
        currentPayload.rightStickX = currentPayload.rightStickY = 128;
    }
    notePressesLocked();
    payloadDirty = true;
}

}  // namespace lt
#endif  // GAMEPAD_LINK_TEST
