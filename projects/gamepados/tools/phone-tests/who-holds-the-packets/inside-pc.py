"""Reads what inside-pc.ps1 recorded: python inside-pc.py <folder>. Are the phone's packets already in bundles when the Wi-Fi driver hands them over, and how long do they take from there up through Windows?"""
import re, sys, collections
t = open(sys.argv[1] + '/cap.txt', encoding='utf-16').read().splitlines(); q = lambda v, p: sorted(v)[int(p * (len(v) - 1))] if v else float('nan')
H = re.compile(r'^\[(\d+)\]\S+?::\S+ (\d+):(\d+):([\d.]+) \[Microsoft-Windows-PktMon\] PktGroupId (\d+), PktNumber (\d+), .*Direction (\w+) , Type (\w+) , Component (\d+), Edge (\d+)')
S = collections.defaultdict(list); names = {}
for l in t:
    m = H.match(l)
    if m: S[(m[7], int(m[9]), int(m[10]))].append((int(m[2]) * 3600 + int(m[3]) * 60 + float(m[4]), int(m[1])))
    m = re.search(r'\] Component (\d+), Type (\w+) , Name ([^,]+), (.*)$', l)
    if m: names[int(m[1])] = f'{m[3]} ({m[4].strip()})'
for d in ('Rx', 'Tx'):
    print('=== from the phone' if d == 'Rx' else '=== to the phone')
    K = sorted((k for k in S if k[0] == d), key=lambda k: S[k][0][0]); base = [a for a, _ in S[K[0]]] if K else []
    for k in K:
        v = [a for a, _ in S[k]]; g = []; z = v[0]
        for a, b in zip(v, v[1:]):
            if b - a > .003: g.append((b - z) * 1000); z = b
        same = len(v) == len(base); up = [(b - a) * 1e6 for a, b in zip(base, v)] if same else []
        print('stage %3d.%d %-62s n %5d | gap typical %5.1f p95 %5.1f ms | after the first stage typical %s us' % (k[1], k[2], names.get(k[1], '?')[:62], len(v), q(g, .5), q(g, .95), '%.0f, p99 %.0f, max %.0f' % (q(up, .5), q(up, .99), max(up)) if up else '-'))
    if K and d == 'Rx':
        v = [a for a, _ in S[K[0]]]; z = [v[0]] + [b for a, b in zip(v, v[1:]) if b - a > .003]; h = collections.Counter(round((b - a) * 1000) for a, b in zip(z, z[1:])); print('gaps between bundles at the driver, ms: count', sorted(h.items())); print('processors:', collections.Counter(c for _, c in S[K[0]]).most_common(4))
        tx = sorted(a for k in S if k[0] == 'Tx' and k[1] == K[0][1] for a, _ in S[k])
        import bisect
        if tx: w = [(a - tx[bisect.bisect_left(tx, a) - 1]) * 1000 for a in z if bisect.bisect_left(tx, a)]; print('ms from the last packet we SENT to the next bundle: typical %.1f p25 %.1f p75 %.1f' % (q(w, .5), q(w, .25), q(w, .75)))
