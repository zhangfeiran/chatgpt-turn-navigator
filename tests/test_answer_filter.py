"""Offline browser regression: layout headings and transient reply replacement."""
from pathlib import Path
exec((Path(__file__).resolve().parent/'test_navigator.py').read_text(encoding='utf-8').split('with sync_playwright() as p:')[0])

def reply(id, body='', attrs=''):
    return (f'<div data-chatgpt-search-unit-key="t:2:assistant" data-chatgpt-search-message-ids="{id}" {attrs}>'
            '<h4 class="sr-only" data-conversation-role="assistant">ChatGPT said:</h4>'
            f'<div data-response-body="{id}"><div data-markdown-text-style="assistant-message">{body}</div></div>'
            '<button>Copy</button></div>')

def shell(*parts):
    return '<div data-measured-turn style="height:2000px"><div data-turn-key="u0"><div data-user-message-bubble="true"><div class="whitespace-pre-wrap">Question</div></div>'+''.join(parts)+'</div></div>'

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROMIUM,headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    h=Harness(b,doc(shell(reply('temporary','<h2>Draft heading</h2><p>Draft</p>','data-final-response="false"'),reply('empty'))))
    h.ui('#launcher').click()
    check('empty shell omitted while streaming',h.debug()['outline']['answers']==1)
    h.ev('(markup)=>{document.querySelector("[data-turn-key]").insertAdjacentHTML("beforeend",markup)}',
         reply('final','<h2>Real chapter</h2><div data-d-component="grid"><div data-d-component="grid-item"><h1 data-d-component="title">42 GiB</h1></div><h1>1.23%</h1></div><h3>Real subchapter</h3><p>Final answer</p>','data-final-response'))
    h.wait(700)
    check('final wrapper replaces streaming draft',h.debug()['outline']['answers']==1)
    check('grid metrics excluded from outline',h.ev('__test.turns[0].answers[0].headings.map(x=>x.text)')==['Real chapter','Real subchapter'])
    markdown=h.ev('__test.exportTurnBody(__test.turns[0],1,null,true).markdown')
    check('export contains final not draft','Final answer' in markdown and 'Draft heading' not in markdown)
    check('grid metric text preserved without heading','**42 GiB**' in markdown and '**1.23%**' in markdown and '\n### 42 GiB' not in markdown)
    h.ev('(markup)=>document.querySelector("[data-turn-key]").insertAdjacentHTML("beforeend",markup)',reply('final','<h2>Updated chapter</h2><p>Updated answer</p>','data-final-response'))
    h.wait(700)
    check('same message ID retains only latest nonempty copy',h.ev('__test.turns[0].answers.map(a=>a.headings[0].text)')==['Updated chapter'])
    h.ev('(markup)=>document.querySelector("[data-turn-key]").insertAdjacentHTML("beforeend",markup)',reply('second','<h2>Second reply</h2>','data-final-response'))
    h.wait(700)
    check('distinct formal replies preserved',h.debug()['outline']['answers']==2)
    h.ev('()=>{document.querySelector("[data-measured-turn]").remove()}')
    h.wait(700)
    check('unmounted history retains only selected formal replies',h.ev('__test.turns[0].answers.map(a=>a.key)')==['final','second'])
    h.close('streaming answer replacement')
    h=Harness(b,doc(shell(reply('a','<p>42</p>'),reply('b','<img alt="diagram">'),reply('hidden','<h2>hidden</h2>','aria-hidden="true"'))))
    check('numeric and image-only legacy replies retained',h.debug()['outline']['answers']==2)
    h.close('legacy answer content')
    b.close()
print('ANSWER FILTER TOTAL',sum(x['passed'] for x in RESULT),'/',len(RESULT))
if not all(x['passed'] for x in RESULT):raise SystemExit(1)
