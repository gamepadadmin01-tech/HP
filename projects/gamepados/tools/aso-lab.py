"""ASO lab: uses the Applyra API to find what people type on Google Play in our 21 markets and which app names score best.

    python tools/aso-lab.py run [--budget 9000]     all phases, continues where it stopped
    python tools/aso-lab.py names <file.json>       score own drafts: [{"lang": "...", "title": "...", "subtitle": "..."}, ...]
    python tools/aso-lab.py report                  writes the report from what is saved (no requests)
    python tools/aso-lab.py selftest                everything with made-up answers (no requests, no key)

Key: keys/applyra-api-key.txt (one line; the owner puts it there; never printed, never in git).
It only reads and scores. It never adds or removes tracked apps or words, and nothing goes to Google Play.
Limits of the API: 60 requests a minute, 10,000 a month. Paced at one per 1.1 s; stops at the budget. Scores run one at a time.
Every answer is kept in docs/aso/lab/answers.jsonl, so a request is never paid twice."""
import collections, concurrent.futures, itertools, json, os, re, sys, threading, time, urllib.error, urllib.parse, urllib.request

G = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); HP = os.path.dirname(os.path.dirname(G))
LAB = os.path.join(G, 'docs', 'aso', 'lab'); KEY = os.path.join(HP, 'keys', 'applyra-api-key.txt')
BASE = 'https://www.applyra.io/api/v1'; OURS = 'com.gamepad.client'; STORE = 'GPLAY'
TEST = len(sys.argv) > 1 and sys.argv[1] == 'selftest'
if TEST: LAB = os.path.join(os.environ.get('TEMP', '.'), 'aso-lab-selftest-%d' % os.getpid())
CACHE = os.path.join(LAB, 'answers.jsonl')

# language: (country, tracked app id or None, start of the app name, words to start from)
M = {
 'en-US': ('US', 633871, 'GamepadOS: ', 'gamepad|pc controller|joystick|game controller|phone as controller|virtual gamepad|steering wheel pc|wireless controller'),
 'en-IN': ('IN', 685348, 'GamepadOS: ', 'gamepad|pc controller|joystick|game controller|mobile gamepad|steering wheel|gamepad for pc|joystick for pc'),
 'hi-IN': ('IN', 685359, 'Gamepad: ', 'गेमपैड|जॉयस्टिक|कंट्रोलर|gamepad|joystick|pc controller|गेम कंट्रोलर|स्टीयरिंग'),
 'pt-BR': ('BR', 685370, 'Gamepad: ', 'gamepad|controle pc|joystick|controle de jogo|controle para pc|controle celular|volante pc|manete'),
 'tr-TR': ('TR', 685381, 'Gamepad: ', 'gamepad|oyun kolu|pc oyun kolu|joystick|kumanda|oyun kumandası|direksiyon|telefon gamepad'),
 'ru-RU': ('RU', 685392, 'Gamepad: ', 'геймпад|джойстик|контроллер|геймпад для пк|джойстик для пк|gamepad|руль для пк|телефон джойстик'),
 'es-419': ('MX', 685403, 'Gamepad: ', 'gamepad|control para pc|joystick|mando pc|control de juegos|control celular|volante pc|mando'),
 'id': ('ID', 685414, 'Gamepad: ', 'gamepad|stik pc|joystick|kontroler|gamepad pc|stik hp|controller game|setir pc'),
 'de-DE': ('DE', None, 'Gamepad: ', 'gamepad|pc controller|joystick|spiele controller|handy controller|controller für pc|lenkrad pc|gamepad pc'),
 'fr-FR': ('FR', None, 'Gamepad : ', 'manette|manette pc|gamepad|joystick|manette de jeu|manette téléphone|volant pc|contrôleur'),
 'it-IT': ('IT', None, 'Gamepad: ', 'gamepad|joypad|controller pc|joystick|joypad pc|controller telefono|volante pc|controller giochi'),
 'es-ES': ('ES', None, 'Gamepad: ', 'mando|mando pc|gamepad|joystick|mando para pc|mando movil|volante pc|control pc'),
 'pt-PT': ('PT', None, 'Gamepad: ', 'comando|comando pc|gamepad|joystick|comando para pc|comando jogos|volante pc|controlador'),
 'pl-PL': ('PL', None, 'Gamepad: ', 'pad|pad do pc|gamepad|joystick|kontroler|kontroler do gier|kierownica pc|pad telefon'),
 'ja-JP': ('JP', None, 'Gamepad: ', 'ゲームパッド|コントローラー|ジョイスティック|pc コントローラー|スマホ コントローラー|gamepad|パッド|ハンドル'),
 'ko-KR': ('KR', None, 'Gamepad: ', '게임패드|컨트롤러|조이스틱|pc 컨트롤러|pc 게임패드|gamepad|패드|레이싱 휠'),
 'zh-TW': ('TW', None, 'Gamepad：', '手把|搖桿|遊戲手把|電腦手把|虛擬手把|gamepad|手機搖桿|方向盤'),
 'zh-CN': ('SG', None, 'Gamepad：', '手柄|游戏手柄|虚拟手柄|电脑手柄|摇杆|gamepad|手机手柄|方向盘'),
 'th': ('TH', None, 'Gamepad: ', 'จอย|จอยเกม|จอย pc|คอนโทรลเลอร์|เกมแพด|gamepad|joystick|พวงมาลัย'),
 'uk': ('UA', None, 'Gamepad: ', 'геймпад|джойстик|контролер|геймпад для пк|джойстик для пк|gamepad|кермо для пк|телефон джойстик'),
 'vi': ('VN', None, 'Gamepad: ', 'tay cầm|tay cầm chơi game|gamepad|joystick|tay cầm pc|tay cầm điện thoại|vô lăng|tay cầm giả lập'),
}
# Applyra's code for a language where it differs from Google Play's
A = lambda lang: {'id': 'id-ID', 'th': 'th-TH', 'uk': 'uk-UA', 'vi': 'vi-VN'}.get(lang, lang)
# Names of other companies and their machines, words Google refuses in an app name, and things our app does not do
# (tester, mapper, games ...): never in our texts.
BLOCK = re.compile(r'\b(ps ?[1-5]|psp|playstation|play ?station|dual ?(shock|sense)|x ?box|xinput|nintendo|switch|wii|joy-?con|steam|sony|microsoft|logitech|razer|gamesir|ipega|8bitdo|mocute|flydigi|mantis|panda|octopus|geforce|luna|stadia|roblox|minecraft|fortnite|gta|fifa|efootball|pubg|free ?fire|bgmi|cod|samsung|xiaomi|redmi|poco|lg|sega|atari|ppsspp|dolphin|retroarch|citra|yuzu|monect|kinoconsole|moonlight|parsec|ferrari|forza|assetto|euro truck|free|best|top|new|#1|gratis|kostenlos|gratuit|ücretsiz|бесплатно|無料|무료|免费|免費|miễn phí|ฟรี|mod|apk|hack|tv|android tv|fire ?tv|roku|bluetooth|ble|ios|iphone|mac|tester|test|mapper|mapping|remapper|key ?mapper|gps|netflix|makeover|receiver|emu|emulators?|browser|connector|fishstix|vibration|calibration|games|jogos|juegos|jeux|spiele|giochi|игры|ігри|oyunlar[ıi]?)\b', re.I)
APPWORD = re.compile(r'game ?pad|joy ?(stick|pad|con)|controll?er|gyro|steering|manette|mando|volante|kumanda|oyun kolu|геймпад|джойстик|контрол|руль|гейм|手柄|手把|搖桿|摇杆|ゲームパッド|コントローラ|게임패드|컨트롤러|조이스틱|kontroler|\bpad\b|comando|จอย|tay cầm|गेमपैड|कंट्रोलर|जॉयस्टिक|stik', re.I)

def load():
    seen = {}
    if os.path.exists(CACHE):
        for line in open(CACHE, encoding='utf-8'):
            try: r = json.loads(line); seen[r['k']] = r['d']
            except ValueError: pass                                  # half a line after a power cut
    return seen
class Stop(Exception): pass
seen, sent, budget, key, last = {}, 0, 9000, '', 0.0
LOCK = threading.RLock()                                              # five markets at once share the pace, the budget and the file
def answers():
    with LOCK: return list(seen.items())

def fake(method, path, body, q):
    """Made-up answers for the selftest, shaped like the documented ones."""
    if 'autocomplete' in path: return {'suggestions': [q['prefix'] + x for x in ('', ' pc', ' game', ' xbox', ' wifi')]}
    if 'inspect' in path:
        h = sum(map(ord, q['keyword'])); return {'keyword': q['keyword'], 'traffic_score': h % 80, 'difficulty_score': h % 60, 'ranking': [{'rank': i + 1, 'app_id': OURS if i == h % 20 else 'a%d' % i, 'title': 'Gamepad %d' % i} for i in range(20)]}
    t = body.get('title', ''); return {'aso_health': {'global': 50 + len(set(t.lower().split())), 'coverage': 60, 'targeting': 50, 'appeal': 40}, 'lost_phrases': []}

def call(method, path, body=None, q=None):
    """One request, paced and remembered. Returns None when Applyra cannot answer this one."""
    global sent, last
    k = json.dumps([method, path, body, q], ensure_ascii=False, sort_keys=True)
    if k in seen: return seen[k]
    for attempt in range(6):
        with LOCK:
            if sent >= budget: raise Stop('the budget of this run is used')
            wait = 1.1 - (time.time() - last)
            if wait > 0 and not TEST: time.sleep(wait)
            last = time.time(); sent += 1
        try:
            if TEST: d = fake(method, path, body, q)
            else:
                url = BASE + path + ('?' + urllib.parse.urlencode(q) if q else '')
                req = urllib.request.Request(url, method=method, data=json.dumps(body).encode() if body else None,
                    headers={'X-API-Key': key, 'Content-Type': 'application/json', 'User-Agent': 'aso-lab/1.0'})
                d = json.loads(urllib.request.urlopen(req, timeout=90).read()).get('data')
            break
        except urllib.error.HTTPError as e:
            try: err = json.loads(e.read())
            except ValueError: err = {}
            code = err.get('code', '')
            if e.code in (401, 402) or code in ('PLAN_REQUIRED', 'CONTACT_SUPPORT'): raise Stop(f'Applyra refused the key or the plan: {e.code} {code}')
            if 'QUOTA' in code: raise Stop('the monthly quota is used up: ' + code)
            if e.code in (400, 404): print(f'refused {e.code}: {str(err.get("error"))[:150]} {path} {q or ""}', flush=True); d = None; break
            time.sleep(min(120, max(int(e.headers.get('Retry-After') or 0), 5 * 2 ** attempt)))
        except (OSError, ValueError): time.sleep(5 * 2 ** attempt)     # no internet for a moment
    else: return None                                                    # not remembered: tried again next time
    with LOCK, open(CACHE, 'a', encoding='utf-8') as f:
        seen[k] = d
        f.write(json.dumps({'k': k, 'd': d}, ensure_ascii=False) + '\n')
    return d

def suggest(lang, prefix):
    c = M[lang][0]; d = call('GET', '/autocomplete', q={'store': STORE, 'country': c, 'lang': A(lang), 'prefix': prefix[:60]})
    return [s if isinstance(s, str) else s.get('keyword', '') for s in (d or {}).get('suggestions', [])]
def inspect(lang, word):
    return call('GET', '/keywords/inspect', q={'keyword': word, 'store': STORE, 'country': M[lang][0], 'lang': A(lang)})
def simulate(lang, title=None, subtitle=None, description=None):
    c, app, *_ = M[lang]
    body = {'app_id': app} if app else {'store': STORE, 'country': c, 'lang': A(lang), 'context': {'rating': None, 'rating_count': 0, 'screenshots': 16, 'days_since_update': 1, 'language_count': 20}}
    for f, v in (('title', title), ('subtitle', subtitle), ('description', description)):
        if v: body[f] = v
    return call('POST', '/metadata/simulate', body=body)

def texts():
    """Our prepared 2.2.1 texts: {language: (name, short, full)}. English for India is the default text."""
    p = os.path.join(G, 'releases', '2026-12-30_GamepadOS-2.2.1_code88', 'UPLOAD-2.2.1', '1-GOOGLE-PLAY', '2-LISTING-import-20-languages.txt')
    raw = open(p, encoding='utf-8-sig').read().replace('\r\n', '\n'); out = {}
    for part in re.split(r'=+\nLANGUAGE: ', raw)[1:]:
        code = re.search(r'PLAY LANGUAGE CODE: (\S+)', part).group(1)
        out[code] = tuple(re.search(h + r':\n(.*?)(?=\n\n(?:Short description|Full description):|\Z)', part, re.S).group(1).strip() for h in ('App name', 'Short description', 'Full description'))
    out['en-IN'] = out['en-US']; return out

clean = lambda s: re.sub(r'\s+', ' ', s.strip().lower())
fits = lambda s, n: len(s.encode('utf-16-le')) // 2 <= n
def relevant(d):
    """People who type this want an app like ours: at least 3 of the first 10 results are gamepad apps."""
    return sum(bool(APPWORD.search(a.get('title') or '')) for a in (d.get('ranking') or [])[:10]) >= 3
def rank(d): return next((a['rank'] for a in d.get('ranking') or [] if a['app_id'] == OURS), None)
def worth(d): return (d.get('traffic_score') or 0) * (100 - (d.get('difficulty_score') or 0)) / 100

def phase_words(lang, deep, most):
    """What people type: suggestions for our start words, then for those with each letter, then for what came back."""
    seeds = [clean(x) for x in M[lang][3].split('|')]; found = collections.Counter(seeds); used = set()
    letters = 'abcdefghijklmnopqrstuvwxyz' if not re.search(r'[^\x00-\u024f]', seeds[0]) else 'pgwu'
    queue = seeds + [f'{s} {c}' for s in seeds[:2] for c in letters]
    for prefix in queue[:deep]:
        used.add(prefix)
        for s in suggest(lang, prefix): found[clean(s)] += 1
    for prefix in [w for w, _ in found.most_common() if w not in used and not BLOCK.search(w)][:deep // 2]:
        for s in suggest(lang, prefix): found[clean(s)] += 1
    words = [w for w, _ in found.most_common() if w and not BLOCK.search(w) and len(w) <= 40]
    for w in words[:most]: inspect(lang, w)
def inspected(lang):
    out = {}
    for k, d in answers():
        m, p, b, q = json.loads(k)
        if p == '/keywords/inspect' and q['lang'] == A(lang) and d: out[q['keyword']] = d
    return out
def good(lang):
    return sorted(((w, d) for w, d in inspected(lang).items() if not BLOCK.search(w) and relevant(d)), key=lambda x: -worth(x[1]))
def phase_names(lang, most):
    """App names made of phrases people really type: one phrase, two phrases, a phrase and a word."""
    start = M[lang][2]; simulate(lang); t = texts().get(lang)
    if t: simulate(lang, *t[:2]); simulate(lang, *t)
    cap = lambda p: ' '.join('PC' if w == 'pc' else 'USB' if w == 'usb' else w[:1].upper() + w[1:] for w in p.split())
    top = [w for w, _ in good(lang)][:40]; single = [w for w in dict.fromkeys(x for p in top for x in p.split()) if len(w) > 1][:16]
    names, sets = [], set()
    combos = itertools.chain(((p,) for p in top), itertools.combinations(top[:18], 2), ((p, w) for p in top[:14] for w in single), itertools.combinations(top[:8], 3))
    for c in combos:
        words = list(dict.fromkeys(x for p in c for x in p.split())); bag = frozenset(words) - {'gamepad'}
        name = start + cap(' '.join(w for w in words if w != 'gamepad' or start.startswith('GamepadOS')))
        if bag and fits(name, 30) and bag not in sets: sets.add(bag); names.append(name)
    for n in names[:most]: simulate(lang, title=n)

def report():
    with LOCK: write_report()
def write_report():
    lines = ['# ASO lab: results', '', f'Made {time.strftime("%Y-%m-%d %H:%M")} from {len(seen)} Applyra answers. Points are Applyra\'s estimate of how well a text fits what people search, no promise of installs.', '']
    table = {}
    for lang in M:
        words, sims, base = good(lang), [], None
        for k, d in answers():
            m, p, b, q = json.loads(k)
            if p != '/metadata/simulate' or not d: continue
            if (b.get('app_id') or b.get('lang')) != (M[lang][1] or A(lang)): continue
            own = (b.get('title'), b.get('subtitle'), 'full text too' if b.get('description') else '')
            if not any(own): base = d['aso_health']['global']
            else: sims.append((d['aso_health']['global'], own, [x.get('text', x) if isinstance(x, dict) else x for x in d.get('lost_phrases') or []]))
        sims.sort(key=lambda x: -x[0]); table[lang] = {'live': base, 'best': sims[:12], 'words': [(w, d['traffic_score'], d['difficulty_score'], rank(d)) for w, d in words[:25]]}
        lines += [f'## {lang}', '', f'Live or empty listing: {base}. Drafts scored: {len(sims)}. Words checked: {len(inspected(lang))}, fitting us: {len(words)}.', '', '| Points | Draft | Phrases lost |', '|---|---|---|']
        lines += [f'| {g} | {" / ".join(x for x in o if x)} | {", ".join(map(str, l))[:80]} |' for g, o, l in sims[:12]]
        lines += ['', '| People type | Searched | Hard | Our place |', '|---|---|---|---|'] + [f'| {w} | {a} | {b} | {r or "not in 20"} |' for w, a, b, r in table[lang]['words']] + ['']
    open(os.path.join(LAB, 'report.md'), 'w', encoding='utf-8', newline='\n').write('\n'.join(lines))
    json.dump(table, open(os.path.join(LAB, 'summary.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

def main():
    global seen, budget, key
    os.makedirs(LAB, exist_ok=True); seen = load(); what = sys.argv[1] if len(sys.argv) > 1 else 'report'
    if '--budget' in sys.argv: budget = int(sys.argv[sys.argv.index('--budget') + 1])
    if what in ('run', 'names'):
        key = open(KEY, encoding='utf-8-sig').read().strip() if os.path.exists(KEY) else ''
        if not key: sys.exit('No key in keys/applyra-api-key.txt')
        u = call('GET', '/account/usage', q={'t': str(int(time.time()))}) or {}; used = u.get('usage', {}).get('api_requests'); limit = u.get('limits', {}).get('api_requests_per_month')
        if used is None or limit is None: sys.exit('Applyra did not say how much is used; stopped')
        budget = min(budget, limit - used - 150); print(f'used {used} of {limit}; this run may send {budget}', flush=True)
    try:
        if what in ('run', 'selftest'):
            small = what == 'selftest'
            # Applyra scores one draft at a time ("Too many simulations at once", seen 30 Dec): four workers collect words, this
            # one thread scores the names of each market as soon as its words are there.
            for deep, words, names in ((6, 8, 5),) if small else ((60, 60, 70), (90, 110, 200)):
                with concurrent.futures.ThreadPoolExecutor(4) as pool:
                    jobs = {pool.submit(phase_words, lang, deep, words): lang for lang in M}
                    for job in concurrent.futures.as_completed(jobs):
                        lang = jobs[job]
                        try: job.result(); phase_names(lang, names)
                        except Stop: pool.shutdown(wait=False, cancel_futures=True); raise
                        report(); print(f'{time.strftime("%H:%M")} {lang}: {sent} sent, {len(good(lang))} fitting words', flush=True)
        elif what == 'names':
            for d in json.load(open(sys.argv[2], encoding='utf-8')): simulate(d['lang'], d.get('title'), d.get('subtitle'), d.get('description'))
    except Stop as e: print('stopped:', e, flush=True)
    report(); print(f'done: {sent} requests sent, {len(seen)} answers kept. {os.path.join(LAB, "report.md")}', flush=True)
main()
