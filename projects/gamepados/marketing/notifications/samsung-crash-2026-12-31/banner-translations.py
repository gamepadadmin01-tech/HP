"""Writes banner-translations.txt (portal > App control > Home banners > Upload translations file). Limits: title 60, line 160."""
T={
'en':('Samsung phones: we are fixing a crash','Versions 2.2.0 and 2.2.1 can close by themselves on Samsung. The fixed version is coming soon. Thank you for your patience.'),
'zh-CN':('三星手机：我们正在修复闪退','2.2.0 和 2.2.1 版在三星手机上可能会自动关闭。修复版即将推出，感谢你的耐心等待。'),
'zh-TW':('三星手機：我們正在修復閃退','2.2.0 和 2.2.1 版在三星手機上可能會自動關閉。修復版即將推出，感謝你的耐心等候。'),
'ja-JP':('Samsung製スマホ：強制終了を修正中です','バージョン 2.2.0 と 2.2.1 は Samsung 製スマホで勝手に終了することがあります。修正版をまもなく公開します。少しお待ちください。'),
'ko-KR':('삼성 휴대전화: 앱 종료 문제를 수정 중입니다','2.2.0과 2.2.1 버전은 삼성 휴대전화에서 저절로 종료될 수 있습니다. 수정된 버전이 곧 나옵니다. 기다려 주셔서 감사합니다.'),
'hi-IN':('Samsung फ़ोन: हम क्रैश ठीक कर रहे हैं','वर्शन 2.2.0 और 2.2.1 Samsung पर अपने आप बंद हो सकते हैं। ठीक किया हुआ वर्शन जल्द आ रहा है। धैर्य के लिए धन्यवाद।'),
'fr-FR':('Téléphones Samsung : correction en cours','Les versions 2.2.0 et 2.2.1 peuvent se fermer toutes seules sur Samsung. La version corrigée arrive bientôt. Merci de votre patience.'),
'de-DE':('Samsung-Handys: Wir beheben einen Absturz','Die Versionen 2.2.0 und 2.2.1 können sich auf Samsung von selbst schließen. Die korrigierte Version kommt bald. Danke für deine Geduld.'),
'it-IT':('Telefoni Samsung: stiamo correggendo un errore','Le versioni 2.2.0 e 2.2.1 possono chiudersi da sole su Samsung. La versione corretta arriva presto. Grazie per la pazienza.'),
'es-ES':('Móviles Samsung: estamos corrigiendo un fallo','Las versiones 2.2.0 y 2.2.1 pueden cerrarse solas en Samsung. La versión corregida llegará pronto. Gracias por tu paciencia.'),
'es-419':('Celulares Samsung: estamos corrigiendo un error','Las versiones 2.2.0 y 2.2.1 pueden cerrarse solas en Samsung. La versión corregida llegará pronto. Gracias por tu paciencia.'),
'pt-BR':('Celulares Samsung: estamos corrigindo uma falha','As versões 2.2.0 e 2.2.1 podem fechar sozinhas em aparelhos Samsung. A versão corrigida chega em breve. Obrigado pela paciência.'),
'pt-PT':('Telemóveis Samsung: estamos a corrigir uma falha','As versões 2.2.0 e 2.2.1 podem fechar sozinhas em telemóveis Samsung. A versão corrigida chega em breve. Obrigado pela paciência.'),
'pl-PL':('Telefony Samsung: naprawiamy błąd','Wersje 2.2.0 i 2.2.1 mogą same się zamykać na telefonach Samsung. Poprawiona wersja już wkrótce. Dziękujemy za cierpliwość.'),
'ru-RU':('Телефоны Samsung: исправляем сбой','Версии 2.2.0 и 2.2.1 могут сами закрываться на Samsung. Исправленная версия скоро выйдет. Спасибо за терпение.'),
'uk':('Телефони Samsung: виправляємо збій','Версії 2.2.0 і 2.2.1 можуть самі закриватися на Samsung. Виправлена версія скоро вийде. Дякуємо за терпіння.'),
'tr-TR':('Samsung telefonlar: bir çökmeyi düzeltiyoruz','2.2.0 ve 2.2.1 sürümleri Samsung telefonlarda kendiliğinden kapanabiliyor. Düzeltilmiş sürüm yakında geliyor. Sabrın için teşekkürler.'),
'id':('Ponsel Samsung: kami sedang memperbaiki crash','Versi 2.2.0 dan 2.2.1 bisa tertutup sendiri di Samsung. Versi yang sudah diperbaiki segera hadir. Terima kasih atas kesabaran Anda.'),
'th':('โทรศัพท์ Samsung: เรากำลังแก้ไขแอปปิดเอง','เวอร์ชัน 2.2.0 และ 2.2.1 อาจปิดเองบน Samsung เวอร์ชันที่แก้ไขแล้วจะมาเร็ว ๆ นี้ ขอบคุณที่รอ'),
'vi':('Điện thoại Samsung: đang sửa lỗi tự đóng','Phiên bản 2.2.0 và 2.2.1 có thể tự đóng trên Samsung. Bản đã sửa sẽ sớm ra mắt. Cảm ơn bạn đã kiên nhẫn chờ.'),
}
import os,re
D=os.path.dirname(os.path.abspath(__file__))
old=open(os.path.join(D,'..','home-banners-2026-12-30','ai-translations.txt'),encoding='utf-8').read()
want=set(re.findall(r'^<([\w-]+)>$',old,re.M)); assert want==set(T),(want^set(T))
o=['GamepadOS Home banner about the Samsung crash (31 Dec 2026) - 20 languages, translated by hand. No picture, no button, app only, pinned.','']
for c,(a,b) in T.items():
    assert len(a)<=60 and len(b)<=160,(c,len(a),len(b)); o+=[f'<{c}>',f'Title: {a}',f'Line: {b}',f'</{c}>','']
open(os.path.join(D,'banner-translations.txt'),'w',encoding='utf-8',newline='\n').write('\n'.join(o)); print(len(T))
