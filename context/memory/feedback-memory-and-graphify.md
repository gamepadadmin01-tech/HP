---
name: feedback-memory-and-graphify
description: "HOW MEMORY WORKS NOW (owner, 2026-12-08): one memory store in D:\\AKHIL\\HP\\context\\memory, a graphify knowledge graph over it; read from the graph first, and after every piece of work update the memory files AND the graph"
metadata:
  type: feedback
  updated: 2026-12-08
---

Owner, 2026-12-08: "I am seeing several inconsistencies in your memory, you are not storing in a good way… use
graphify, update it every time you do some work, also every time you retrieve information get it from graphify — let's
make this very clear."

**What was wrong:** two separate stores had drifted apart — `C:\Users\akhil\.claude\projects\D--AKHIL-HP\memory\`
(newer, Oct–Dec) and `D:\AKHIL\HP\context\memory\` (August, stale). They contradicted each other (e.g. "never push" vs
"Claude pushes HP"; Gradle 9.6.1 vs 9.8.2; "1.4.10 is the last build" while 2.1.3 exists). Old notes were appended to,
never corrected.

**The setup since 2026-12-08:**
- **One store:** `D:\AKHIL\HP\context\memory\` (in git, pushed). The C: memory folder is an NTFS junction pointing to
  it, so both paths are the same files. The old files are kept in `context/memory-archive/2026-12-08/`.
- **One graph:** graphify output in `D:\AKHIL\HP\context\graphify-out\` (graph.json, GRAPH_REPORT.md, graph.html),
  built from `context/memory`. The graphify Python is `C:\Users\akhil\AppData\Local\Graphify\venv\Scripts\python.exe`
  (CLI `graphify`, v0.9.127). graphify keeps its per-file extraction cache in `context/memory/graphify-out/cache/` (by
  design, next to the scanned files) — it makes updates cheap; don't delete it.

**Cost matters (owner, same day: "our goal is to burn less credits").** Measured: the first full graph build cost
~378k tokens (3 subagents); a 3-file update through a subagent cost ~98k. So:

**How to apply — every session:**
1. **Retrieve:** the auto-loaded MEMORY.md index first (free). If that isn't enough, `graphify query "<question>"
   --budget 800` from `D:\AKHIL\HP\context`, then open only the one or two files it points to.
2. **Store (always, cheap):** after each piece of work, **rewrite** the affected memory file so it states what is true
   *now* (replace stale lines, don't append "UPDATE:" paragraphs), set `updated:`, keep MEMORY.md's line accurate. If a
   fact moves to a new file, delete the old line.
3. **Re-graph in one batch** at the end of a work session (or when he asks), not after every job. For a few files,
   write the extraction JSON inline yourself — **no subagents**. Subagents only for a full rebuild he asks for. Then
   commit + push HP (CLAUDE.md rule 1).
4. Facts that CLAUDE.md already states (standing rules, folder map, build paths, scars) are **not copied** into memory —
   duplicates are what drift. Memory holds the why, the current state and decisions.
5. Same spirit everywhere: prefer the cheap path — read text instead of screenshots, small tool outputs, no subagents
   or repeated verification loops unless they are really needed, short reports.

Related: [[project-open-items]], [[user-who-akhil-is]].

**Small tasks = minimum work (owner, 2026-12-19):** "for doing small tasks dont use more credits use only needed." Do the change, one quick check, push. No browser previews, no extra test runs or long explanations unless the change can break something.
