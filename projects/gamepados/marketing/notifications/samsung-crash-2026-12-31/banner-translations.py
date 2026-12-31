"""Writes banner-translations.txt (portal > App control > Home banners > Upload translations file). The portal allows 60 + 160, but a phone shows only
one line of title and two of text (about 266 px): on 31 Dec the first text was cut at "Thank you for your…"."""
T={
'en':('Samsung: crash fix coming','2.2.0 and 2.2.1 may close by themselves. Thank you for waiting!'),
'zh-CN':('三星手机：闪退修复即将推出','2.2.0 和 2.2.1 可能会自动关闭。感谢你的耐心等待！'),
'zh-TW':('三星手機：閃退修復即將推出','2.2.0 和 2.2.1 可能會自動關閉。感謝你的耐心等候！'),
'ja-JP':('Samsung：修正版を準備中','2.2.0 と 2.2.1 は勝手に終了することがあります。少しお待ちください。'),
'ko-KR':('삼성: 종료 오류 수정 예정','2.2.0과 2.2.1은 저절로 종료될 수 있습니다. 조금만 기다려 주세요!'),
'hi-IN':('Samsung: सुधार जल्द आ रहा है','2.2.0 और 2.2.1 अपने आप बंद हो सकते हैं। धैर्य के लिए धन्यवाद!'),
'fr-FR':('Samsung : correctif en route','2.2.0 et 2.2.1 peuvent se fermer seules. Merci de patienter !'),
'de-DE':('Samsung: Update kommt bald','2.2.0 und 2.2.1 können sich selbst schließen. Danke fürs Warten!'),
'it-IT':('Samsung: correzione in arrivo','2.2.0 e 2.2.1 possono chiudersi da sole. Grazie per la pazienza!'),
'es-ES':('Samsung: arreglo en camino','2.2.0 y 2.2.1 pueden cerrarse solas. ¡Gracias por tu paciencia!'),
'es-419':('Samsung: arreglo en camino','2.2.0 y 2.2.1 pueden cerrarse solas. ¡Gracias por tu paciencia!'),
'pt-BR':('Samsung: correção a caminho','2.2.0 e 2.2.1 podem fechar sozinhas. Obrigado pela paciência!'),
'pt-PT':('Samsung: correção a caminho','2.2.0 e 2.2.1 podem fechar sozinhas. Obrigado pela paciência!'),
'pl-PL':('Samsung: poprawka w drodze','2.2.0 i 2.2.1 mogą same się zamykać. Dziękujemy za cierpliwość!'),
'ru-RU':('Samsung: готовим исправление','2.2.0 и 2.2.1 могут сами закрываться. Спасибо за терпение!'),
'uk':('Samsung: готуємо виправлення','2.2.0 і 2.2.1 можуть самі закриватися. Дякуємо за терпіння!'),
'tr-TR':('Samsung: düzeltme yolda','2.2.0 ve 2.2.1 kendiliğinden kapanabilir. Sabrın için teşekkürler!'),
'id':('Samsung: perbaikan segera','2.2.0 dan 2.2.1 bisa tertutup sendiri. Terima kasih sudah sabar!'),
'th':('Samsung: กำลังแก้ไขแอปปิดเอง','2.2.0 และ 2.2.1 อาจปิดเองได้ ขอบคุณที่รอ!'),
'vi':('Samsung: sắp có bản sửa lỗi','2.2.0 và 2.2.1 có thể tự đóng. Cảm ơn bạn đã kiên nhẫn chờ!'),
}
import os,re
D=os.path.dirname(os.path.abspath(__file__))
old=open(os.path.join(D,'..','home-banners-2026-12-30','ai-translations.txt'),encoding='utf-8').read()
want=set(re.findall(r'^<([\w-]+)>$',old,re.M)); assert want==set(T),(want^set(T))
o=['GamepadOS Home banner about the Samsung crash (31 Dec 2026) - 20 languages, translated by hand. No picture, no button, app only, pinned.','']
for c,(a,b) in T.items():
    assert len(a)<=60 and len(b)<=160,(c,len(a),len(b)); o+=[f'<{c}>',f'Title: {a}',f'Line: {b}',f'</{c}>','']
open(os.path.join(D,'banner-translations.txt'),'w',encoding='utf-8',newline='\n').write('\n'.join(o)); print(len(T))
