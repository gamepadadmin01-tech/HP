---
name: windows-hidden-attribute-breaks-builds
description: "Files on D: keep getting the Windows Hidden attribute; this silently breaks Gradle resources, Rust linking and git writes"
metadata:
  node_type: memory
  type: project
  originSessionId: 499176e6-3b38-44b0-921d-7e337d7b96d7
  modified: 2026-09-24T08:21:42.615Z
---

On Akhil's PC something sets the Windows **Hidden** attribute on files under D:\AKHIL\HP — source files, git bookkeeping files, and even freshly generated build outputs (15,802 files in pc-server-rs/target on 2026-09-24). Source not yet identified.

**Why:** build tools treat hidden files as absent or unwritable, and the errors point elsewhere: Gradle "resource drawable/ic_launcher_foreground not found" (AGP skips hidden resources), Rust `LNK1104` (link.exe can't overwrite a hidden .pdb), git "Permission denied" on COMMIT_EDITMSG/FETCH_HEAD.

**How to apply:** when a build fails with a "not found" / "cannot open file" / permission error on a file that plainly exists, check its attributes first and clear Hidden (attribute only, content untouched):
`Get-ChildItem -Force -Recurse <dir> -File | ? { $_.Attributes -band 'Hidden' } | % { $_.Attributes = $_.Attributes -band -bnot [IO.FileAttributes]::Hidden }`
Never unhide the `.git` directory itself. Details: projects/gamepados/docs/handoffs/2026-09-24-release-1.4.5-2.1.3.md. Related: [[code-signing-smart-app-control]].
