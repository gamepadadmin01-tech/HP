# Google Play listing: report for every language (22 December 2026)

Status: **draft for the owner. Not sent to the GamepadOS chat yet.**

## How this was checked

- Read the real, live Google Play page in 21 languages plus en-IN, and compared each with our files in `marketing/store-listing-2.0/`.
- Read our search position in each market with Applyra (rank 1 = top). "Searches" is Applyra's 0-100 popularity score.
- Every new title or short text marked **Change** was scored in Applyra against the live one. The score is an estimate, not a promise of more installs.
- New foreign-language texts are drafts: have a native speaker read them before they go live.

## The short answer

- **We are live in 20 languages: English + 19.** Arabic is written but not on Google Play, and the app itself has no Arabic.
- **Must fix:** Traditional Chinese has a stray English word, "salaried", in the live text.
- **Biggest win:** the Korean app name.
- **Change the short description:** Brazil, Mexico, Russia, Turkey, Portugal, Ukraine.
- **Leave the name and short description alone:** all the others.

| Language | Main search: our rank (searches) | App name | Short description | Priority |
|---|---|---|---|---|
| Chinese, Taiwan (zh-TW) | 遊戲手把: not in top 20 (8) | Keep | Keep | **Fix typo now** |
| Korean (ko-KR) | 게임패드: not in top 20 (**89**) | **Change** | Keep | **High** |
| Russian (ru-RU) | джойстик для пк: 4 (50) | Keep | **Change** (68 → 72) | **High** |
| Spanish, Latin America (es-419) | mando para pc: 4 (25) | Keep | **Change** (63 → 67) | **High** |
| Portuguese, Brazil (pt-BR) | gamepad pc: 6 (21) | Keep | **Change** (62 → 65) | **High** |
| Turkish (tr-TR) | gamepad: 6 (66) | Keep | **Change** (71 → 74) | **High** |
| Portuguese, Portugal (pt-PT) | comando para pc: 16 (24) | Keep | **Change** (53 → 56*) | Medium |
| Ukrainian (uk) | джойстик для пк: 5 (50) | Keep | **Change** (53 → 54*) | Medium |
| English (en-US, en-IN) | pc gamepad: US 2 (37), India 5 (44) | Keep | Keep (optional +1) | Low |
| Hindi (hi-IN) | गेमपैड: 12 (63) | Keep | Keep | Low |
| Indonesian (id) | gamepad pc: 4 (8) | Keep | Keep | Low |
| Japanese (ja-JP) | ゲームパッド: 7 (70) | Keep | Keep | Low |
| Vietnamese (vi) | tay cầm chơi game: 10 (63) | Keep | Keep | Low |
| German (de-DE) | pc controller: 10 (52) | Keep | Keep | Low |
| Thai (th) | จอยเกม: 12 (75) | Keep | Keep | Low |
| French (fr-FR) | manette pc: 7 (23) | Keep | Keep | Low |
| Spanish, Spain (es-ES) | mando para pc: 5 (8) | Keep | Keep | Low |
| Italian (it-IT) | controller pc: 8 (8) | Keep | Keep | Low |
| Polish (pl-PL) | pad do pc: 9 (25) | Keep | Keep | Low |
| Chinese, Simplified (zh-CN) | not measured | Keep | Keep | Low |

\* Scored on name + short description only (we do not track these markets), so compare only the two numbers in the pair, not one language with another.

## Changes for every language

1. **On 31 December, remove the whole "Become a tester" section.** It is in all 20 languages and promises free CamOS Premium "until 31 December". After that date it is a false promise.
2. **With 2.2.0, update two feature lines** (translate into each language). Do not publish them before 2.2.0 is live.
   - Latency section, new line: `• Even faster: stick, trigger and touchpad moves are sent the moment you make them.`
   - Vibration line becomes: `• Haptics that adapt to your phone, and optimized game rumble.`
3. **Use the button's real name.** The support line says "Contact" (or a near match), but the app's button is "Contact us" and is translated. Only Japanese and Simplified Chinese match today. The correct word for each language is below.
4. **Ratings.** No market we checked shows a star rating for us. No text change fixes this, and Applyra scores it as our weakest area (57). A gentle "rate us" prompt after a good play session is the real fix (app work).
5. **Screenshots.** All languages show the same 16 English pictures. If Play Console ever offers per-language screenshots, start with Korea, Japan, Russia, Turkey and Brazil. Your console did not offer it last time.

## Do NOT change, in any language

- The English name **"GamepadOS: Wireless PC Gamepad"**. It scored best of six names tested, and we rank 2nd for "pc gamepad" in the US.
- "Gamepad:" at the start of every translated name.
- The steps, the privacy section and the "free to start" section. They are clear.
- "20 languages". It is correct.
- Do not add Bluetooth. People search for it, but the app does not use it.

---

## Language by language

### 1. Chinese, Traditional (zh-TW): fix now
- **Change:** in the 一起玩 section, the live text reads `每支手機 salaried 都是獨立的手把`. Delete "salaried". Correct line:
  `最多四支手機可連接同一台電腦。每支手機都是獨立的手把，玩家 1 到 4，適合本機多人與同樂合作遊戲。`
  Our file is clean, so the word got in while pasting into Play Console.
- **Keep:** name and short description. A new name was tested and scored much worse (58 → 48).
- **Improve:** support line: 「Contact」 → 「聯絡我們」.

### 2. Korean (ko-KR): biggest opportunity
- **Problem:** 게임패드 is the most searched word we measured anywhere (89), and we are not in the top 20. Our name writes it as 게임패드**로** (with a grammar ending), and Applyra counts that as a word nobody searches.
- **Change the name** to: `Gamepad: PC 게임패드 모바일 컨트롤러`. Name + short text score 44 → 61.
- **Keep:** short description.
- **Improve:** support line: Contact → 문의하기.

### 3. Russian (ru-RU)
- **Keep:** the name. We are 4th for exactly those words.
- **Change the short description** to: `Геймпад на телефон для ПК: низкая задержка, Wi-Fi или USB, гироруль.`
- **Improve:** the name says "джойстик" but the description never does. Last line → `GamepadOS: превратите телефон в геймпад и джойстик для ПК.` Support line: Contact → «Связаться с нами».

### 4. Spanish, Latin America (es-419)
- **Keep:** the name. We are 6th for "control para pc" and 4th for "gamepad para pc".
- **Change the short description** to: `Joystick y mando para PC en tu celular: baja latencia, Wi-Fi o USB, giroscopio.`
- **Improve:** last line → `GamepadOS: convierte tu celular en un control, mando o joystick para PC.` Support line: Contacto → «Contáctanos».

### 5. Portuguese, Brazil (pt-BR)
- **Keep:** the name.
- **Change the short description** to: `Joystick e gamepad no celular: baixa latência, Wi-Fi ou USB, giroscópio.`
- **Improve:** we are only 28th for "gamepad celular"; the new text uses both words. Last line → `GamepadOS: transforme seu celular em um controle e joystick para PC.` Support line: Contato → "Fale conosco".

### 6. Turkish (tr-TR)
- **Keep:** the name.
- **Change the short description** to: `Telefon gamepad: düşük gecikme, Wi-Fi veya USB, jiroskop, yerleşim düzenleyici.`
- **Improve:** we are 22nd for "telefon gamepad"; the new text uses it. "Gamepad" never appears in the long text: last line → `GamepadOS: telefonunu bilgisayarın için bir gamepad'e çevir.` Support line: Contact → "Bize ulaş".

### 7. Portuguese, Portugal (pt-PT)
- **Keep:** the name.
- **Change the short description** to: `Joystick e gamepad no telemóvel: baixa latência, Wi-Fi ou USB, giroscópio.`
- **Improve:** only 16th for "comando para pc", an easy word (difficulty 9). Last line → `GamepadOS: transforme o seu telemóvel num comando e gamepad para PC.` Support line: Contacto → "Contacte-nos".

### 8. Ukrainian (uk)
- **Keep:** the name. We are 5th for it.
- **Change the short description** to: `Геймпад на телефон для ПК: низька затримка, Wi-Fi чи USB, гіроруль.` A small gain.
- **Improve:** "джойстик" is missing from the description. Last line → `GamepadOS: перетворіть телефон на геймпад і джойстик для ПК.` Support line: Contact → «Зв'язатися з нами».

### 9. English (en-US and en-IN)
- **Keep:** name and short description. A new text starting "Phone controller for PC" was tested: no gain (64 → 64).
- **Optional:** `Low latency over Wi-Fi or USB cable, gyro steering, touchpad. No dongle.` scored one point better on 10 December.
- **Improve:** "phone controller" is easy (difficulty 17), but we are 57th in the US and outside the top 100 in India, and the description never uses the phrase. First line → `Turn your phone into a PC gamepad and phone controller.` This line was not tested. "Gyro steering" is still outside the US top 100.

### 10. Hindi (hi-IN)
- **Keep:** name and short description. The new text tested gave no gain (73 → 73).
- **Improve:** support line: Contact → "हमसे संपर्क करें". In the free section, "Lifetime" → "लाइफ़टाइम", as in the app.

### 11. Indonesian (id)
- **Keep:** name and short description. The new text with "joystick" and "stik" scored **worse** (71 → 70).
- **Improve:** support line: Kontak → "Hubungi kami". We are 23rd for "gamepad hp" (searches 32), worth watching.

### 12. Japanese (ja-JP)
- **Keep:** everything. We are 7th for a very popular word, and a new name scored slightly worse (62 → 61).
- **Improve:** only the all-language items above. The support line is already right.

### 13. Vietnamese (vi)
- **Keep:** the name. It contains the exact popular phrase, and we are 10th.
- **Improve:** support line: Contact → "Liên hệ".

### 14. German (de-DE)
- **Keep:** name and short description. A new pair scored a little higher overall (54 → 56) but aimed at harder words, and we already hold 10th for "pc controller". Not worth the risk.
- **Improve:** "PC-Controller" is in the name but not in the description. Last line → `GamepadOS: Mach dein Handy zum PC-Controller und Gamepad.` Support line: Contact → "Kontakt".

### 15. Thai (th)
- **Keep:** name and short description.
- **Improve:** many people type จอยเกม**ส์** (another spelling). Use it once in the long text. Support line: Contact → "ติดต่อเรา".

### 16. French (fr-FR)
- **Keep:** the name and short description.
- **Improve:** the text says « Lifetime » but the app says « À vie ». Use « À vie ». Support line: Contact → « Nous contacter ».

### 17. Spanish, Spain (es-ES)
- **Keep:** name and short description. The new text gained only one point (52 → 53) and dropped "mando", the local word.
- **Improve:** support line: Contacto → «Contáctanos».

### 18. Italian (it-IT)
- **Keep:** name and short description.
- **Improve:** support line: Contact → «Contattaci».

### 19. Polish (pl-PL)
- **Keep:** name and short description.
- **Improve:** "gamepad" is only in the name, never in the long text. Add it once. Support line: Contact → „Kontakt”.

### 20. Chinese, Simplified (zh-CN)
- **Keep:** name and short description.
- **Improve:** the text calls Lifetime 终身版 but the app says 永久版. Use 永久版. Google Play does not run in mainland China, so this mostly reaches Chinese speakers elsewhere. Low priority.

### Not live: Arabic (ar)
- **Do not upload it now.** The app has no Arabic, so people would install it and find English. Decide on Arabic in the app first.

---

## Suggested order

1. **Today:** remove "salaried" from zh-TW.
2. **With the 2.2.0 listing update:** Korean name, the six short descriptions, the wording fixes above and the 2.2.0 lines.
3. **31 December:** remove the tester section everywhere.
4. **Two to three weeks later:** read the ranks again. If a changed market drops, put the old text back. The old texts are in `marketing/store-listing-2.0/`.

## What this report does not know

- Installs per country. Those are in Play Console (Statistics → Installs by country) and should decide which languages matter most.
- Whether a native speaker finds each text natural.
- Only one main search was checked in the 12 markets we do not track; the 8 tracked listings have 6 to 13 each. English ranks are from 21 December, the rest from 22 December.
