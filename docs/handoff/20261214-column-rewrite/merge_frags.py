"""把 work/frag/*.json 合進 data/posts.json 與 data/columns.json（從 git HEAD 版本重算，可重跑）。
用法：python3 -I merge.py <repo> <fragdir> [--write]"""
import json, subprocess, sys, re, os, copy
repo, fragdir = sys.argv[1], sys.argv[2]
write = '--write' in sys.argv
def head(path):
    return json.loads(subprocess.check_output(['git','-C',repo,'show',f'HEAD:{path}']).decode())
posts = head('data/posts.json'); columns = head('data/columns.json')
byid = {p['id']: p for p in posts['posts']}
series = {s['id']: s for s in columns['series']}
order = ['SIM','ACA-B','AIM','QV','DP','ACA-A','LM','POLISH']
frags = {}
for name in order:
    f = os.path.join(fragdir, name + '.json')
    if os.path.exists(f): frags[name] = json.load(open(f))
    else: print('!! 沒有片段檔', name)
problems = []
def setpath(obj, key, val):
    # 支援 a.b[0].c 這種路徑
    parts = re.findall(r'[^.\[\]]+|\[\d+\]', key)
    cur = obj
    for i, part in enumerate(parts):
        last = i == len(parts) - 1
        if part.startswith('['):
            idx = int(part[1:-1])
            if last: cur[idx] = val
            else: cur = cur[idx]
        else:
            if last: cur[part] = val
            else: cur = cur[part]
appends = {}  # series -> [ids]
replace_eps = {}
for name, d in frags.items():
    for s in d.get('new_series') or []:
        if s['id'] in series: problems.append(f'{name}: 系列重複 {s["id"]}')
        s = copy.deepcopy(s); s.setdefault('episodes', [])
        columns['series'].append(s); series[s['id']] = s
    for p in d.get('new_posts') or []:
        if p['id'] in byid: problems.append(f'{name}: 文章重複 {p["id"]}')
        posts['posts'].append(p); byid[p['id']] = p
    for pt in d.get('patches') or []:
        p = byid.get(pt['id'])
        if not p: problems.append(f'{name}: patch 找不到 {pt["id"]}'); continue
        for k, v in pt['set'].items(): setpath(p, k, v)
    ea = d.get('episodes_append') or {}
    if isinstance(ea, dict):
        for sid, ids in ea.items():
            if name == 'QV': replace_eps[sid] = ids
            else: appends.setdefault(sid, []).extend(ids)
    sip = d.get('series_intro_patch') or {}
    if isinstance(sip, dict):
        for sid, fields in sip.items():
            if sid not in series: problems.append(f'{name}: intro patch 找不到系列 {sid}'); continue
            for k, v in fields.items(): series[sid][k] = v
# 系列順序
eps = {sid: list(s['episodes']) for sid, s in series.items()}
for sid, ids in replace_eps.items(): eps[sid] = list(ids)
# entity-resolution：ACA-A 建議的方法順序 + LM 的三篇接在後面
sug = frags.get('ACA-A', {}).get('episodes_order_suggested', {}).get('entity-resolution')
if sug:
    eps['entity-resolution'] = list(sug)
    appends['entity-resolution'] = [i for i in appends.get('entity-resolution', []) if i not in sug]
for sid, ids in appends.items():
    for i in ids:
        if i not in eps[sid]: eps[sid].append(i)
for sid, ids in eps.items():
    series[sid]['episodes'] = ids
    for j, pid in enumerate(ids):
        p = byid.get(pid)
        if not p: problems.append(f'系列 {sid} 第 {j+1} 集 {pid} 不在 posts.json'); continue
        p['series'] = {'id': sid, 'order': j + 1}
# 額外手工調整 ---------------------------------------------------------------
# legacy-modernization dek（LM notes 建議）
series['legacy-modernization']['dek'] = {
 "zh": "約 16.5 萬行、42 個分析、幾乎沒有測試的舊版計量系統：先編號與救援，再做出標準答案與逐格比對，把近三百個選項收成一份規格；然後是一級權控：八萬條規則逐字搬、整期逐格對過，以及替換的先後順序本身。",
 "en": "A legacy bibliometrics system of about 165,000 lines and 42 analyses with almost no tests: IDs and a rescue first, then reference answers and a cell-by-cell comparison, nearly three hundred options folded into one specification; then first-level authority control: eighty thousand rules ported verbatim and compared cell by cell over a full period, and the order of replacement itself."}
# entity-resolution intro 末尾補 LM 的三篇
er = series['entity-resolution']['intro']
er['zh'] = er['zh'].rstrip() + "第九到十一篇是 2026 年 10 到 11 月的續篇：五條流程收成一條產線、餵字典、只停一次的外殼，程式大量由 AI coding agent 協作實作。"
er['en'] = er['en'].rstrip() + " Episodes nine to eleven are the sequel of October and November 2026: five flows folded into one pipeline, feeding the dictionary, a shell that stops once; much of the code was implemented with AI coding agents."
# quant dek 補六篇的範圍
qd = series['quant-validation']['dek']
qd['zh'] = qd['zh'].replace("個人量化研究平台的驗證流程：", "個人量化研究平台的驗證流程（六篇）：成交模式的前傳、")
qd['en'] = qd['en'].replace("The validation process of a personal quant research platform: ", "The validation process of a personal quant research platform, in six episodes: a prequel on execution modes, ")
# qv-1／qv-2 的 adr 舊說法（QV notes）
q1 = byid['col-qv-1-ladder']['adr']['consequences']
for lang in ('zh','en'):
    q1[lang] = re.sub(r'[；;,，]?\s*(七關的完整名單紀錄裡只點名了一部分|the full list of the seven gates is only partly named in the records)[。.]?', lambda m: '。' if lang=='zh' else '.', q1[lang])
q2 = byid['col-qv-2-autopsy']['adr']
q2['context']['zh'] = q2['context']['zh'].replace('70 多個檔案', '85 個檔案'); q2['context']['en'] = re.sub(r'(70-odd|more than 70|70\+|over 70|seventy-odd) files', '85 files', q2['context']['en'])
q2['consequences']['zh'] = q2['consequences']['zh'].replace('130 項自我測試', '百餘項自我測試（靜態 116）'); q2['consequences']['en'] = re.sub(r'130 self-tests', 'over a hundred self-tests (116 static)', q2['consequences']['en'])
# ---------------------------------------------------------------------------
# 新篇一律 published、不寫 reviewed（站的規則：reviewed===true 才對訪客公開；planned 不能有正文）
for name, d in frags.items():
    for p in d.get('new_posts') or []:
        byid[p['id']]['status'] = 'published'; byid[p['id']].pop('reviewed', None)
byid['server-setup-notes']['status'] = 'published'
# 檢查 topics
site = head('data/site.json'); topics = {t['id'] if isinstance(t, dict) else t for t in site['topics']}
for p in posts['posts']:
    for t in p.get('topics', []):
        if t not in topics: problems.append(f'{p["id"]}: topic {t} 不在 site.json')
    for r in p.get('refs', {}).get('posts', []):
        if r not in byid: problems.append(f'{p["id"]}: refs.posts 指到不存在的 {r}')
print('posts', len(posts['posts']), 'series', len(columns['series']))
for sid, s in series.items(): print(' ', sid, s['episodes'])
print('problems:', *problems, sep='\n  ')
if write and not problems:
    json.dump(posts, open(os.path.join(repo,'data/posts.json'),'w'), ensure_ascii=False, indent=2); open(os.path.join(repo,'data/posts.json'),'a').write('\n')
    json.dump(columns, open(os.path.join(repo,'data/columns.json'),'w'), ensure_ascii=False, indent=2); open(os.path.join(repo,'data/columns.json'),'a').write('\n')
    print('WRITTEN')
