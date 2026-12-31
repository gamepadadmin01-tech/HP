"""Check the three release files before they are archived or uploaded.   python tools/check-release.py 2.2.0 86 [archive folder]

Reads the finished files (Google Play AAB, website APK, Uptodown APK) in app/build/outputs, not the settings they were
built with: version, signing key, the right app page in each, live ad ids only where they belong, no test build switched
on, 16 KB native libraries. With an archive folder (releases/...) it reads the files there instead: do that right before an upload. Prints one line per check; exit code 1 if anything is wrong.
"""
import glob, hashlib, os, re, struct, subprocess, sys, zipfile

G = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))            # projects/gamepados
APP = os.path.join(G, 'apps', 'android-client', 'app')
OUT = os.path.join(APP, 'build', 'outputs')
UI = os.path.join(G, 'apps', 'controller-ui')
BT = sorted(glob.glob(os.path.join(os.path.dirname(os.path.dirname(G)), 'toolchain', 'android-sdk', 'build-tools', '*')))[-1]
JDK = os.path.join(G, 'tools', 'jdk', 'jdk-17.0.20.1+1')
KEY = '7088dcfe'                                                            # start of the release key's SHA-1
FILES = {
    'play': os.path.join(OUT, 'bundle', 'playstoreRelease', 'app-playstore-release.aab'),
    'website': os.path.join(OUT, 'apk', 'direct', 'release', 'app-direct-release.apk'),
    'uptodown': os.path.join(OUT, 'apk', 'uptodown', 'release', 'app-uptodown-release.apk'),
}
version, code = sys.argv[1], sys.argv[2]
if len(sys.argv) > 3:
    FILES = {k: glob.glob(os.path.join(sys.argv[3], f'*{k}*.{"aab" if k == "play" else "apk"}'))[0] for k in FILES}
bad = 0

def check(ok, what):
    global bad
    bad += not ok
    print(('  ok    ' if ok else '  WRONG ') + what)

def run(*cmd):
    r = subprocess.run(cmd, capture_output=True, text=True, errors='replace', env={**os.environ, 'JAVA_HOME': JDK})
    return r.returncode, r.stdout + r.stderr

def lowest_alignment(so):
    """The smallest page alignment of a 64-bit library's loadable parts (Google Play wants 16384 or more)."""
    off, size, n = struct.unpack_from('<Q', so, 32)[0], struct.unpack_from('<H', so, 54)[0], struct.unpack_from('<H', so, 56)[0]
    return min(struct.unpack_from('<Q', so, off + i * size + 48)[0] for i in range(n) if struct.unpack_from('<I', so, off + i * size)[0] == 1)

pages = {k: open(os.path.join(UI, d, 'index.html'), 'rb').read() for k, d in (('shop', 'dist'), ('play', 'dist-play'))}
for name, path in FILES.items():
    print(f'{name}: {os.path.getsize(path) / 1e6:.2f} MB')
    z = zipfile.ZipFile(path)
    names = z.namelist()
    play, base = name == 'play', 'base/' if name == 'play' else ''
    code_bytes = b''.join(z.read(n) for n in names if re.search(r'classes\d*\.dex$', n))
    libs = {n: z.read(n) for n in names if n.endswith('.so')}
    manifest = z.read(base + 'manifest/AndroidManifest.xml' if play else 'AndroidManifest.xml')
    if play:
        check(b'versionCode\x1a' + bytes([len(code)]) + code.encode() in manifest and b'versionName\x1a' + bytes([len(version)]) + version.encode() in manifest, f'version {version} ({code})')
        check(b'package\x1a\x12com.gamepad.client' in manifest, 'package com.gamepad.client')
        _, cert = run(os.path.join(JDK, 'bin', 'keytool.exe'), '-printcert', '-jarfile', path)
        cert = cert.replace(':', '').lower()
        debuggable = b'debuggable' in manifest
    else:
        _, badge = run(os.path.join(BT, 'aapt2.exe'), 'dump', 'badging', path)
        check(f"name='com.gamepad.client' versionCode='{code}' versionName='{version}'" in badge, f'com.gamepad.client {version} ({code})')
        rc, cert = run(os.path.join(JDK, 'bin', 'java.exe'), '-jar', os.path.join(BT, 'lib', 'apksigner.jar'), 'verify', '--print-certs', path)
        debuggable = 'application-debuggable' in badge
        rc, _ = run(os.path.join(BT, 'zipalign.exe'), '-c', '-P', '16', '4', path)
        check(rc == 0, 'zip aligned, native libraries on 16 KB pages')
    check(KEY in cert, 'signed with the release key')
    check(not debuggable, 'not debuggable')
    page = z.read(base + 'assets/dist/index.html')
    check(page == pages['play' if play else 'shop'], 'the app page just built' + (' for Google Play' if play else ''))
    check((b'razorpay' in page.lower()) != play, 'no Razorpay in it' if play else 'Razorpay in it')
    everything = code_bytes + manifest
    check(b'3940256099942544' not in everything, "none of Google's test ad ids")
    check((b'2095058092' in code_bytes) == play, 'live AdMob rewarded id ' + ('present' if play else 'absent (Unity ads here)'))
    tests = [t for t, there in (('tilt test', b'tilt.rec' in code_bytes), ('scanner test', b'codescanner' in everything),
                                ('link test', any(b'linktest' in b.lower() for b in libs.values()))) if there]
    check(not tests, 'no test switches' + (f' (found: {", ".join(tests)})' if tests else ''))
    check(b'GamepadOS touch' in code_bytes, 'fast-touch window in it')
    check(b'touch-window-v1' in code_bytes and b'samsung' in code_bytes, 'fast-touch window kept off Samsung phones (it crashed there in 2.2.0 and 2.2.1)')
    check(any(n.endswith('baseline.prof') for n in names), 'start-up profile in it')
    low = {n: lowest_alignment(b) for n, b in libs.items() if '64' in n.split('/')[-2]}
    check(bool(low) and min(low.values()) >= 16384, f'{len(low)} 64-bit libraries, 16 KB pages')
print('ALL GOOD' if not bad else f'{bad} WRONG: do not upload')
sys.exit(1 if bad else 0)
