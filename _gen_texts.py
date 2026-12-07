import json, os, html

texts = json.load(open('_texts.json', encoding='utf-8'))
labels = json.load(open('_labels.json', encoding='utf-8'))
dom = json.load(open('_domorder.json', encoding='utf-8'))
NOTE = json.load(open('_dialogue_dump.json', encoding='utf-8'))['note']
labels['screwdriver'] = '螺丝刀'

SCENE_CN = {'bedroom': '卧室', 'livingroom': '客厅', 'hallway': '走廊', 'study': '书房', '(无 DOM)': '钥匙道具（没有场景热区，靠剧情给）'}
PREFIX = {'bedroom': 'B', 'livingroom': 'L', 'hallway': 'H', 'study': 'S', '(无 DOM)': 'K'}
ORDER = ['bedroom', 'livingroom', 'hallway', 'study', '(无 DOM)']


def clean(t):
    note = ''
    if '<auto>' in t:
        note = '　〔播完自动接下一句〕'
        t = t.replace('<auto>', '')
    if '<stop>' in t:
        note = '　〔播完停在这句〕'
        t = t.replace('<stop>', '')
    return t.strip() + note


data = []
for sc in ORDER:
    items = texts.get(sc, [])
    seq = dom.get(sc, [])
    idx_of = {i: n for n, i in enumerate(seq)}
    items = sorted(items, key=lambda it: idx_of.get(it['id'], 999))
    block = []
    for n, it in enumerate(items, 1):
        block.append({
            'code': PREFIX[sc] + str(n),
            'name': labels.get(it['id'], it['id']),
            'id': it['id'],
            'lines': [clean(t) for t in it['texts']],
            'choice': it.get('choiceText'),
            'note': NOTE.get(it['id']),
        })
    data.append({'scene': sc, 'cn': SCENE_CN[sc], 'items': block})

ending = ["打开礼物盒的一瞬间，所有的回忆如潮水般涌来。",
          "那些我们一起走过的每一步，每一个温暖的时刻。",
          "我想，我已经找到答案了。",
          "「恭喜你完成了这场时光之旅！」",
          "「随意逛逛吧，也许还有惊喜等着你噢~」（点击esc或任意位置退出）"]
doors = ['卧室 → 走廊', '走廊 → 卧室', '走廊 → 客厅', '客厅 → 走廊', '走廊 → 书房', '书房 → 走廊']

total_items = sum(len(b['items']) for b in data)
total_lines = sum(len(i['lines']) for b in data for i in b['items'])

# ---------- Markdown ----------
md = ['# Dream Echo · 全部物品台词总表\n',
      '> 共 **%d 个可点物件 / %d 句台词**（另加通关结尾 5 句）。编号 `B`卧室 / `L`客厅 / `H`走廊 / `S`书房 / `K`钥匙道具。回复直接说编号即可，例如「L3 第 2 句改成……」。\n' % (total_items, total_lines),
      '> ⚙ 标记的是**触发条件**（句子都在配置里，只是什么时候播由代码决定）。\n']
for b in data:
    if b['scene'] == '(无 DOM)':
        md.append("\n## %s · %d 个\n" % (b['cn'], len(b['items'])))
    else:
        md.append("\n## %s（%s）· %d 个\n" % (b['cn'], b['scene'], len(b['items'])))
    for it in b['items']:
        md.append("**%s　%s**　`%s`　%d 句" % (it['code'], it['name'], it['id'], len(it['lines'])))
        for k, line in enumerate(it['lines'], 1):
            md.append('%d. %s' % (k, line))
        if it['choice']:
            md.append('   ↳ 选择框：%s' % it['choice'])
        if it['note']:
            md.append('   ↳ ⚙ %s' % it['note'].replace('**', ''))
        md.append('')
md.append('\n## 通关结尾（`finalDialogueLines`，5 句）\n')
for k, line in enumerate(ending, 1):
    md.append('%d. %s' % (k, line))
md.append('\n## 没有台词的场景门（6 扇，纯导航）\n')
md.append('、'.join(doors))
md.append('\n## 代码里写死、不在物件配置里的提示\n')
md.append('1. 没开灯前点任何物件：房间太暗了，要先开灯才看得清呢…')
md.append('2. 开灯：打开了灯，房间恢复明亮。／关灯：关上了灯，房间又暗了下来。')
md.append('3. 通关后再点礼物盒：已经通关成功！')
md.append('4. 相框选择框点「取消」：还是先不动它吧。')
md.append('5. 礼物盒密码框标题：🔺🟩⚪🔶')
out = '\n'.join(md) + '\n'
p_md = 'C:/Users/Caleb Tsao/Hermes_generated/DreamEcho_台词总表.md'
open(p_md, 'w', encoding='utf-8').write(out)
print('MD', p_md, len(out), '字符')

# ---------- HTML ----------
def esc(s):
    return html.escape(s)


cards = []
for b in data:
    sid = b['scene'].strip('() ')
    cards.append('<section class="scene" id="scene-%s"><h2>%s<span>%d 个</span></h2><div class="grid">' % (sid, esc(b['cn']), len(b['items'])))
    for it in b['items']:
        lines = ''.join('<li><span class="n">%d</span><span class="t">%s</span></li>' % (k, esc(line))
                        for k, line in enumerate(it['lines'], 1))
        extra = ''
        if it['choice']:
            extra += '<p class="choice">选择框：%s</p>' % esc(it['choice'])
        if it['note']:
            extra += '<p class="note">⚙ %s</p>' % esc(it['note'].replace('**', ''))
        cards.append('<article class="item"><header><b>%s</b><span class="name">%s</span>'
                     '<code>%s</code><em>%d 句</em></header><ol>%s</ol>%s</article>'
                     % (it['code'], esc(it['name']), it['id'], len(it['lines']), lines, extra))
    cards.append('</div></section>')

end_html = ''.join('<li><span class="n">%d</span><span class="t">%s</span></li>' % (k, esc(l))
                   for k, l in enumerate(ending, 1))
cards.append('<section class="scene" id="scene-ending"><h2>通关结尾<span>5 句</span></h2><div class="grid">'
             '<article class="item"><header><b>END</b><span class="name">礼物盒解开后的 5 句</span>'
             '<code>finalDialogueLines</code><em>5 句</em></header><ol>' + end_html + '</ol></article></div></section>')

cards.append('<section class="scene" id="scene-doors"><h2>没有台词的场景门<span>6 扇</span></h2><div class="grid">'
             '<article class="item"><header><b>DOOR</b><span class="name">纯导航，点了直接换场景</span>'
             '<code>door*</code><em>0 句</em></header><p class="note">' + esc('、'.join(doors)) + '</p></article></div></section>')

glob_items = ['没开灯前点任何物件：房间太暗了，要先开灯才看得清呢…',
              '开灯：打开了灯，房间恢复明亮。／关灯：关上了灯，房间又暗了下来。',
              '通关后再点礼物盒：已经通关成功！',
              '相框选择框点「取消」：还是先不动它吧。',
              '礼物盒密码框标题：🔺🟩⚪🔶']
glob_html = ''.join('<li><span class="n">%d</span><span class="t">%s</span></li>' % (k, esc(l))
                    for k, l in enumerate(glob_items, 1))
cards.append('<section class="scene" id="scene-global"><h2>代码里写死的提示<span>5 条</span></h2><div class="grid">'
             '<article class="item"><header><b>GLOBAL</b><span class="name">不在物件配置里，要改得动 js/interactions.js</span>'
             '<code>—</code><em>5 条</em></header><ol>' + glob_html + '</ol></article></div></section>')

nav = ''.join('<a href="#scene-%s">%s</a>' % (b['scene'].strip('() '), esc(b['cn'])) for b in data)
nav += '<a href="#scene-ending">结尾</a><a href="#scene-doors">门</a><a href="#scene-global">全局</a>'

css = """
*{box-sizing:border-box}
body{margin:0;font:15px/1.75 "Microsoft YaHei","PingFang SC",system-ui,sans-serif;background:#f6f4f0;color:#2b2723}
header.top{position:sticky;top:0;z-index:9;background:rgba(255,253,249,.94);backdrop-filter:blur(8px);border-bottom:1px solid #e6e0d6;padding:14px 24px}
h1{margin:0 0 6px;font-size:19px;letter-spacing:.02em}
.sub{color:#8a8078;font-size:13px;margin-bottom:8px}
nav{display:flex;gap:6px;flex-wrap:wrap}
nav a{font-size:13px;text-decoration:none;color:#5c5348;border:1px solid #e2dbd0;background:#fff;padding:3px 10px;border-radius:999px}
nav a:hover{background:#2b2723;color:#fff;border-color:#2b2723}
main{max-width:1220px;margin:0 auto;padding:20px 24px 90px}
section.scene{margin:26px 0 10px}
h2{font-size:15px;margin:0 0 10px;padding-bottom:6px;border-bottom:2px solid #2b2723;display:flex;align-items:baseline;gap:8px}
h2 span{font-size:12px;font-weight:400;color:#8a8078}
.grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(340px,1fr))}
article.item{background:#fff;border:1px solid #e8e2d8;border-radius:10px;padding:12px 14px}
article.item header{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px}
article.item b{font-size:12px;background:#2b2723;color:#fff;border-radius:5px;padding:1px 7px;letter-spacing:.04em}
.name{font-weight:600}
article.item code{font-size:11px;color:#9b9186;font-family:ui-monospace,Consolas,monospace}
em{font-size:11px;color:#9b9186;font-style:normal;margin-left:auto}
ol{margin:6px 0 0;padding:0;list-style:none}
li{display:flex;gap:8px;padding:3px 0;border-top:1px dashed #eee8df}
li:first-child{border-top:0}
.n{flex:0 0 16px;color:#b3a89c;font-size:12px;text-align:right;font-variant-numeric:tabular-nums}
.t{flex:1;white-space:pre-wrap}
.note{margin:8px 0 0;font-size:12px;color:#6f6459;background:#faf6ef;border-left:3px solid #d9cbb6;padding:6px 9px;border-radius:0 6px 6px 0}
.choice{margin:8px 0 0;font-size:12px;color:#7a5c3a;background:#fdf3e6;border-left:3px solid #e0b782;padding:6px 9px;border-radius:0 6px 6px 0}
"""

page = ('<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1">'
        '<title>Dream Echo · 台词总表</title><style>' + css + '</style></head><body>'
        '<header class="top"><h1>Dream Echo · 全部物品台词</h1>'
        '<div class="sub">%d 个可点物件 / %d 句台词 · 通关结尾 5 句 · 6 扇门无台词 · 编号 B卧室 L客厅 H走廊 S书房 K道具</div>'
        '<nav>%s</nav></header><main>%s</main></body></html>'
        % (total_items, total_lines, nav, ''.join(cards)))

os.makedirs('I:/hermes_generated', exist_ok=True)
p_html = 'I:/hermes_generated/DreamEcho_台词总表.html'
open(p_html, 'w', encoding='utf-8').write(page)
print('HTML', p_html, len(page), '字符')
print('物件', total_items, '句数', total_lines)
