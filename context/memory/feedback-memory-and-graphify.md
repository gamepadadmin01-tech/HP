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
  (CLI `graphify`, v0.9.127).

**How to apply — every session:**
1. **Retrieve:** before answering from memory, query the graph from `D:\AKHIL\HP\context`:
   `graphify query "<question>"` (or read GRAPH_REPORT.md), then open only the memory files it points to.
2. **Store:** after each piece of work, **rewrite** the affected memory file so it states what is true *now* (replace
   stale lines, don't append "UPDATE:" paragraphs), put the date in `updated:`, and keep MEMORY.md's one-line pointer
   accurate. If a fact moves to a new file, delete the old line.
3. **Update the graph:** then run the graphify incremental update on `context/memory` (the skill's `--update` flow;
   doc changes need the semantic step), and commit + push HP (CLAUDE.md rule 1).
4. Facts that CLAUDE.md already states (standing rules, folder map, build paths, scars) are **not copied** into memory —
   duplicates are what drift. Memory holds the why, the current state and decisions.

Related: [[project-open-items]], [[user-who-akhil-is]].
