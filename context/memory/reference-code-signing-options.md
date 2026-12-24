---
name: reference-code-signing-options
description: "Signing the PC server so Windows stops blocking it: what was checked on 2026-12-24 (SignPath, Azure, Store, Certum, SSL.com), what works for a private person in India, prices, and what to change in our build"
metadata:
  type: reference
  updated: 2026-12-24
---

Checked 2026-12-24 on the original pages (owner sent the Microsoft and SignPath links). **Don't research again; only re-check price and papers before buying.**

**Does not work for us**
- **SignPath Foundation (free):** open source only, every part under an open licence, public build; publisher shown = "SignPath Foundation". Four small projects
  reported a refusal in 2026 (too little public reputation), accepted ones waited about 4 months. Paid plans (from $500 a year): certificate only for registered companies.
- **Azure Artifact Signing (~$10 a month):** private persons only USA/Canada; companies in a list of countries without India. Our old note called it the cheapest fix: wrong.
- **Microsoft Store:** signs MSIX packages for free, but MSIX can't carry a driver and Store policy 10.2.4 refuses apps that depend on another company's driver
  (ViGEmBus; exceptions case by case). The EXE route needs a bought certificate anyway.
- **Certum Open Source certificate:** revoked when the software is commercial. **EV:** no advantage for warnings since 2024, don't pay for it.

**Works for a private person (shows his own LEGAL NAME to every player, not "Anekbit Labs")**
- **SSL.com "IV Code Signing":** $129 a year + cloud signing $180 a year (240 signatures, first 30 days free). Names Indian papers: Aadhaar, passport, voter ID, driving
  licence, PAN with an address paper. 3-5 days.
- **Certum "Standard Code Signing in the Cloud":** EUR 209 for 1 year, 419 for 3 (free re-issue every 459 days), 5,000 signatures a month. Also wants a utility bill in his
  own name; nothing found about Indian papers: ask first.
- **Business name:** needs a registered business. No seller says whether Udyam/GST papers count: ask in writing before registering for this reason.

**What it changes:** Smart App Control lets a file with a valid signature run when Microsoft's cloud has no opinion (Microsoft's own FAQ, 2026-12-01); two forum posts report
signed apps still blocked, one probably because of an unsigned temporary setup file. SmartScreen's blue warning stays at first (with the name) and fades with downloads;
trust carries to the next version only under the same name, so choose the name once. Unsigned = every version starts from zero.

**When he buys:** RSA, not ECC. `installer/build-installer.ps1` signs GamepadServer.exe, camos_vcam.dll and the installer with `GPOS_SIGN_THUMBPRINT` (both sellers' cloud programs
give a thumbprint). **Still missing: the uninstaller and Setup's temporary file** (Inno `SignTool` + `SignedUninstaller`). adb, its DLLs and the ViGEmBus setup are already
signed by their makers. Test with Microsoft's audit policy (SmartAppControlAuditNoISG) before release. He pays and does the ID check himself.

Free, no promise: send each final installer to microsoft.com/wdsi/filesubmission as a developer (Microsoft: helps a new file start building reputation).
Related: [[project-pc-server]], [[project-open-items]].
