# Three GamepadOS Home banners (30 Dec 2026): Loopi, Make with AI, YouTube. Writes the three translation files for the
# portal (App control > Home banners > New banner > Upload translations file). Pictures: pictures.html, 1280 x 400 each.
# Title must fit one line on a phone (about 28 letters), Line two short lines, Button a few words.
import os

LANGS = [
    ('en', 'English (fills the English boxes)'), ('zh-CN', 'Chinese (Simplified)'), ('zh-TW', 'Chinese (Traditional)'),
    ('ja-JP', 'Japanese'), ('ko-KR', 'Korean'), ('hi-IN', 'Hindi'), ('id', 'Indonesian'), ('vi', 'Vietnamese'),
    ('th', 'Thai'), ('ru-RU', 'Russian'), ('uk', 'Ukrainian'), ('tr-TR', 'Turkish'), ('de-DE', 'German'),
    ('fr-FR', 'French'), ('it-IT', 'Italian'), ('pl-PL', 'Polish'), ('es-ES', 'Spanish (Spain)'),
    ('es-419', 'Spanish (Latin America)'), ('pt-BR', 'Portuguese (Brazil)'), ('pt-PT', 'Portuguese (Portugal)'),
]

BANNERS = {
    'ai': ('Make a gamepad with AI', 'https://www.gamepad.space/gamepados#ai', {
        'en': ('Make a gamepad with AI', 'New in version 2.2.1: describe it, get a code, play.', 'See how'),
        'zh-CN': ('用 AI 制作手柄', '2.2.1 版新功能：说出你的想法，拿到代码，马上玩。', '了解方法'),
        'zh-TW': ('用 AI 製作手把', '2.2.1 版新功能：說出你的想法，拿到代碼，馬上玩。', '了解方法'),
        'ja-JP': ('AI でゲームパッドを作成', 'バージョン 2.2.1 の新機能。希望を伝えてコードをもらい、すぐ遊べます。', '使い方を見る'),
        'ko-KR': ('AI로 게임패드 만들기', '2.2.1 버전의 새 기능: 원하는 대로 설명하고 코드를 받아 플레이하세요.', '방법 보기'),
        'hi-IN': ('AI से गेमपैड बनाएँ', 'वर्शन 2.2.1 में नया: बताएँ कैसा चाहिए, कोड पाएँ और खेलें।', 'तरीका देखें'),
        'id': ('Buat gamepad dengan AI', 'Baru di versi 2.2.1: jelaskan, dapatkan kode, main.', 'Lihat caranya'),
        'vi': ('Tạo tay cầm bằng AI', 'Mới trong phiên bản 2.2.1: mô tả, nhận mã và chơi.', 'Xem cách làm'),
        'th': ('สร้างเกมแพดด้วย AI', 'ใหม่ในเวอร์ชัน 2.2.1: บอกแบบที่ต้องการ รับโค้ด แล้วเล่นเลย', 'ดูวิธีทำ'),
        'ru-RU': ('Геймпад с помощью ИИ', 'Новое в версии 2.2.1: опишите его, получите код и играйте.', 'Как это работает'),
        'uk': ('Геймпад за допомогою ШІ', 'Нове у версії 2.2.1: опишіть його, отримайте код і грайте.', 'Як це працює'),
        'tr-TR': ('Yapay zekâ ile gamepad', '2.2.1 sürümünde yeni: tarif et, kodunu al, oyna.', 'Nasıl yapılır?'),
        'de-DE': ('Gamepad mit KI erstellen', 'Neu in Version 2.2.1: beschreiben, Code erhalten, spielen.', "So geht's"),
        'fr-FR': ("Une manette créée par l'IA", 'Nouveau dans la version 2.2.1 : décrivez-la, recevez un code, jouez.', 'Voir comment'),
        'it-IT': ("Crea un gamepad con l'IA", 'Novità della versione 2.2.1: descrivilo, ricevi un codice e gioca.', 'Scopri come'),
        'pl-PL': ('Stwórz gamepad z AI', 'Nowość w wersji 2.2.1: opisz go, odbierz kod i graj.', 'Zobacz jak'),
        'es-ES': ('Crea un mando con IA', 'Novedad en la versión 2.2.1: descríbelo, recibe un código y juega.', 'Ver cómo'),
        'es-419': ('Crea un control con IA', 'Nuevo en la versión 2.2.1: descríbelo, recibe un código y juega.', 'Ver cómo'),
        'pt-BR': ('Crie um controle com IA', 'Novo na versão 2.2.1: descreva, receba um código e jogue.', 'Veja como'),
        'pt-PT': ('Cria um comando com IA', 'Novidade na versão 2.2.1: descreve-o, recebe um código e joga.', 'Ver como'),
    }),
    'loopi': ('Loopi', 'https://youtube.com/shorts/5xPT9B5Hvr0', {
        'en': ('One more Reel? Meet Loopi', 'Our new app counts your Reels and Shorts, then gives you a break.', 'Watch the trailer'),
        'zh-CN': ('再刷一条？认识一下 Loopi', '我们的新应用会数你看的 Reels 和 Shorts，然后让你休息一下。', '观看预告片'),
        'zh-TW': ('再滑一支？認識 Loopi', '我們的新 App 會數你看的 Reels 和 Shorts，然後讓你休息一下。', '觀看預告片'),
        'ja-JP': ('もう1本だけ？ Loopi 登場', 'リールとショートの本数を数えて、休憩を知らせる新アプリです。', '予告編を見る'),
        'ko-KR': ('릴스 하나만 더? Loopi', '릴스와 쇼츠를 세어 주고 쉴 시간을 주는 새 앱입니다.', '예고편 보기'),
        'hi-IN': ('एक और Reel? मिलिए Loopi से', 'हमारा नया ऐप Reels और Shorts गिनता है, फिर ब्रेक देता है।', 'ट्रेलर देखें'),
        'id': ('Satu Reel lagi? Ini Loopi', 'Aplikasi baru kami menghitung Reels dan Shorts, lalu mengajakmu istirahat.', 'Tonton trailer'),
        'vi': ('Thêm một Reel? Có Loopi', 'Ứng dụng mới của chúng tôi đếm Reels và Shorts, rồi cho bạn nghỉ.', 'Xem trailer'),
        'th': ('อีกคลิปเดียว? รู้จัก Loopi', 'แอปใหม่ของเรานับ Reels และ Shorts แล้วชวนคุณพัก', 'ดูตัวอย่าง'),
        'ru-RU': ('Ещё один Reel? Это Loopi', 'Наше новое приложение считает Reels и Shorts, а потом даёт отдых.', 'Смотреть трейлер'),
        'uk': ('Ще один Reel? Це Loopi', 'Наш новий застосунок рахує Reels і Shorts, а потім дає перерву.', 'Дивитися трейлер'),
        'tr-TR': ('Bir Reel daha mı? Loopi', 'Yeni uygulamamız Reels ve Shorts videolarını sayar, sonra mola verdirir.', 'Fragmanı izle'),
        'de-DE': ('Noch ein Reel? Hier ist Loopi', 'Unsere neue App zählt Reels und Shorts und gönnt dir dann eine Pause.', 'Trailer ansehen'),
        'fr-FR': ('Encore un Reel ? Voici Loopi', 'Notre nouvelle appli compte vos Reels et Shorts, puis fait une pause.', 'Voir la vidéo'),
        'it-IT': ('Un altro Reel? Ecco Loopi', 'La nostra nuova app conta Reel e Shorts, poi ti fa fare una pausa.', 'Guarda il trailer'),
        'pl-PL': ('Jeszcze jeden Reel? Loopi', 'Nasza nowa aplikacja liczy Reels i Shorts, a potem robi ci przerwę.', 'Zobacz zwiastun'),
        'es-ES': ('¿Otro Reel? Conoce Loopi', 'Nuestra nueva app cuenta tus Reels y Shorts y luego te da un descanso.', 'Ver el tráiler'),
        'es-419': ('¿Otro Reel? Conoce Loopi', 'Nuestra nueva app cuenta tus Reels y Shorts y luego te da un descanso.', 'Ver el tráiler'),
        'pt-BR': ('Mais um Reel? Conheça o Loopi', 'Nosso novo app conta seus Reels e Shorts e depois te dá uma pausa.', 'Ver o trailer'),
        'pt-PT': ('Mais um Reel? Eis o Loopi', 'A nossa nova app conta os teus Reels e Shorts e depois dá-te uma pausa.', 'Ver o trailer'),
    }),
    'youtube': ('YouTube channel', 'https://www.youtube.com/@AnekbitLabs?sub_confirmation=1', {
        'en': ('We are on YouTube', 'Subscribe and see our new apps and features in action.', 'Subscribe'),
        'zh-CN': ('我们在 YouTube 上', '订阅频道，看看我们的新应用和新功能。', '订阅'),
        'zh-TW': ('我們在 YouTube 上', '訂閱頻道，看看我們的新 App 和新功能。', '訂閱'),
        'ja-JP': ('YouTube やってます', 'チャンネル登録して、新しいアプリや機能を動画でチェック。', 'チャンネル登録'),
        'ko-KR': ('YouTube에서 만나요', '구독하고 새로운 앱과 기능을 영상으로 확인하세요.', '구독'),
        'hi-IN': ('हम YouTube पर हैं', 'सब्सक्राइब करें और नए ऐप्स व फ़ीचर्स के वीडियो देखें।', 'सब्सक्राइब करें'),
        'id': ('Kami ada di YouTube', 'Subscribe dan lihat aplikasi serta fitur baru kami beraksi.', 'Subscribe'),
        'vi': ('Chúng tôi có trên YouTube', 'Đăng ký để xem ứng dụng và tính năng mới của chúng tôi.', 'Đăng ký'),
        'th': ('เราอยู่บน YouTube แล้ว', 'ติดตามเพื่อชมแอปและฟีเจอร์ใหม่ของเรา', 'ติดตาม'),
        'ru-RU': ('Мы на YouTube', 'Подпишитесь и смотрите видео о новых приложениях и функциях.', 'Подписаться'),
        'uk': ('Ми на YouTube', 'Підпишіться й дивіться відео про нові застосунки та функції.', 'Підписатися'),
        'tr-TR': ("YouTube'dayız", 'Abone ol, yeni uygulamalarımızı ve özelliklerimizi izle.', 'Abone ol'),
        'de-DE': ('Wir sind auf YouTube', 'Abonniere uns und sieh neue Apps und Funktionen im Video.', 'Abonnieren'),
        'fr-FR': ('Nous sommes sur YouTube', 'Abonnez-vous pour voir nos nouvelles applis et fonctions en vidéo.', "S'abonner"),
        'it-IT': ('Siamo su YouTube', 'Iscriviti e guarda le nostre nuove app e funzioni in azione.', 'Iscriviti'),
        'pl-PL': ('Jesteśmy na YouTube', 'Subskrybuj i oglądaj nasze nowe aplikacje i funkcje w akcji.', 'Subskrybuj'),
        'es-ES': ('Estamos en YouTube', 'Suscríbete y mira nuestras nuevas apps y funciones en acción.', 'Suscribirse'),
        'es-419': ('Estamos en YouTube', 'Suscríbete y mira nuestras nuevas apps y funciones en acción.', 'Suscribirse'),
        'pt-BR': ('Estamos no YouTube', 'Inscreva-se e veja nossos novos apps e recursos em ação.', 'Inscrever-se'),
        'pt-PT': ('Estamos no YouTube', 'Subscreve e vê as nossas novas apps e funcionalidades em ação.', 'Subscrever'),
    }),
}

here = os.path.dirname(os.path.abspath(__file__))
for key, (name, link, words) in BANNERS.items():
    assert list(words) == [c for c, _ in LANGS], key
    out = [f'GamepadOS Home banner "{name}" (Dec 2026) - 20 languages, translated by hand.',
           "Upload: Portal -> App control -> Home banners -> New banner -> 'Upload translations file'. Step 3, button: a website link:",
           link, '']
    for code, lang in LANGS:
        title, line, button = words[code]
        assert len(title) <= 30 and len(line) <= 80 and len(button) <= 24, (key, code, len(title), len(line), len(button))
        out += [f'# {lang}', f'<{code}>', f'Title: {title}', f'Line: {line}', f'Button: {button}', f'</{code}>', '']
    with open(os.path.join(here, f'{key}-translations.txt'), 'w', encoding='utf-8', newline='\n') as f:
        f.write('\n'.join(out))
    print(key, 'ok')
