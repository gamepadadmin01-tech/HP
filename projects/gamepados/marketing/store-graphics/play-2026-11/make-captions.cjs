// Writes captions.<lang>.json (the headlines on the store screenshots) for the six priority languages. Run: node make-captions.cjs
// Same 8 shots as captions.en.json. {braces} = the orange words. {seewhy} is filled from the app's own translation of "See why?".
// Drafts: have a native speaker check the headlines before upload.
const fs = require('fs'), path = require('path');
const LOC = path.join(__dirname, '../../../apps/controller-ui/src/app/i18n/locales');
const FILES = ['controller', 'home', 'connect', 'racing', 'editor', 'settings', 'why', 'plans'];
const SHAPES = ['landscape', 'portrait', 'portrait', 'landscape', 'landscape', 'portrait', 'portrait', 'portrait'];
const C = {
  'hi-IN': [
    ['आपका फ़ोन बना {PC गेमपैड}', 'हाथ में रखे फ़ोन से PC गेम खेलें।'],
    ['तैयार {लेआउट}', 'लेआउट पर टैप करें और खेलें। स्टैंडर्ड और रेसिंग पहले से मौजूद।'],
    ['{Wi-Fi} या {USB}', 'अपने PC पर कोड स्कैन करें। कम लेटेंसी, बिना डोंगल।'],
    ['झुकाकर {स्टीयर} करें', 'रेसिंग गेम के लिए गायरो स्टीयरिंग।'],
    ['बनाएँ अपना {लेआउट}', 'बटन, स्टिक और टचपैड को हिलाएँ, बड़ा-छोटा करें और जोड़ें।'],
    ['हर {स्टिक} को ट्यून करें', 'स्टीयरिंग, राइट स्टिक की संवेदनशीलता और वाइब्रेशन, अपने तरीके से।'],
    ['PC जवाब न दे तो {मदद}', '“{seewhy}” संभावित कारण क्रम से दिखाता है।'],
    ['शुरू करें {मुफ़्त}', 'मुफ़्त प्ले टाइम, और विज्ञापन सिर्फ़ तब जब आप खुद देखना चाहें।'],
  ],
  'es-419': [
    ['Tu celular ya es un {control para PC}', 'Juega en PC con el celular que ya tienes en la mano.'],
    ['{Diseños} listos para usar', 'Toca un diseño y juega. Estándar y Carreras incluidos.'],
    ['{Wi-Fi} o {USB}', 'Escanea el código en tu PC. Baja latencia, sin receptor.'],
    ['Inclina para {girar}', 'Dirección con giroscopio para juegos de carreras.'],
    ['Crea tu propio {diseño}', 'Mueve, cambia el tamaño y agrega botones, palancas y un touchpad.'],
    ['Ajusta cada {palanca}', 'Dirección, sensibilidad de la palanca derecha y vibración, a tu manera.'],
    ['Ayuda cuando la PC {no responde}', '“{seewhy}” muestra las causas probables, en orden.'],
    ['{Gratis} para empezar', 'Tiempo de juego gratis, y anuncios solo cuando tú decides verlos.'],
  ],
  'pt-BR': [
    ['Seu celular agora é um {controle de PC}', 'Jogue no PC com o celular que já está na sua mão.'],
    ['{Layouts} prontos', 'Toque em um layout e jogue. Padrão e Corrida já incluídos.'],
    ['{Wi-Fi} ou {USB}', 'Escaneie o código no PC. Baixa latência, sem dongle.'],
    ['Incline para {pilotar}', 'Direção por giroscópio para jogos de corrida.'],
    ['Monte seu próprio {layout}', 'Mova, redimensione e adicione botões, analógicos e um touchpad.'],
    ['Ajuste cada {analógico}', 'Direção, sensibilidade do analógico direito e vibração, do seu jeito.'],
    ['Ajuda quando o PC {não responde}', '“{seewhy}” mostra as causas prováveis, em ordem.'],
    ['{Grátis} para começar', 'Tempo de jogo grátis, e anúncios só quando você escolhe assistir.'],
  ],
  'id': [
    ['HP kamu kini jadi {gamepad PC}', 'Main game PC dengan HP yang sudah ada di tanganmu.'],
    ['{Tata letak} siap pakai', 'Ketuk tata letak lalu main. Standar dan Balap sudah tersedia.'],
    ['{Wi-Fi} atau {USB}', 'Pindai kode di PC kamu. Latensi rendah, tanpa dongle.'],
    ['Miringkan untuk {menyetir}', 'Setir giroskop untuk game balap.'],
    ['Buat {tata letak} sendiri', 'Geser, ubah ukuran, dan tambah tombol, stik, serta touchpad.'],
    ['Atur setiap {stik}', 'Setir, sensitivitas stik kanan, dan getaran sesuai seleramu.'],
    ['Bantuan saat PC {tidak merespons}', '“{seewhy}” menunjukkan kemungkinan penyebab, berurutan.'],
    ['{Gratis} untuk mulai', 'Waktu main gratis, dan iklan hanya saat kamu memilih menontonnya.'],
  ],
  'tr-TR': [
    ['Telefonun artık bir {PC kumandası}', 'Elindeki telefonla PC oyunları oyna.'],
    ['Hazır {düzenler}', 'Bir düzene dokun ve oyna. Standart ve Yarış hazır.'],
    ['{Wi-Fi} veya {USB}', "PC'deki kodu tara. Düşük gecikme, alıcı yok."],
    ['Eğerek {direksiyon} çevir', 'Yarış oyunları için jiroskop direksiyon.'],
    ['Kendi {düzenini} oluştur', 'Düğmeleri, çubukları ve dokunmatik paneli taşı, boyutlandır, ekle.'],
    ['Her {çubuğu} ayarla', 'Direksiyon, sağ çubuk hassasiyeti ve titreşim, senin tarzında.'],
    ['PC {yanıt vermediğinde} yardım', '“{seewhy}” olası nedenleri sırayla gösterir.'],
    ['{Ücretsiz} başla', 'Ücretsiz oyun süresi; reklamlar yalnızca sen izlemeyi seçince.'],
  ],
  'ru-RU': [
    ['Ваш телефон теперь {геймпад для ПК}', 'Играйте в ПК-игры с телефоном, который уже у вас в руках.'],
    ['Готовые {раскладки}', 'Выберите раскладку и играйте. Стандартная и гоночная уже есть.'],
    ['{Wi-Fi} или {USB}', 'Отсканируйте код на ПК. Низкая задержка, без адаптера.'],
    ['Наклоняйте, чтобы {рулить}', 'Гироруль для гоночных игр.'],
    ['Создайте свою {раскладку}', 'Перемещайте, меняйте размер, добавляйте кнопки, стики и тачпад.'],
    ['Настройте каждый {стик}', 'Руль, чувствительность правого стика и вибрация — как вам удобно.'],
    ['Помощь, когда ПК {не отвечает}', '«{seewhy}» показывает вероятные причины по порядку.'],
    ['{Бесплатно} для начала', 'Бесплатное игровое время, а реклама — только если вы сами решите её посмотреть.'],
  ],
};
for (const [lang, rows] of Object.entries(C)) {
  const j = JSON.parse(fs.readFileSync(path.join(LOC, lang + '.json'), 'utf8').replace(/^﻿/, ''));
  const seewhy = (j['See why?'] || 'See why?').replace(/\?$/, '?');
  const shots = rows.map(([title, sub], i) => ({ file: FILES[i], shape: SHAPES[i], title: title.replace('{seewhy}', seewhy), sub: sub.replace('{seewhy}', seewhy) }));
  fs.writeFileSync(path.join(__dirname, `captions.${lang}.json`), JSON.stringify({ lang, shots }, null, 2) + '\n', 'utf8');
  console.log('captions.' + lang + '.json', shots.length, 'shots; See why? =', seewhy);
}
