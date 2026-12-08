---
name: feedback-tooling-current
description: "Akhil wants tools and dependencies kept on current versions — but major upgrades go deliberately, with a full build and a phone test"
metadata:
  type: feedback
  updated: 2026-12-08
---

Owner (2026-07-12): keep tooling current across web, backend, PC server and especially Android; no needlessly old
versions.

**How to apply:** patch/minor updates freely. Major jumps (Kotlin, AGP/Gradle, React, Express, Rust edition) on purpose,
with a full build and an on-phone test, because this is a shipping app. The exact current toolchain (AGP 9.5.0,
Gradle 9.8.2, JDK 17 paths) is in CLAUDE.md "Build" — check there, not here; older notes naming Gradle 8.x or 9.6.1 are
history.
