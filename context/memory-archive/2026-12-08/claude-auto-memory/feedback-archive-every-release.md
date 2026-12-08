---
name: feedback-archive-every-release
description: "Archive every real (Play-submitted) release with tools/archive-release.py — dated folder, minimal files, git tags, RELEASES.md row"
metadata:
  node_type: memory
  type: feedback
  originSessionId: d3df3443-14c6-4f3f-a9d7-74989f864024
  modified: 2026-11-18T17:05:34.953Z
---

Owner, 2026-11-18: "whenever you build a version (not a test version) and submitted to google play, copy the build
files somewhere as a version… clear name with date, version number… minimum files… so we can replicate that version
… revert to previous version whenever needed."

**Why:** he wants any shipped version findable, reinstallable and rebuildable; D: has no backup.
**How to apply:** right after building a Play release, run `python projects/gamepados/tools/archive-release.py
<version> <code> --status "..."` (CLAUDE.md rule 10). It makes `releases/<date>_GamepadOS-<v>_code<c>/` (AAB, Play
mapping, website + Uptodown APKs, RELEASE.md, SHA256SUMS.txt), tags HP `gamepados-v<v>-code<c>` and website
`app-v<v>-code<c>`, appends to `projects/gamepados/RELEASES.md`. Never for test builds. Update the status in
RELEASES.md + RELEASE.md after Play's decision. Tell him to push with tags and attach the files to a GitHub Release
on the tag. Reverting on Play needs a rebuild with a higher version code. First archived: 2.1.0 (73).
Related: [[gamepados-release-signing-2026-11-04]].
