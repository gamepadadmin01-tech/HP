"""Release notes of GamepadOS 2.2.2 (31 Dec 2026) in 21 languages: the Samsung fix first, then the 2.2.1 notes
(2.2.1 never went to Google Play, so its news is new there).
    python update-2.2.2.py <output folder>
Google's limit is 500 characters; when a language is over it, the last lines are left out."""
import os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__)); G = os.path.dirname(os.path.dirname(HERE))
OLD = os.path.join(G, 'releases', '2026-12-30_GamepadOS-2.2.1_code88', 'UPLOAD-2.2.1', '1-GOOGLE-PLAY', '4-RELEASE-NOTES-21-languages.txt')
FIX = {
 'en-US': 'Fixed: on Samsung phones the app could close by itself while a controller was open.',
 'zh-CN': '已修复：在三星手机上，打开手柄时应用可能会自动关闭。',
 'zh-TW': '已修復：在三星手機上，開啟手把時應用程式可能會自動關閉。',
 'fr-FR': "Corrigé : sur les téléphones Samsung, l'application pouvait se fermer toute seule quand une manette était ouverte.",
 'de-DE': 'Behoben: Auf Samsung-Handys konnte sich die App bei geöffnetem Controller von selbst schließen.',
 'hi-IN': 'ठीक किया गया: Samsung फ़ोन पर कंट्रोलर खुला होने पर ऐप अपने आप बंद हो सकता था।',
 'id': 'Diperbaiki: di ponsel Samsung, aplikasi bisa tertutup sendiri saat controller terbuka.',
 'it-IT': "Corretto: sui telefoni Samsung l'app poteva chiudersi da sola con un controller aperto.",
 'ja-JP': '修正：Samsung製スマホで、コントローラー表示中にアプリが勝手に終了することがある問題。',
 'ko-KR': '수정됨: 삼성 휴대전화에서 컨트롤러를 연 상태에서 앱이 저절로 종료되던 문제.',
 'pl-PL': 'Naprawiono: na telefonach Samsung aplikacja mogła sama się zamykać przy otwartym kontrolerze.',
 'pt-BR': 'Corrigido: em celulares Samsung, o app podia fechar sozinho com um controle aberto.',
 'pt-PT': 'Corrigido: em telemóveis Samsung, a app podia fechar sozinha com um comando aberto.',
 'ru-RU': 'Исправлено: на телефонах Samsung приложение могло само закрываться при открытом геймпаде.',
 'es-419': 'Corregido: en celulares Samsung, la app podía cerrarse sola con un control abierto.',
 'es-ES': 'Corregido: en móviles Samsung, la aplicación podía cerrarse sola con un mando abierto.',
 'th': 'แก้ไขแล้ว: บนโทรศัพท์ Samsung แอปอาจปิดเองขณะเปิดคอนโทรลเลอร์',
 'tr-TR': 'Düzeltildi: Samsung telefonlarda kumanda açıkken uygulama kendiliğinden kapanabiliyordu.',
 'uk': 'Виправлено: на телефонах Samsung застосунок міг сам закриватися з відкритим геймпадом.',
 'vi': 'Đã sửa: trên điện thoại Samsung, ứng dụng có thể tự đóng khi đang mở tay cầm.',
}
FIX2 = {   # code 92
 'en-US': 'Fixed: tilt stays still when the phone lies on a table, and works properly on tablets.',
 'zh-CN': '已修复：手机平放在桌面上时体感保持不动，平板电脑上体感也能正常使用。',
 'zh-TW': '已修復：手機平放在桌面上時體感保持不動，平板電腦上體感也能正常使用。',
 'fr-FR': "Corrigé : l'inclinaison reste immobile quand le téléphone est posé à plat, et fonctionne bien sur tablette.",
 'de-DE': 'Behoben: Die Neigungssteuerung bleibt ruhig, wenn das Handy auf dem Tisch liegt, und funktioniert richtig auf Tablets.',
 'hi-IN': 'ठीक किया गया: फ़ोन मेज़ पर रखा हो तो टिल्ट स्थिर रहता है, और टैबलेट पर सही काम करता है।',
 'id': 'Diperbaiki: kemiringan tetap diam saat ponsel diletakkan di meja, dan berfungsi baik di tablet.',
 'it-IT': "Corretto: l'inclinazione resta ferma quando il telefono è sul tavolo e funziona bene sui tablet.",
 'ja-JP': '修正：スマホを机に置くと傾き操作が動かないようになり、タブレットでも正しく動作します。',
 'ko-KR': '수정됨: 휴대전화를 탁자에 놓으면 기울기 조작이 멈춰 있고, 태블릿에서도 제대로 작동합니다.',
 'pl-PL': 'Naprawiono: sterowanie przechyłem nie rusza się, gdy telefon leży na stole, i działa poprawnie na tabletach.',
 'pt-BR': 'Corrigido: a inclinação fica parada quando o celular está na mesa e funciona bem em tablets.',
 'pt-PT': 'Corrigido: a inclinação fica parada quando o telemóvel está na mesa e funciona bem em tablets.',
 'ru-RU': 'Исправлено: наклон не срабатывает, когда телефон лежит на столе, и правильно работает на планшетах.',
 'es-419': 'Corregido: la inclinación queda quieta cuando el celular está sobre la mesa y funciona bien en tablets.',
 'es-ES': 'Corregido: la inclinación se queda quieta con el móvil sobre la mesa y funciona bien en tabletas.',
 'th': 'แก้ไขแล้ว: การเอียงจะนิ่งเมื่อวางโทรศัพท์บนโต๊ะ และใช้งานบนแท็บเล็ตได้ถูกต้อง',
 'tr-TR': 'Düzeltildi: telefon masadayken eğim kontrolü sabit kalıyor ve tabletlerde düzgün çalışıyor.',
 'uk': 'Виправлено: нахил не спрацьовує, коли телефон лежить на столі, і правильно працює на планшетах.',
 'vi': 'Đã sửa: điều khiển nghiêng đứng yên khi đặt điện thoại trên bàn và hoạt động đúng trên máy tính bảng.',
}
raw = open(OLD, encoding='utf-8-sig').read().replace('\r\n', '\n')
blocks = re.findall(r'<([\w-]+)>\n(.*?)\n</\1>', raw, re.S)
assert len(blocks) == 21, len(blocks)
out = []; short = []
for code, body in blocks:
    k = 'en-US' if code == 'en-IN' else code
    lines = ['• ' + FIX[k], '• ' + FIX2[k]] + body.split('\n'); full = len(lines)
    while len('\n'.join(lines)) > 500: lines.pop()
    if len(lines) < full: short.append(f'{code}-{full - len(lines)}')
    text = '\n'.join(lines); assert len(text) <= 500, (code, len(text))
    out.append(f'<{code}>\n{text}\n</{code}>')
os.makedirs(sys.argv[1], exist_ok=True)
open(os.path.join(sys.argv[1], '4-RELEASE-NOTES-21-languages.txt'), 'w', encoding='utf-8', newline='\n').write('\n'.join(out) + '\n')
print(len(out), 'languages; last lines left out:', short or 'none')
