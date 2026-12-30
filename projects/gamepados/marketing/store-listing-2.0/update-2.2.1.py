"""Texts of GamepadOS 2.2.1 (30 Dec 2026): release notes in 21 languages, and the 2.2.0 store texts with the AI line added.
    python update-2.2.1.py <output folder>
Reads the prepared 2.2.0 listing (never imported into Google Play until 30 Dec) and adds one line under "NEW IN 2.2".
Checks Google's limits: notes 500, full description 4000 characters."""
import os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__)); G = os.path.dirname(os.path.dirname(HERE))
OLD = os.path.join(G, 'releases', '2026-12-25_GamepadOS-2.2.0_code87', 'UPLOAD-2.2.0', '1-GOOGLE-PLAY')
OUT = sys.argv[1]
# [the AI line, controller screen, LT and RT]; the button's name is the one the app shows in that language
N = {
 'en-US': ['New, asked for by a player: Make with AI. Connect GamepadOS to your AI assistant, describe the gamepad you want and type the code it gives you.', 'Cleaner controller screen: the layout name no longer covers buttons.', 'Short LT and RT buttons are drawn properly.'],
 'zh-CN': ['新功能，来自玩家的建议：用 AI 制作。把 GamepadOS 连接到你的 AI 助手，描述你想要的手柄，再输入它给你的代码。', '手柄界面更清爽：布局名称不再遮挡按键。', '较短的 LT 和 RT 按键显示正常。'],
 'zh-TW': ['新功能，來自玩家的建議：用 AI 製作。把 GamepadOS 連接到你的 AI 助理，描述你想要的手把，再輸入它給你的代碼。', '手把畫面更清爽：配置名稱不再遮住按鍵。', '較短的 LT 和 RT 按鍵顯示正常。'],
 'fr-FR': ["Nouveau, demandé par un joueur : Créer avec l'IA. Connectez GamepadOS à votre assistant IA, décrivez la manette voulue et saisissez le code qu'il vous donne.", "Écran de manette plus clair : le nom de la disposition ne cache plus les boutons.", "Les boutons LT et RT courts s'affichent correctement."],
 'de-DE': ['Neu, von einem Spieler gewünscht: Mit KI erstellen. Verbinde GamepadOS mit deinem KI-Assistenten, beschreibe dein Gamepad und gib den Code ein, den du bekommst.', 'Aufgeräumter Controller-Bildschirm: Der Layoutname verdeckt keine Tasten mehr.', 'Kurze LT- und RT-Tasten werden richtig dargestellt.'],
 'hi-IN': ['नया, एक खिलाड़ी के सुझाव पर: AI से बनाएँ। GamepadOS को अपने AI असिस्टेंट से जोड़ें, मनचाहा गेमपैड बताएँ और उससे मिला कोड डालें।', 'कंट्रोलर स्क्रीन अब साफ़ है: लेआउट का नाम बटनों को नहीं ढकता।', 'छोटे LT और RT बटन अब सही दिखते हैं।'],
 'id': ['Baru, atas permintaan pemain: Buat dengan AI. Hubungkan GamepadOS ke asisten AI Anda, jelaskan gamepad yang diinginkan, lalu ketik kode yang diberikan.', 'Layar controller lebih rapi: nama tata letak tidak lagi menutupi tombol.', 'Tombol LT dan RT yang pendek kini tampil dengan benar.'],
 'it-IT': ["Novità, chiesta da un giocatore: Crea con l'IA. Collega GamepadOS al tuo assistente IA, descrivi il gamepad che vuoi e scrivi il codice che ti dà.", 'Schermata del controller più pulita: il nome del layout non copre più i pulsanti.', 'I pulsanti LT e RT corti sono disegnati correttamente.'],
 'ja-JP': ['新機能（プレイヤーのご要望）：AIで作成。GamepadOSをAIアシスタントに接続し、欲しいゲームパッドを伝えて、受け取ったコードを入力するだけです。', 'コントローラー画面がすっきり：レイアウト名がボタンに重ならなくなりました。', '短いLTとRTボタンが正しく表示されます。'],
 'ko-KR': ['새 기능, 플레이어 요청: AI로 만들기. GamepadOS를 AI 어시스턴트에 연결하고 원하는 게임패드를 설명한 뒤 받은 코드를 입력하세요.', '더 깔끔한 컨트롤러 화면: 레이아웃 이름이 버튼을 가리지 않습니다.', '짧은 LT, RT 버튼이 올바르게 표시됩니다.'],
 'pl-PL': ['Nowość na prośbę gracza: Utwórz z AI. Połącz GamepadOS ze swoim asystentem AI, opisz gamepad, jaki chcesz, i wpisz otrzymany kod.', 'Czystszy ekran kontrolera: nazwa układu nie zasłania już przycisków.', 'Krótkie przyciski LT i RT są rysowane poprawnie.'],
 'pt-BR': ['Novo, pedido por um jogador: Criar com IA. Conecte o GamepadOS ao seu assistente de IA, descreva o gamepad que você quer e digite o código que ele der.', 'Tela do controle mais limpa: o nome do layout não cobre mais os botões.', 'Os botões LT e RT curtos aparecem corretamente.'],
 'pt-PT': ['Novo, pedido por um jogador: Criar com IA. Ligue o GamepadOS ao seu assistente de IA, descreva o gamepad que pretende e introduza o código que receber.', 'Ecrã do comando mais limpo: o nome do esquema já não tapa os botões.', 'Os botões LT e RT curtos aparecem corretamente.'],
 'ru-RU': ['Новое, по просьбе игрока: Создать с ИИ. Подключите GamepadOS к своему ИИ-помощнику, опишите нужный геймпад и введите полученный код.', 'Экран геймпада стал чище: название раскладки больше не закрывает кнопки.', 'Короткие кнопки LT и RT отображаются правильно.'],
 'es-419': ['Nuevo, pedido por un jugador: Crear con IA. Conecta GamepadOS a tu asistente de IA, describe el gamepad que quieres y escribe el código que te dé.', 'Pantalla del control más limpia: el nombre del diseño ya no tapa los botones.', 'Los botones LT y RT cortos se ven correctamente.'],
 'es-ES': ['Nuevo, pedido por un jugador: Crear con IA. Conecta GamepadOS a tu asistente de IA, describe el gamepad que quieres y escribe el código que te dé.', 'Pantalla del mando más limpia: el nombre del diseño ya no tapa los botones.', 'Los botones LT y RT cortos se ven correctamente.'],
 'th': ['ใหม่ ตามคำขอของผู้เล่น: สร้างด้วย AI เชื่อมต่อ GamepadOS กับผู้ช่วย AI ของคุณ บอกเกมแพดที่ต้องการ แล้วพิมพ์โค้ดที่ได้รับ', 'หน้าจอคอนโทรลเลอร์สะอาดขึ้น: ชื่อเลย์เอาต์ไม่บังปุ่มอีกต่อไป', 'ปุ่ม LT และ RT แบบสั้นแสดงผลถูกต้อง'],
 'tr-TR': ["Yeni, bir oyuncunun isteği: Yapay zekâ ile oluştur. GamepadOS'u yapay zekâ asistanına bağla, istediğin kumandayı anlat ve verdiği kodu yaz.", 'Daha sade kumanda ekranı: düzen adı artık tuşları kapatmıyor.', 'Kısa LT ve RT tuşları düzgün çiziliyor.'],
 'uk': ['Нове, на прохання гравця: Створити з ШІ. Підключіть GamepadOS до свого ШІ-помічника, опишіть потрібний геймпад і введіть отриманий код.', 'Екран геймпада став чистішим: назва розкладки більше не закриває кнопки.', 'Короткі кнопки LT і RT показуються правильно.'],
 'vi': ['Mới, theo yêu cầu của người chơi: Tạo bằng AI. Kết nối GamepadOS với trợ lý AI của bạn, mô tả tay cầm bạn muốn rồi nhập mã nhận được.', 'Màn hình tay cầm gọn hơn: tên bố cục không còn che nút.', 'Nút LT và RT ngắn hiển thị đúng.'],
}
import json
for code, t in N.items():                                   # the button's name must be the app's own
    if code == 'en-US': name = 'Make with AI'
    else: name = json.load(open(os.path.join(G, 'apps/controller-ui/src/app/i18n/locales', code + '.json'), encoding='utf-8'))['Make with AI']
    assert name in t[0], (code, name)
os.makedirs(OUT, exist_ok=True)
notes = []
for code in ['en-US', 'en-IN'] + [c for c in N if c != 'en-US']:
    body = '\n'.join('• ' + x for x in N.get(code, N['en-US']))
    assert len(body) <= 500, (code, len(body)); notes.append(f'<{code}>\n{body}\n</{code}>')
write = lambda f, s: open(os.path.join(OUT, f), 'w', encoding='utf-8', newline='\n').write(s)
write('4-RELEASE-NOTES-21-languages.txt', '\n'.join(notes) + '\n')

def add(text, code):
    """One more line right under the heading "NEW IN 2.2"."""
    lines = text.split('\n'); at = [i for i, l in enumerate(lines) if l.startswith('★') and '2.2' in l]
    assert len(at) == 1, (code, len(at))
    return '\n'.join(lines[:at[0] + 1] + ['• ' + N[code][0]] + lines[at[0] + 1:])
def size(text, code):
    full = re.search(r'Full description:\n(.*)', text, re.S).group(1).strip()
    assert len(full) <= 4000, (code, len(full)); return len(full)
eng = add(open(os.path.join(OLD, '1-LISTING-English.txt'), encoding='utf-8-sig').read().replace('\r\n', '\n'), 'en-US')
size(eng, 'en-US'); write('1-LISTING-English.txt', eng)
raw = open(os.path.join(OLD, '2-LISTING-import-20-languages.txt'), encoding='utf-8-sig').read().replace('\r\n', '\n')
parts = re.split(r'(=+\nLANGUAGE: )', raw); out = [parts[0]]; longest = 0
for sep, part in zip(parts[1::2], parts[2::2]):
    code = re.search(r'PLAY LANGUAGE CODE: (\S+)', part).group(1); new = add(part, code)
    longest = max(longest, size(new, code)); out += [sep, new]
assert len(parts) == 41
write('2-LISTING-import-20-languages.txt', ''.join(out))
write('WHATS-NEW.txt', '\n'.join('• ' + x for x in N['en-US']) + '\n')
print('ok: 21 notes, 20 listings, longest description', longest)
