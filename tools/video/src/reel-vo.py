# Telugu voice-over for the Telugu reels: one spoken line per caption or card, fitted to its segment, mixed over the reel's music.
import json, base64, subprocess, urllib.request, hashlib, os, math
S = os.path.dirname(os.path.abspath(__file__))
SAY = [  # spoken forms of on-screen text
 ('LATE 24 MIN', 'LATE, ఇరవై నాలుగు నిమిషాలు'), ('EARLY 20 MIN', 'EARLY, ఇరవై నిమిషాలు'), ('ON TIME', 'ఆన్ టైమ్'),
 ('+ Add DEMO0005 నొక్కండి', 'Add నొక్కండి'), ('✓', 'టిక్'), ('10+ నిమిషాల', 'పది నిమిషాల కంటే'), ('10 నిమిషాల', 'పది నిమిషాల'),
 ('Demo · General: ఉదయం 9 నుంచి సాయంత్రం 6', 'జనరల్ షిఫ్ట్: ఉదయం తొమ్మిది నుంచి సాయంత్రం ఆరు'),
 ('ఉదయం 8:56', 'ఉదయం ఎనిమిది యాభై ఆరు'), ('ఉదయం 9:24', 'ఉదయం తొమ్మిది ఇరవై నాలుగు'), ('సాయంత్రం 5:40', 'సాయంత్రం ఐదు నలభై'),
 ('సాయంత్రం 6:05', 'సాయంత్రం ఆరు ఐదు'), ('మొత్తం 20 ఎంట్రీలు', 'మొత్తం ఇరవై ఎంట్రీలు'), ('4 మంది', 'నలుగురు'),
 ('4 ఎంట్రీలు', 'నాలుగు ఎంట్రీలు'), ('Site visit · Block A', 'Site visit, Block A'), ('LATE / EARLY', 'LATE, EARLY'),
 ('LOG OUT', 'Log out'), ('LOG IN', 'Log in'), ('LOG టైల్', 'లాగ్ టైల్'), ('LOG మీద', 'లాగ్ మీద'), ('Click. Tag. Share.', 'క్లిక్. ట్యాగ్. షేర్.'), ('DEMO001 · అనిత రావు', 'అనిత రావు'), ('DEMO002: పేరు', 'పేరు'), ('WEEK OFF', 'వీక్ ఆఫ్'), ('ఉదయం 8:59', 'ఉదయం ఎనిమిది యాభై తొమ్మిది'), ('ఉదయం 10:02', 'ఉదయం పది గంటల రెండు నిమిషాలు'), ('మధ్యాహ్నం 12:30', 'మధ్యాహ్నం పన్నెండున్నర'), ('మధ్యాహ్నం 2:10', 'మధ్యాహ్నం రెండు పది'), ('సాయంత్రం 6:08', 'సాయంత్రం ఆరు ఎనిమిది'), ('EARLY 20 MIN', 'EARLY, ఇరవై నిమిషాలు'), ('2 మంది', 'ఇద్దరు'), ('9 ఎంట్రీలు', 'తొమ్మిది ఎంట్రీలు'), ('ఉదయం 9 నుంచి సాయంత్రం 6', 'ఉదయం తొమ్మిది నుంచి సాయంత్రం ఆరు'), ('9 నుంచి 6', 'తొమ్మిది నుంచి ఆరు'), ('10 నిమిషాల సడలింపు', 'పది నిమిషాల సడలింపు'), ('✓', 'టిక్'),
]
def say(t):
    for a, b in SAY: t = t.replace(a, b)
    return t.strip()
cache = os.path.join(S, 'vo-cache'); os.makedirs(cache, exist_ok=True)
def tts(text, pace):
    f = os.path.join(cache, hashlib.md5(f'{text}|{pace}'.encode()).hexdigest() + '.wav')
    if not os.path.exists(f):
        body = {"text": text, "target_language_code": "te-IN", "model": "bulbul:v3", "pace": pace}
        req = urllib.request.Request("https://api.sarvam.ai/text-to-speech", data=json.dumps(body).encode(), headers={"Content-Type": "application/json", "api-subscription-key": os.environ.get("SARVAM_API_KEY", "x")})
        open(f, 'wb').write(base64.b64decode(json.load(urllib.request.urlopen(req, timeout=90))["audios"][0]))
    d = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]))
    return f, d
def fit(texts, w):
    # the fullest text that fits the window at pace up to 1.3; the shortest one sped up to 1.45 as a last resort
    for t in texts:
        f, d = tts(t, 1.0)
        if d <= w: return f, d, t, 1.0
        p = math.ceil(d / w * 1.03 * 20) / 20
        if p <= 1.3:
            f, d = tts(t, p)
            if d <= w: return f, d, t, p
    f, d = tts(texts[-1], 1.45)
    if d > w + 0.05: print('  WARN over by', round(d - w, 2))
    return f, d, texts[-1], 1.45
def lines_for(seg):
    a, b = say(seg['a'] or ''), say(seg['b'] or '')
    if not a: return []
    return ([f'{a}. {b}'] if b else []) + [a]
REELS = [   # (folder, output name, from, to, spoken title)
 ('.', 'geoziptag-day', 0, None, None),
 ('.', 'geoziptag-day-reel1', 0, 'cam-856', None),
 ('.', 'geoziptag-day-reel2', 'cam-856', 'cam-1002', 'ఉదయం'),
 ('.', 'geoziptag-day-reel3', 'cam-1002', 'cam-1410', 'వీక్ ఆఫ్, సైట్ విజిట్, వీడియో'),
 ('.', 'geoziptag-day-reel4', 'cam-1410', 'settings-2', 'చేతితో సరిచేయండి'),
 ('.', 'geoziptag-day-reel5', 'settings-2', None, 'రిజిస్టర్, తర్వాత Excel'),
]
LEAD = 1.8
for d, name, a, b, title in REELS:
    n = name
    tl = json.load(open(os.path.join(S, d, 'te-timeline.json')))
    def start_of(name):  # the segment, or the time card just before it
        k = next(i for i, s in enumerate(tl) if s.get('name') == name)
        return tl[k - 1]['from'] if k and tl[k - 1]['kind'] == 'card' else tl[k]['from']
    outro = tl[-1]
    c0 = 0 if a == 0 else start_of(a); c1 = outro['from'] if b is None else start_of(b)
    lead = LEAD if title else 0
    src = os.path.join(S, d, f"{name}-telugu.mp4")
    total = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", src]))
    plan = []
    if title: plan.append((0.15, lead - 0.15, [title]))
    for s in tl[:-1]:
        if c0 <= s['from'] < c1:
            card = s['kind'] == 'card'   # a short time card: speak at once and use all of it
            plan.append((lead + s['from'] - c0 + (0.08 if card else 0.2), s['to'] - s['from'] - (0.15 if card else 0.35), lines_for(s)))
    plan.append((lead + c1 - c0 + 0.2, outro['to'] - outro['from'] - 0.3, ['GeoZiptag. Google Play లో పొందండి', 'GeoZiptag']))
    clips = []
    for st, w, texts in plan:
        if not texts or w < 1.0: continue
        f, dur, t, p = fit(texts, w); clips.append((st, f)); print(f'{name} {st:6.2f} w{w:4.1f} d{dur:4.2f} p{p} {t}')
    inp = ['-i', src]; fl = []
    for k, (st, f) in enumerate(clips):
        inp += ['-i', f]; ms = int(st * 1000)
        fl.append(f'[{k+1}:a]aresample=48000,aformat=channel_layouts=stereo,adelay={ms}|{ms}[v{k}]')
    fl.append(''.join(f'[v{k}]' for k in range(len(clips))) + f'amix=inputs={len(clips)}:normalize=0,apad,atrim=0:{total:.3f},volume=1.6,asplit=2[voice][side]')
    fl.append('[0:a]aresample=48000,volume=0.8[mus]')
    fl.append('[mus][side]sidechaincompress=threshold=0.02:ratio=8:attack=20:release=400[duck]')
    fl.append('[duck][voice]amix=inputs=2:normalize=0,alimiter=limit=0.9[a]')
    out = src.replace('-telugu.mp4', '-telugu-voice.mp4')
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y'] + inp + ['-filter_complex', ';'.join(fl), '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out], check=True)
    print('->', os.path.basename(out), total)
