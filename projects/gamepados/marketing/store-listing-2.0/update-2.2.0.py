"""Google Play listing for GamepadOS 2.2.0: makes the new store texts of all 20 languages from the 2.1.3 texts.

    python update-2.2.0.py            -> checks everything and writes the files
    python update-2.2.0.py --check    -> only checks (limits, every old line found exactly once)

What changes against 2.1.3 (reasons: docs/aso/play-languages-report-2026-12-22.md and docs/aso/listing-2.2.0-2026-12-26.md):
  * "Become a tester" is gone in every language: 2.2.0 has no such button and the offer ends on 31 December
  * new section "New in 2.2", with the checked sentences of release-notes-2.2.0.txt
  * the help line names the button as the app shows it ("Contact us", translated)
  * new names and short descriptions where Applyra scored them clearly better (NAMES, SHORTS below)
  * a few words people search for, once, in the last line

Writes <code>.md here (the source, in git) and, into the release folder (OUT), one import file for Play Console with 19 languages +
en-US, one file for the default listing (English, India) and one file per language.
"""
import os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
G = os.path.dirname(os.path.dirname(HERE))
BASE = '94c4b11'            # the commit that holds the live 2.1.3 texts
OUT = os.path.join(G, 'releases', '2026-12-25_GamepadOS-2.2.0_code87', 'store-listing')

LANGS = {'en-US': 'English (United States)', 'zh-CN': 'Chinese (Simplified)', 'zh-TW': 'Chinese (Traditional)', 'fr-FR': 'French',
         'de-DE': 'German', 'hi-IN': 'Hindi', 'id': 'Indonesian', 'it-IT': 'Italian', 'ja-JP': 'Japanese', 'ko-KR': 'Korean', 'pl-PL': 'Polish',
         'pt-BR': 'Portuguese (Brazil)', 'pt-PT': 'Portuguese (Portugal)', 'ru-RU': 'Russian', 'es-419': 'Spanish (Latin America)',
         'es-ES': 'Spanish (Spain)', 'th': 'Thai', 'tr-TR': 'Turkish', 'uk': 'Ukrainian', 'vi': 'Vietnamese'}

# Only the ones that change; the rest keep the 2.1.3 text. Applyra points 2026-12-26, before -> after (name + short description).
NAMES = {
    'ko-KR': 'Gamepad: 휴대폰 PC 게임패드 컨트롤러',      # 55 -> 78
    'pl-PL': 'Gamepad: Kontroler, pad do PC',            # 54 -> 72
    'it-IT': 'Gamepad: Joypad Controller PC',            # 67 -> 77
    'pt-PT': 'Gamepad: Comando e Joystick PC',           # 66 -> 75
    'es-ES': 'Gamepad: Mando Joystick PC',               # 64 -> 73
    'es-419': 'Gamepad: Control Joystick PC',            # 63 -> 72
    'fr-FR': 'Gamepad : Manette PC, joystick',           # 66 -> 75
    'pt-BR': 'Gamepad: Controle Joystick PC',            # 62 -> 69
    'tr-TR': 'Gamepad: PC Oyun Kolu Joystick',           # 71 -> 76 (77 with "PC Joystick Kumandasi", but people search "pc oyun kolu")
}
SHORTS = {
    'ko-KR': '저지연 모바일 조이스틱. Wi-Fi·USB 연결, 자이로 조향, 터치패드, 레이아웃 편집기, 동글 불필요.',
    'pl-PL': 'Pad i joystick w telefonie: niskie opóźnienie, Wi-Fi lub USB, żyroskop.',
    'it-IT': 'Joypad e joystick per PC sul telefono: bassa latenza, Wi-Fi o USB, giroscopio.',
    'pt-PT': 'Comando para PC no telemóvel: baixa latência, Wi-Fi ou USB, giroscópio.',
    'es-ES': 'Joystick y mando para PC en tu móvil: baja latencia, Wi-Fi o USB, giroscopio.',
    'es-419': 'Control y mando para PC en tu celular: baja latencia, Wi-Fi o USB, giroscopio.',
    'fr-FR': 'Manette PC et joystick sur téléphone : faible latence, Wi-Fi ou USB, gyroscope.',
    'pt-BR': 'Gamepad no celular, controle para PC: baixa latência, Wi-Fi ou USB, giroscópio.',
    'tr-TR': 'Telefon gamepad, PC kumandası: düşük gecikme, Wi-Fi veya USB, jiroskop.',
    'ru-RU': 'Геймпад для ПК, контроллер на телефон: низкая задержка, Wi-Fi или USB, гироруль.',   # 68 -> 73, name stays
    'uk': 'Геймпад для ПК, контролер на телефон: низька затримка, Wi-Fi чи USB, гіроруль.',        # 65 -> 68, name stays
    'hi-IN': 'लो-लेटेंसी गेमपैड और जॉयस्टिक। Wi-Fi या USB, जायरो स्टीयरिंग, टचपैड, बिना डोंगल।',              # 73 -> 76, name stays
    'id': 'Joystick latensi rendah lewat Wi-Fi atau USB, setir giroskop, editor tata letak.',      # 70 -> 72, name stays
    'zh-TW': '低延遲 PC 搖桿與遊戲手把：Wi-Fi 或 USB 連線，體感轉向，自訂按鍵，不需接收器。',            # 72 -> 73; adds a very common, easy word
}

NEW_IN = {'en-US': 'NEW IN 2.2', 'zh-CN': '2.2 版新功能', 'zh-TW': '2.2 版新功能', 'fr-FR': 'NOUVEAU DANS LA 2.2', 'de-DE': 'NEU IN 2.2',
          'hi-IN': '2.2 में नया', 'id': 'BARU DI 2.2', 'it-IT': 'NOVITÀ DELLA 2.2', 'ja-JP': '2.2 の新機能', 'ko-KR': '2.2의 새로운 기능',
          'pl-PL': 'NOWOŚCI W 2.2', 'pt-BR': 'NOVIDADES DA 2.2', 'pt-PT': 'NOVIDADES DA 2.2', 'ru-RU': 'НОВОЕ В 2.2',
          'es-419': 'NOVEDADES DE LA 2.2', 'es-ES': 'NOVEDADES DE LA 2.2', 'th': 'ใหม่ในเวอร์ชัน 2.2', 'tr-TR': "2.2'DE YENİ", 'uk': 'НОВЕ У 2.2',
          'vi': 'MỚI TRONG BẢN 2.2'}

# old piece -> new piece, each must be in the full description exactly once
EDITS = {
    'en-US': [('use Contact in the app', 'use Contact us in the app'),
              ('GamepadOS: a wireless gamepad for your PC.', 'GamepadOS: a wireless gamepad, joystick and phone controller for your PC.')],
    'zh-CN': [('一次性购买终身版', '一次性购买永久版')],
    'zh-TW': [('使用 App 內的「Contact」', '使用 App 內的「聯絡我們」')],
    'fr-FR': [('utilisez Contact dans', 'utilisez « Nous contacter » dans'), ('« Lifetime »', '« À vie »'),
              ('GamepadOS : transformez votre téléphone en manette pour votre PC.', 'GamepadOS : transformez votre téléphone en manette et joystick pour votre PC.')],
    'de-DE': [('nutze Contact in der App', 'nutze „Kontakt“ in der App'),
              ('GamepadOS: Mach dein Handy zum Gamepad für deinen PC.', 'GamepadOS: Mach dein Handy zum PC-Controller und Gamepad.')],
    'hi-IN': [('ऐप में Contact इस्तेमाल करें', 'ऐप में "हमसे संपर्क करें" इस्तेमाल करें'), ('भुगतान करके Lifetime लें', 'भुगतान करके "लाइफ़टाइम" लें'),
              ('GamepadOS: अपने फ़ोन को PC का गेमपैड बनाएँ।', 'GamepadOS: अपने फ़ोन को PC का गेमपैड और जॉयस्टिक बनाएँ।')],
    'id': [('pakai menu Kontak di aplikasi', 'pakai menu "Hubungi kami" di aplikasi'),
           ('GamepadOS: ubah HP kamu jadi gamepad untuk PC.', 'GamepadOS: ubah HP kamu jadi gamepad dan joystick untuk PC.')],
    'it-IT': [("usa Contact nell'app", "usa «Contattaci» nell'app"),
              ('GamepadOS: trasforma il telefono in un controller per il tuo PC.', 'GamepadOS: trasforma il telefono in un joypad o joystick per il tuo PC.')],
    'ja-JP': [],
    'ko-KR': [('앱의 Contact 메뉴를', '앱의 "문의하기" 메뉴를'),
              ('GamepadOS: 휴대폰을 PC용 게임패드로.', 'GamepadOS: 휴대폰을 PC용 게임패드와 조이스틱으로.')],
    'pl-PL': [('użyj opcji Contact w aplikacji', 'użyj opcji „Kontakt” w aplikacji'),
              ('GamepadOS: zamień telefon w pada do swojego PC.', 'GamepadOS: zamień telefon w gamepad i joystick do swojego PC.')],
    'pt-BR': [('use Contato no app', 'use "Fale conosco" no app'),
              ('GamepadOS: transforme seu celular em um controle para PC.', 'GamepadOS: transforme seu celular em um controle e joystick para PC.')],
    'pt-PT': [('use Contacto na app', 'use "Contacte-nos" na app'),
              ('GamepadOS: transforme o seu telemóvel num comando para PC.', 'GamepadOS: transforme o seu telemóvel num comando, gamepad e joystick para PC.')],
    'ru-RU': [('нажмите Contact в приложении', 'нажмите «Связаться с нами» в приложении'),
              ('GamepadOS: превратите телефон в геймпад для ПК.', 'GamepadOS: превратите телефон в геймпад и джойстик для ПК.')],
    'es-419': [('usa Contacto en la app', 'usa «Contáctanos» en la app'),
               ('GamepadOS: convierte tu celular en un control para PC.', 'GamepadOS: convierte tu celular en un control, mando o joystick para PC.')],
    'es-ES': [('usa Contacto en la app', 'usa «Contáctanos» en la app')],
    'th': [('ใช้เมนู Contact ในแอป', 'ใช้เมนู "ติดต่อเรา" ในแอป'),
           ('GamepadOS: เปลี่ยนมือถือให้เป็นจอยเกมสำหรับคอมพิวเตอร์', 'GamepadOS: เปลี่ยนมือถือให้เป็นจอยเกมส์สำหรับคอมพิวเตอร์')],
    'tr-TR': [('uygulamadaki Contact bölümünü', 'uygulamadaki "Bize ulaş" bölümünü'),
              ('GamepadOS: telefonunu bilgisayarın için bir oyun kumandasına çevir.', 'GamepadOS: telefonunu bilgisayarın için gamepad, joystick ve oyun koluna çevir.')],
    'uk': [('натисніть Contact у застосунку', "натисніть «Зв'язатися з нами» у застосунку"),
           ('GamepadOS: перетворіть телефон на геймпад для ПК.', 'GamepadOS: перетворіть телефон на геймпад і джойстик для ПК.')],
    'vi': [('dùng mục Contact trong ứng dụng', 'dùng mục "Liên hệ" trong ứng dụng')],
}

units = lambda s: len(s.encode('utf-16-le')) // 2      # Google Play counts UTF-16 units


def parts(md):
    m = re.search(r'## App name[^\n]*\n\n(.+?)\n\n## Short description[^\n]*\n\n(.+?)\n\n## Full description[^\n]*\n\n(.+)', md, re.S)
    return [x.strip() for x in m.groups()]


def new_texts(code, notes):
    old_md = subprocess.run(['git', 'show', f'{BASE}:projects/gamepados/marketing/store-listing-2.0/{code}.md'], capture_output=True, check=True,
                            cwd=G).stdout.decode('utf-8').replace('\r\n', '\n')
    name, short, full = old = parts(old_md)
    name, short = NAMES.get(code, name), SHORTS.get(code, short)
    secs = re.split(r'\n\n(?=★ )', full)
    tester = [i for i, x in enumerate(secs) if 'CamOS' in x]
    assert len(tester) == 1, (code, 'tester section', tester)
    del secs[tester[0]]
    lines = re.search(rf'<{code}>\n(.*?)\n</{code}>', notes, re.S).group(1).split('\n')
    assert len(lines) == 6 and all(x.startswith('• ') for x in lines), (code, 'release notes', len(lines))
    new = lines[:5]                                             # faster, rumble, Turbo, finer sticks, the Pack
    if code == 'en-US': assert new[4] == '• The Pack: every app, once.'; new[4] = '• The Pack: all our apps with one purchase.'
    secs.insert(2, f'★ {NEW_IN[code]}\n' + '\n'.join(new))      # after "How it works"
    full = '\n\n'.join(secs)
    for a, b in EDITS[code]:
        assert full.count(a) == 1, (code, a, full.count(a)); full = full.replace(a, b)
    for text, limit in ((name, 30), (short, 80), (full, 4000)):
        assert units(text) <= limit, (code, units(text), limit, text[:60])
    for bad in ('CamOS', 'Join as a tester', 'salaried', '31 Dec'):
        assert bad not in full, (code, bad)
    return old_md, old, (name, short, full)


def section(code, t):
    return (f"{'=' * 60}\nLANGUAGE: {LANGS[code]}\nPLAY LANGUAGE CODE: {code}\n\nApp name:\n{t[0]}\n\nShort description:\n{t[1]}\n\n"
            f"Full description:\n{t[2]}\n")


def main():
    notes = open(os.path.join(HERE, 'release-notes-2.2.0.txt'), encoding='utf-8').read().replace('\r\n', '\n')
    out = {}
    for code in LANGS:
        old_md, old, t = new_texts(code, notes)
        out[code] = t
        mark = [w for w, a, b in zip(('name', 'short'), old, t) if a != b]
        print(f"{code:7} name {units(t[0]):2}/30  short {units(t[1]):2}/80  full {units(t[2]):4}/4000  {'changed: ' + ' + '.join(mark) if mark else ''}")
        if '--check' not in sys.argv:
            md = old_md
            for a, b in zip(old, t): assert md.count(a) >= 1; md = md.replace(a, b, 1)
            open(os.path.join(HERE, code + '.md'), 'w', encoding='utf-8', newline='\n').write(md)
    if '--check' in sys.argv: return
    one = os.path.join(OUT, 'one-file-per-language'); os.makedirs(one, exist_ok=True)
    save = lambda name, text: open(os.path.join(OUT, name), 'w', encoding='utf-8', newline='\n').write(text)
    head = ('Google Play store listing translations for GamepadOS. Each section is one language: its Play language code, app name, short '
            'description and full description.\n\n')
    save('2-IMPORT-20-LANGUAGES.txt', head + '\n'.join(section(c, out[c]) for c in LANGS))
    save('1-DEFAULT-English-India.txt', '\n'.join(f'{h}:\n{x}\n' for h, x in zip(('App name', 'Short description', 'Full description'), out['en-US'])))
    for c in LANGS: open(os.path.join(one, c + '.txt'), 'w', encoding='utf-8', newline='\n').write(section(c, out[c]))
    print('written to', OUT)


main()
