// Google Play listing update for GamepadOS 2.1.3 (2026-12-08). Run: node update-2.1.3.cjs
//
// Edits the 19 translated listings (<code>.md) and en-US.md in place:
//   1. "Gamepad Server" -> "OSapp Server" (the PC program's real name).
//   2. New short description (keeps each language's own word for gamepad/controller, adds gyro + layout editor).
//   3. Two new blocks before the "free to start" block: "20 languages" and "become a tester".
//   4. Checks Play's limits (name 30, short 80, full 4000, what's new 500).
// Then writes play-translations-2.1.3.txt (Play Console "Import translations" format) and release-notes-2.1.3.txt.
// Safe to run twice (a block that is already there is not added again). Texts are drafts: have a native speaker look
// at them before upload. {join}/{settings}/{language} are filled from the app's own translations so the words match the app.
const fs = require('fs'), path = require('path');
const HERE = __dirname;
const LOC = path.join(HERE, '../../apps/controller-ui/src/app/i18n/locales');
const OUT_IMPORT = path.join(HERE, 'play-translations-2.1.3.txt');
const OUT_NOTES = path.join(HERE, 'release-notes-2.1.3.txt');

const T = {
  'en-US': { loc: null, name: 'Play tab',
    short: 'Low latency over Wi-Fi or USB cable, gyro steering, layout editor. No dongle.',
    lh: '20 LANGUAGES', lt: "The whole app comes in 20 languages and follows your phone's language by default. Change it any time in {settings} → {language}.",
    th: 'BECOME A TESTER', tt: 'Want to try beta apps from Anekbit Labs with Premium features? Tap "{join}" in the app. Testers we add get 3 days of unlimited GamepadOS playtime and free CamOS Premium until 31 December. Slots are limited.',
    wn: ['Join our testers: try beta apps from Anekbit Labs with Premium features. Testers we add get 3 days of unlimited GamepadOS playtime and free CamOS Premium until 31 December.', 'Rate and Feedback buttons are now on the Play tab.', 'Neater Settings.', 'Settings now tells you why vibration may not work on your phone (battery saver, silent mode) and opens the right page.', 'If a screen ever fails, you see Reopen instead of a blank page.'] },
  'zh-CN': { loc: 'zh-CN',
    short: '低延迟PC游戏手柄：Wi-Fi或USB连接，体感转向，布局编辑器，无需接收器。',
    lh: '20 种语言', lt: '整个应用提供 20 种语言，默认自动跟随手机语言。可随时在{settings} → {language}中更改。',
    th: '成为测试员', tt: '想体验 Anekbit Labs 带有高级功能的测试版应用吗？在应用中点按“{join}”。我们添加的测试员可获得 3 天 GamepadOS 无限游玩时间，以及 CamOS 高级版免费使用至 12 月 31 日。名额有限。',
    wn: ['加入测试员：体验 Anekbit Labs 带高级功能的测试版应用。我们添加的测试员可获得 3 天 GamepadOS 无限游玩时间，以及 CamOS 高级版免费使用至 12 月 31 日。', '“Play”页面新增“评分”和“反馈”按钮。', '设置更整洁。', '设置现在会告诉你手机为何可能无法振动（省电模式、静音模式），并打开对应页面。', '如果某个界面出错，你会看到“重新打开”，而不是空白页。'] },
  'zh-TW': { loc: 'zh-TW',
    short: '低延遲電腦遊戲手把：Wi-Fi 或 USB 連線，體感轉向，版面編輯器，不需接收器。',
    lh: '20 種語言', lt: '整個應用程式提供 20 種語言，預設自動跟隨手機語言。可隨時在{settings} → {language}中變更。',
    th: '成為測試員', tt: '想體驗 Anekbit Labs 具備進階功能的測試版應用程式嗎？在應用程式中點選「{join}」。我們加入的測試員可獲得 3 天 GamepadOS 無限遊玩時間，以及 CamOS 進階版免費使用至 12 月 31 日。名額有限。',
    wn: ['加入測試員：體驗 Anekbit Labs 具備進階功能的測試版應用程式。我們加入的測試員可獲得 3 天 GamepadOS 無限遊玩時間，以及 CamOS 進階版免費使用至 12 月 31 日。', '「Play」頁面新增「評分」和「意見回饋」按鈕。', '設定更整潔。', '設定現在會告訴你手機為何可能無法震動（省電模式、靜音模式），並開啟對應頁面。', '如果某個畫面出錯，你會看到「重新開啟」，而不是空白頁。'] },
  'ja-JP': { loc: 'ja-JP',
    short: '低遅延のPCゲームパッド。Wi-FiかUSBで接続、ジャイロ操作、レイアウト編集、レシーバー不要。',
    lh: '20 言語に対応', lt: 'アプリ全体が 20 言語に対応し、標準ではスマホの言語に合わせて自動で切り替わります。{settings} → {language} からいつでも変更できます。',
    th: 'テスターになろう', tt: 'Anekbit Labs のプレミアム機能つきベータ版アプリを試してみませんか？アプリで「{join}」をタップしてください。追加されたテスターは、GamepadOS を 3 日間無制限で遊べて、CamOS プレミアムが 12 月 31 日まで無料になります。枠には限りがあります。',
    wn: ['テスターに参加：Anekbit Labs のプレミアム機能つきベータ版アプリを試せます。追加されたテスターは GamepadOS を 3 日間無制限で遊べて、CamOS プレミアムが 12 月 31 日まで無料になります。', '「Play」画面に「評価」と「フィードバック」のボタンを追加しました。', '設定がすっきりしました。', 'スマホで振動が働かない理由（バッテリー節約、サイレントモード）を設定でお知らせし、該当の画面を開きます。', '画面でエラーが起きても、白紙ではなく「開き直す」が表示されます。'] },
  'ko-KR': { loc: 'ko-KR',
    short: '저지연 PC 게임패드. Wi-Fi·USB 연결, 자이로 조향, 레이아웃 편집기, 동글 불필요.',
    lh: '20개 언어 지원', lt: '앱 전체가 20개 언어로 제공되며 기본적으로 휴대폰 언어에 맞춰 자동 선택됩니다. {settings} → {language}에서 언제든 바꿀 수 있습니다.',
    th: '테스터가 되어 보세요', tt: "Anekbit Labs의 프리미엄 기능이 포함된 베타 앱을 써 보고 싶으신가요? 앱에서 '{join}'을 눌러 주세요. 저희가 추가한 테스터는 GamepadOS를 3일간 무제한으로 즐기고 CamOS 프리미엄을 12월 31일까지 무료로 쓸 수 있습니다. 인원은 한정되어 있습니다.",
    wn: ['테스터 참여: Anekbit Labs의 프리미엄 기능이 포함된 베타 앱을 체험하세요. 저희가 추가한 테스터는 GamepadOS를 3일간 무제한으로 즐기고 CamOS 프리미엄을 12월 31일까지 무료로 쓸 수 있습니다.', "'Play' 화면에 평가 및 의견 보내기 버튼이 생겼습니다.", '설정이 더 깔끔해졌습니다.', '휴대폰에서 진동이 되지 않는 이유(배터리 절약, 무음 모드)를 설정에서 알려 주고 해당 화면을 열어 줍니다.', '화면에 오류가 생겨도 빈 화면 대신 다시 열기가 표시됩니다.'] },
  'hi-IN': { loc: 'hi-IN',
    short: 'लो-लेटेंसी PC गेमपैड। Wi-Fi या USB, गायरो स्टीयरिंग, लेआउट एडिटर, बिना डोंगल।',
    lh: '20 भाषाएँ', lt: 'पूरा ऐप 20 भाषाओं में है और डिफ़ॉल्ट रूप से आपके फ़ोन की भाषा अपने-आप चुनता है। इसे कभी भी {settings} → {language} में बदल सकते हैं।',
    th: 'टेस्टर बनें', tt: 'Anekbit Labs के प्रीमियम फ़ीचर वाले बीटा ऐप आज़माना चाहते हैं? ऐप में "{join}" पर टैप करें। हमारे जोड़े गए टेस्टर को GamepadOS का 3 दिन असीमित प्लेटाइम और 31 दिसंबर तक CamOS प्रीमियम मुफ़्त मिलता है। सीटें सीमित हैं।',
    wn: ['हमारे टेस्टर बनें: Anekbit Labs के प्रीमियम फ़ीचर वाले बीटा ऐप आज़माएँ। हमारे जोड़े गए टेस्टर को GamepadOS का 3 दिन असीमित प्लेटाइम और 31 दिसंबर तक CamOS प्रीमियम मुफ़्त मिलता है।', '"Play" पेज पर अब रेट करें और फ़ीडबैक के बटन हैं।', 'सेटिंग्स अब ज़्यादा साफ़-सुथरी हैं।', 'सेटिंग्स अब बताती हैं कि आपके फ़ोन में वाइब्रेशन क्यों काम नहीं कर रहा होगा (बैटरी सेवर, साइलेंट मोड) और सही पेज खोल देती हैं।', 'अगर कोई स्क्रीन कभी फ़ेल हो, तो खाली पेज की जगह "फिर से खोलें" दिखेगा।'] },
  'id': { loc: 'id',
    short: 'Gamepad PC latensi rendah. Wi-Fi atau USB, setir giroskop, editor tata letak.',
    lh: '20 BAHASA', lt: 'Seluruh aplikasi tersedia dalam 20 bahasa dan otomatis mengikuti bahasa HP kamu. Ubah kapan saja di {settings} → {language}.',
    th: 'JADILAH PENGUJI', tt: 'Mau mencoba aplikasi beta dari Anekbit Labs dengan fitur Premium? Ketuk "{join}" di aplikasi. Penguji yang kami tambahkan mendapat 3 hari main GamepadOS tanpa batas dan CamOS Premium gratis sampai 31 Desember. Kuota terbatas.',
    wn: ['Gabung jadi penguji: coba aplikasi beta dari Anekbit Labs dengan fitur Premium. Penguji yang kami tambahkan mendapat 3 hari main GamepadOS tanpa batas dan CamOS Premium gratis sampai 31 Desember.', 'Tombol Beri nilai dan Kirim masukan kini ada di halaman "Play".', 'Pengaturan lebih rapi.', 'Pengaturan kini menjelaskan mengapa getaran mungkin tidak bekerja di HP kamu (penghemat baterai, mode senyap) dan membuka halaman yang tepat.', 'Jika sebuah layar gagal, kamu melihat Buka lagi, bukan halaman kosong.'] },
  'es-ES': { loc: 'es-ES',
    short: 'Mando para PC de baja latencia: Wi-Fi o USB, giroscopio y editor de diseños.',
    lh: '20 IDIOMAS', lt: 'Toda la app está disponible en 20 idiomas y sigue por defecto el idioma de tu móvil. Cámbialo cuando quieras en {settings} → {language}.',
    th: 'HAZTE TESTER', tt: '¿Quieres probar apps beta de Anekbit Labs con funciones Premium? Toca «{join}» en la app. Los testers que añadimos reciben 3 días de juego ilimitado en GamepadOS y CamOS Premium gratis hasta el 31 de diciembre. Las plazas son limitadas.',
    wn: ['Únete a nuestros testers: prueba apps beta de Anekbit Labs con funciones Premium. Los testers que añadimos reciben 3 días de juego ilimitado en GamepadOS y CamOS Premium gratis hasta el 31 de diciembre.', 'Los botones Valorar y Enviar comentarios ya están en la pestaña "Play".', 'Ajustes más ordenados.', 'Ajustes ahora te explica por qué la vibración puede no funcionar en tu móvil (ahorro de batería, modo silencio) y abre la página correcta.', 'Si una pantalla falla, verás Volver a abrir en lugar de una página en blanco.'] },
  'es-419': { loc: 'es-419',
    short: 'Control para PC de baja latencia: Wi-Fi o USB, giroscopio y editor de diseños.',
    lh: '20 IDIOMAS', lt: 'Toda la app está disponible en 20 idiomas y sigue por defecto el idioma de tu celular. Cámbialo cuando quieras en {settings} → {language}.',
    th: 'SÉ TESTER', tt: '¿Quieres probar apps beta de Anekbit Labs con funciones Premium? Toca «{join}» en la app. Los testers que agregamos reciben 3 días de juego ilimitado en GamepadOS y CamOS Premium gratis hasta el 31 de diciembre. Los cupos son limitados.',
    wn: ['Únete a nuestros testers: prueba apps beta de Anekbit Labs con funciones Premium. Los testers que agregamos reciben 3 días de juego ilimitado en GamepadOS y CamOS Premium gratis hasta el 31 de diciembre.', 'Los botones Calificar y Enviar comentarios ya están en la pestaña "Play".', 'Configuración más ordenada.', 'Configuración ahora te explica por qué la vibración puede no funcionar en tu celular (ahorro de batería, modo silencio) y abre la página correcta.', 'Si una pantalla falla, verás Volver a abrir en lugar de una página en blanco.'] },
  'pt-BR': { loc: 'pt-BR',
    short: 'Controle para PC com baixa latência: Wi-Fi ou USB, giroscópio e editor de layouts.',
    lh: '20 IDIOMAS', lt: 'O app inteiro está disponível em 20 idiomas e segue por padrão o idioma do seu celular. Mude quando quiser em {settings} → {language}.',
    th: 'SEJA UM TESTER', tt: 'Quer testar apps beta da Anekbit Labs com recursos Premium? Toque em "{join}" no app. Os testers que adicionarmos ganham 3 dias de jogo ilimitado no GamepadOS e CamOS Premium grátis até 31 de dezembro. As vagas são limitadas.',
    wn: ['Entre para os testers: teste apps beta da Anekbit Labs com recursos Premium. Os testers que adicionarmos ganham 3 dias de jogo ilimitado no GamepadOS e CamOS Premium grátis até 31 de dezembro.', 'Os botões Avaliar e Enviar feedback agora estão na aba "Play".', 'Configurações mais organizadas.', 'As Configurações agora explicam por que a vibração pode não funcionar no seu celular (economia de bateria, modo silencioso) e abrem a página certa.', 'Se uma tela falhar, você vê Abrir de novo em vez de uma página em branco.'] },
  'pt-PT': { loc: 'pt-PT',
    short: 'Comando para PC com baixa latência: Wi-Fi ou USB, giroscópio e editor de layouts.',
    lh: '20 IDIOMAS', lt: 'A app inteira está disponível em 20 idiomas e segue por predefinição o idioma do telemóvel. Altere quando quiser em {settings} → {language}.',
    th: 'SEJA TESTER', tt: 'Quer experimentar apps beta da Anekbit Labs com funcionalidades Premium? Toque em "{join}" na app. Os testers que adicionarmos recebem 3 dias de jogo ilimitado no GamepadOS e CamOS Premium grátis até 31 de dezembro. As vagas são limitadas.',
    wn: ['Junte-se aos nossos testers: experimente apps beta da Anekbit Labs com funcionalidades Premium. Os testers que adicionarmos recebem 3 dias de jogo ilimitado no GamepadOS e CamOS Premium grátis até 31 de dezembro.', 'Os botões Avaliar e Enviar feedback estão agora no separador "Play".', 'Definições mais organizadas.', 'As Definições explicam agora porque é que a vibração pode não funcionar no telemóvel (poupança de bateria, modo silencioso) e abrem a página certa.', 'Se um ecrã falhar, vê Abrir novamente em vez de uma página em branco.'] },
  'fr-FR': { loc: 'fr-FR',
    short: 'Manette PC à faible latence : Wi-Fi ou USB, gyroscope et éditeur de dispositions.',
    lh: '20 LANGUES', lt: "Toute l'application est disponible en 20 langues et suit par défaut la langue de votre téléphone. Changez-la quand vous voulez dans {settings} → {language}.",
    th: 'DEVENEZ TESTEUR', tt: "Envie d'essayer les applis bêta d'Anekbit Labs avec des fonctions Premium ? Touchez « {join} » dans l'appli. Les testeurs que nous ajoutons reçoivent 3 jours de jeu illimité sur GamepadOS et CamOS Premium gratuit jusqu'au 31 décembre. Les places sont limitées.",
    wn: ["Rejoignez nos testeurs : essayez les applis bêta d'Anekbit Labs avec des fonctions Premium. Les testeurs que nous ajoutons reçoivent 3 jours de jeu illimité sur GamepadOS et CamOS Premium gratuit jusqu'au 31 décembre.", 'Les boutons Noter et Envoyer un avis sont maintenant sur l\'onglet "Play".', 'Réglages plus clairs.', "Les Réglages expliquent maintenant pourquoi la vibration peut ne pas fonctionner sur votre téléphone (économie d'énergie, mode silencieux) et ouvrent la bonne page.", "Si un écran plante, vous voyez Rouvrir au lieu d'une page blanche."] },
  'de-DE': { loc: 'de-DE',
    short: 'PC-Gamepad mit geringer Latenz: WLAN oder USB, Gyro-Lenkung und Layout-Editor.',
    lh: '20 SPRACHEN', lt: 'Die ganze App gibt es in 20 Sprachen, standardmäßig passend zur Sprache deines Handys. Ändere sie jederzeit unter {settings} → {language}.',
    th: 'WERDE TESTER', tt: 'Du möchtest Beta-Apps von Anekbit Labs mit Premium-Funktionen ausprobieren? Tippe in der App auf „{join}“. Tester, die wir aufnehmen, erhalten 3 Tage unbegrenzte Spielzeit in GamepadOS und CamOS Premium kostenlos bis zum 31. Dezember. Die Plätze sind begrenzt.',
    wn: ['Werde Tester: Probiere Beta-Apps von Anekbit Labs mit Premium-Funktionen aus. Tester, die wir aufnehmen, erhalten 3 Tage unbegrenzte Spielzeit in GamepadOS und CamOS Premium kostenlos bis zum 31. Dezember.', 'Die Schaltflächen Bewerten und Feedback senden sind jetzt im Tab „Play“.', 'Übersichtlichere Einstellungen.', 'Die Einstellungen erklären jetzt, warum die Vibration auf deinem Handy womöglich nicht funktioniert (Energiesparmodus, Stummschaltung), und öffnen die passende Seite.', 'Wenn ein Bildschirm ausfällt, siehst du Neu öffnen statt einer leeren Seite.'] },
  'it-IT': { loc: 'it-IT',
    short: 'Controller per PC a bassa latenza: Wi-Fi o USB, giroscopio ed editor di layout.',
    lh: '20 LINGUE', lt: "L'intera app è disponibile in 20 lingue e segue di default la lingua del telefono. Cambiala quando vuoi in {settings} → {language}.",
    th: 'DIVENTA TESTER', tt: "Vuoi provare le app beta di Anekbit Labs con funzioni Premium? Tocca «{join}» nell'app. I tester che aggiungiamo ricevono 3 giorni di gioco illimitato su GamepadOS e CamOS Premium gratis fino al 31 dicembre. I posti sono limitati.",
    wn: ["Unisciti ai nostri tester: prova le app beta di Anekbit Labs con funzioni Premium. I tester che aggiungiamo ricevono 3 giorni di gioco illimitato su GamepadOS e CamOS Premium gratis fino al 31 dicembre.", 'I pulsanti Valuta e Invia feedback ora sono nella scheda "Play".', 'Impostazioni più ordinate.', "Le Impostazioni ora spiegano perché la vibrazione potrebbe non funzionare sul telefono (risparmio batteria, modalità silenziosa) e aprono la pagina giusta.", 'Se una schermata si blocca, vedi Riapri invece di una pagina vuota.'] },
  'ru-RU': { loc: 'ru-RU',
    short: 'Геймпад для ПК с низкой задержкой: Wi-Fi или USB, гироруль и редактор раскладок.',
    lh: '20 ЯЗЫКОВ', lt: 'Всё приложение доступно на 20 языках и по умолчанию использует язык вашего телефона. Изменить его можно в любой момент: {settings} → {language}.',
    th: 'СТАНЬТЕ ТЕСТИРОВЩИКОМ', tt: 'Хотите попробовать бета-приложения Anekbit Labs с Premium-функциями? Нажмите «{join}» в приложении. Добавленные нами тестировщики получают 3 дня безлимитной игры в GamepadOS и CamOS Premium бесплатно до 31 декабря. Количество мест ограничено.',
    wn: ['Станьте тестировщиком: пробуйте бета-приложения Anekbit Labs с Premium-функциями. Добавленные нами тестировщики получают 3 дня безлимитной игры в GamepadOS и CamOS Premium бесплатно до 31 декабря.', 'Кнопки «Оценить» и «Отправить отзыв» теперь на вкладке «Play».', 'Настройки стали аккуратнее.', 'Настройки теперь объясняют, почему вибрация может не работать на вашем телефоне (экономия заряда, беззвучный режим), и открывают нужную страницу.', 'Если экран вдруг даст сбой, вы увидите «Открыть заново» вместо пустой страницы.'] },
  'uk': { loc: 'uk',
    short: 'Геймпад для ПК з низькою затримкою: Wi-Fi або USB, гіроруль і редактор розкладок.',
    lh: '20 МОВ', lt: 'Увесь застосунок доступний 20 мовами й за замовчуванням використовує мову вашого телефона. Змінити її можна будь-коли: {settings} → {language}.',
    th: 'СТАНЬТЕ ТЕСТУВАЛЬНИКОМ', tt: 'Хочете спробувати бета-застосунки Anekbit Labs із Premium-функціями? Натисніть «{join}» у застосунку. Тестувальники, яких ми додаємо, отримують 3 дні безлімітної гри в GamepadOS і CamOS Premium безкоштовно до 31 грудня. Кількість місць обмежена.',
    wn: ['Станьте тестувальником: пробуйте бета-застосунки Anekbit Labs із Premium-функціями. Тестувальники, яких ми додаємо, отримують 3 дні безлімітної гри в GamepadOS і CamOS Premium безкоштовно до 31 грудня.', 'Кнопки «Оцінити» і «Надіслати відгук» тепер на вкладці «Play».', 'Налаштування стали охайнішими.', 'Налаштування тепер пояснюють, чому вібрація може не працювати на вашому телефоні (економія заряду, беззвучний режим), і відкривають потрібну сторінку.', 'Якщо екран раптом дасть збій, ви побачите «Відкрити знову» замість порожньої сторінки.'] },
  'pl-PL': { loc: 'pl-PL',
    short: 'Pad do PC z niskim opóźnieniem: Wi-Fi lub USB, żyroskop i edytor układów.',
    lh: '20 JĘZYKÓW', lt: 'Cała aplikacja jest dostępna w 20 językach i domyślnie używa języka telefonu. Zmienisz go w każdej chwili w {settings} → {language}.',
    th: 'ZOSTAŃ TESTEREM', tt: 'Chcesz wypróbować aplikacje beta od Anekbit Labs z funkcjami Premium? Dotknij „{join}” w aplikacji. Testerzy, których dodamy, dostają 3 dni nielimitowanej gry w GamepadOS i CamOS Premium za darmo do 31 grudnia. Liczba miejsc jest ograniczona.',
    wn: ['Dołącz do testerów: wypróbuj aplikacje beta od Anekbit Labs z funkcjami Premium. Testerzy, których dodamy, dostają 3 dni nielimitowanej gry w GamepadOS i CamOS Premium za darmo do 31 grudnia.', 'Przyciski Oceń i Wyślij opinię są teraz na karcie „Play”.', 'Bardziej przejrzyste Ustawienia.', 'Ustawienia wyjaśniają teraz, dlaczego wibracje mogą nie działać na telefonie (oszczędzanie baterii, tryb cichy) i otwierają właściwą stronę.', 'Gdy ekran zawiedzie, zobaczysz Otwórz ponownie zamiast pustej strony.'] },
  'tr-TR': { loc: 'tr-TR',
    short: 'Düşük gecikmeli PC kumandası: Wi-Fi veya USB, jiroskop ve yerleşim düzenleyici.',
    lh: '20 DİL', lt: "Uygulamanın tamamı 20 dilde sunulur ve varsayılan olarak telefonunun dilini kullanır. İstediğin zaman {settings} → {language} bölümünden değiştirebilirsin.",
    th: 'TEST KULLANICISI OL', tt: "Anekbit Labs'in Premium özellikli beta uygulamalarını denemek ister misin? Uygulamada \"{join}\" öğesine dokun. Eklediğimiz test kullanıcıları 3 gün sınırsız GamepadOS oyun süresi ve 31 Aralık'a kadar ücretsiz CamOS Premium kazanır. Kontenjan sınırlıdır.",
    wn: ["Test kullanıcılarımıza katıl: Anekbit Labs'in Premium özellikli beta uygulamalarını dene. Eklediğimiz test kullanıcıları 3 gün sınırsız GamepadOS oyun süresi ve 31 Aralık'a kadar ücretsiz CamOS Premium kazanır.", 'Değerlendir ve Geri bildirim gönder düğmeleri artık "Play" sekmesinde.', 'Daha derli toplu Ayarlar.', 'Ayarlar artık telefonunda titreşimin neden çalışmayabileceğini (pil tasarrufu, sessiz mod) söylüyor ve doğru sayfayı açıyor.', 'Bir ekran bozulursa boş sayfa yerine Yeniden aç görürsün.'] },
  'vi': { loc: 'vi',
    short: 'Tay cầm PC độ trễ thấp: Wi-Fi hoặc USB, lái bằng con quay, trình chỉnh bố cục.',
    lh: '20 NGÔN NGỮ', lt: 'Toàn bộ ứng dụng có 20 ngôn ngữ và mặc định theo ngôn ngữ điện thoại của bạn. Bạn có thể đổi bất cứ lúc nào trong {settings} → {language}.',
    th: 'TRỞ THÀNH NGƯỜI THỬ NGHIỆM', tt: 'Muốn dùng thử ứng dụng beta của Anekbit Labs với tính năng Premium? Hãy chạm "{join}" trong ứng dụng. Người thử nghiệm do chúng tôi thêm vào sẽ được chơi GamepadOS không giới hạn 3 ngày và dùng CamOS Premium miễn phí đến 31 tháng 12. Số suất có hạn.',
    wn: ['Tham gia thử nghiệm: dùng thử ứng dụng beta của Anekbit Labs với tính năng Premium. Người thử nghiệm do chúng tôi thêm vào được chơi GamepadOS không giới hạn 3 ngày và dùng CamOS Premium miễn phí đến 31 tháng 12.', 'Nút Đánh giá và Gửi góp ý nay có ở tab "Play".', 'Cài đặt gọn gàng hơn.', 'Cài đặt nay cho bạn biết vì sao rung có thể không hoạt động trên điện thoại (tiết kiệm pin, chế độ im lặng) và mở đúng trang.', 'Nếu một màn hình gặp lỗi, bạn sẽ thấy Mở lại thay vì trang trống.'] },
  'th': { loc: 'th',
    short: 'จอยเกม PC หน่วงต่ำ ผ่าน Wi-Fi หรือ USB มีระบบเอียงเลี้ยวและตัวแก้ไขเลย์เอาต์',
    lh: '20 ภาษา', lt: 'แอปทั้งหมดมี 20 ภาษา และใช้ภาษาตามมือถือของคุณโดยค่าเริ่มต้น เปลี่ยนได้ทุกเมื่อที่ {settings} → {language}',
    th: 'มาเป็นผู้ทดสอบ', tt: 'อยากลองแอปเบต้าจาก Anekbit Labs ที่มีฟีเจอร์ Premium ไหม แตะ "{join}" ในแอป ผู้ทดสอบที่เราเพิ่มจะได้เล่น GamepadOS แบบไม่จำกัด 3 วัน และใช้ CamOS Premium ฟรีถึง 31 ธันวาคม จำนวนจำกัด',
    wn: ['เข้าร่วมเป็นผู้ทดสอบ: ลองแอปเบต้าจาก Anekbit Labs ที่มีฟีเจอร์ Premium ผู้ทดสอบที่เราเพิ่มจะได้เล่น GamepadOS แบบไม่จำกัด 3 วัน และใช้ CamOS Premium ฟรีถึง 31 ธันวาคม', 'ปุ่มให้คะแนนและส่งความคิดเห็นอยู่ที่แท็บ "Play" แล้ว', 'การตั้งค่าเป็นระเบียบขึ้น', 'การตั้งค่าจะบอกว่าเหตุใดการสั่นอาจไม่ทำงานบนมือถือ (โหมดประหยัดแบตเตอรี่ โหมดเงียบ) และเปิดหน้าที่ถูกต้องให้', 'หากหน้าจอล้มเหลว คุณจะเห็น เปิดอีกครั้ง แทนหน้าว่าง'] },
};

// Shorter wording where the first version went over Play's limits (short 80, what's new 500)
const SHORT_FIX = {
  'pt-BR': 'Controle para PC com baixa latência: Wi-Fi ou USB, giroscópio e layouts.',
  'pt-PT': 'Comando para PC com baixa latência: Wi-Fi ou USB, giroscópio e layouts.',
  'fr-FR': 'Manette PC à faible latence : Wi-Fi ou USB, gyroscope, éditeur de layouts.',
  uk: 'Геймпад для ПК з низькою затримкою: Wi-Fi чи USB, гіроруль, редактор розкладок.',
};
const WN1_FIX = {
  'es-ES': 'Únete a nuestros testers: si te añadimos, 3 días de juego ilimitado en GamepadOS y CamOS Premium gratis hasta el 31 de diciembre.',
  'es-419': 'Únete a nuestros testers: si te agregamos, 3 días de juego ilimitado en GamepadOS y CamOS Premium gratis hasta el 31 de diciembre.',
  'pt-BR': 'Entre para os testers: se adicionarmos você, 3 dias de jogo ilimitado no GamepadOS e CamOS Premium grátis até 31 de dezembro.',
  'pt-PT': 'Junte-se aos nossos testers: se o adicionarmos, 3 dias de jogo ilimitado no GamepadOS e CamOS Premium grátis até 31 de dezembro.',
  'fr-FR': "Rejoignez nos testeurs : si nous vous ajoutons, 3 jours de jeu illimité sur GamepadOS et CamOS Premium gratuit jusqu'au 31 décembre.",
  'de-DE': 'Werde Tester: Wenn wir dich aufnehmen, bekommst du 3 Tage unbegrenzte Spielzeit in GamepadOS und CamOS Premium kostenlos bis 31. Dezember.',
  'it-IT': 'Unisciti ai nostri tester: se ti aggiungiamo, 3 giorni di gioco illimitato su GamepadOS e CamOS Premium gratis fino al 31 dicembre.',
  'ru-RU': 'Станьте тестировщиком: если мы вас добавим, 3 дня безлимитной игры в GamepadOS и CamOS Premium бесплатно до 31 декабря.',
  uk: 'Станьте тестувальником: якщо ми вас додамо, 3 дні безлімітної гри в GamepadOS і CamOS Premium безкоштовно до 31 грудня.',
  'pl-PL': 'Dołącz do testerów: jeśli cię dodamy, 3 dni nielimitowanej gry w GamepadOS i CamOS Premium za darmo do 31 grudnia.',
  id: 'Gabung jadi penguji: jika kami tambahkan, 3 hari main GamepadOS tanpa batas dan CamOS Premium gratis sampai 31 Desember.',
};
for (const k in SHORT_FIX) T[k].short = SHORT_FIX[k];
for (const k in WN1_FIX) T[k].wn[0] = WN1_FIX[k];

const order = ['zh-CN', 'zh-TW', 'ja-JP', 'ko-KR', 'hi-IN', 'id', 'es-ES', 'es-419', 'pt-BR', 'pt-PT', 'fr-FR', 'de-DE', 'it-IT', 'ru-RU', 'uk', 'pl-PL', 'tr-TR', 'vi', 'th'];
const LANGNAME = { 'zh-CN': 'Chinese (Simplified)', 'zh-TW': 'Chinese (Traditional)', 'ja-JP': 'Japanese', 'ko-KR': 'Korean', 'hi-IN': 'Hindi', id: 'Indonesian', 'es-ES': 'Spanish (Spain)', 'es-419': 'Spanish (Latin America)', 'pt-BR': 'Portuguese (Brazil)', 'pt-PT': 'Portuguese (Portugal)', 'fr-FR': 'French', 'de-DE': 'German', 'it-IT': 'Italian', 'ru-RU': 'Russian', uk: 'Ukrainian', 'pl-PL': 'Polish', 'tr-TR': 'Turkish', vi: 'Vietnamese', th: 'Thai' };

function words(code) {
  if (!T[code].loc) return { join: 'Join as a tester', settings: 'Settings', language: 'Language' };
  const j = JSON.parse(fs.readFileSync(path.join(LOC, T[code].loc + '.json'), 'utf8').replace(/^﻿/, ''));
  for (const k of ['Join as a tester', 'Settings', 'Language']) if (!j[k]) throw new Error(`${code}: app translation of "${k}" is missing`);
  return { join: j['Join as a tester'], settings: j['Settings'], language: j['Language'] };
}
const fill = (s, w) => s.replace('{join}', w.join).replace('{settings}', w.settings).replace('{language}', w.language);

const problems = [];
const check = (code, what, text, max) => { if (text.length > max) problems.push(`${code} ${what}: ${text.length} > ${max}`); };
const sections = {};   // code -> {name, short, full}

for (const code of ['en-US', ...order]) {
  const file = path.join(HERE, code + '.md');
  let md = fs.readFileSync(file, 'utf8');
  const bom = md.charCodeAt(0) === 0xFEFF; if (bom) md = md.slice(1);
  const t = T[code], w = words(code);

  // 1. server name (exactly the two known places per file)
  const n = md.split('Gamepad Server').length - 1;
  if (n !== 0 && n !== 2) throw new Error(`${code}: expected 2 "Gamepad Server", found ${n}`);
  md = md.split('Gamepad Server').join('OSapp Server');

  // 2. short description (the line after "## Short description")
  md = md.replace(/(## Short description \(80 max\)\r?\n\r?\n)([^\r\n]*)/, (_, head) => head + t.short);

  // 3. new blocks before the 6th star heading (free to start)
  const lh = '★ ' + t.lh;
  if (!md.includes(lh)) {
    const stars = [...md.matchAll(/^★ .*$/gm)];
    if (stars.length < 8) throw new Error(`${code}: expected 8 star headings, found ${stars.length}`);
    const at = stars[5].index;
    md = md.slice(0, at) + `${lh}\n${fill(t.lt, w)}\n\n★ ${t.th}\n${fill(t.tt, w)}\n\n` + md.slice(at);
  }

  // en-US only: the name and the wording the Applyra check was run on
  if (code === 'en-US') {
    md = md.replace(/(## App name \(30 max\)\r?\n\r?\n)([^\r\n]*)/, (_, head) => head + 'GamepadOS: PC Phone Controller');
  }
  fs.writeFileSync(file, (bom ? '﻿' : '') + md, 'utf8');

  const name = /## App name \(30 max\)\r?\n\r?\n([^\r\n]*)/.exec(md)[1];
  const short = /## Short description \(80 max\)\r?\n\r?\n([^\r\n]*)/.exec(md)[1];
  const full = /## Full description \(4000 max\)\r?\n\r?\n([\s\S]*?)\s*$/.exec(md)[1];
  check(code, 'name', name, 30); check(code, 'short', short, 80); check(code, 'full', full, 4000);
  const wn = t.wn.map((x) => '• ' + x).join('\n');
  check(code, "what's new", wn, 500);
  sections[code] = { name, short, full, wn };
}

// Play Console "Import translations" file (same layout as the 2.0 one) and the release notes
let imp = 'GamepadOS - Google Play store listing translations, updated for 2.1.3 (2026-12-08). Drafts: have a native speaker check before upload.\nEach language below has three fields: App name, Short description, Full description. Use the text exactly as written.\n\n';
for (const code of order) {
  const s = sections[code];
  imp += `${'='.repeat(60)}\nLANGUAGE: ${LANGNAME[code]} - ${code}\n${'='.repeat(60)}\n\nApp name:\n${s.name}\n\nShort description:\n${s.short}\n\nFull description:\n${s.full}\n\n`;
}
fs.writeFileSync(OUT_IMPORT, '﻿' + imp, 'utf8');
const notesOrder = ['en-US', 'en-IN', ...order];
fs.writeFileSync(OUT_NOTES, notesOrder.map((c) => `<${c}>\n${sections[c === 'en-IN' ? 'en-US' : c].wn}\n</${c}>`).join('\n') + '\n', 'utf8');

console.log(problems.length ? 'PROBLEMS:\n' + problems.join('\n') : 'All limits OK.');
for (const code of ['en-US', ...order]) console.log(code.padEnd(6), 'short', String(sections[code].short.length).padStart(2), '| full', String(sections[code].full.length).padStart(4), "| new", String(sections[code].wn.length).padStart(3));
