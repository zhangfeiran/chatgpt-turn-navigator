"""Offline SPA conversation-switch regressions. Synthetic pages and network only."""
from pathlib import Path
exec((Path(__file__).resolve().parent/'test_navigator.py').read_text(encoding='utf-8').split('with sync_playwright() as p:')[0])

def shell(i,scope=None):
    markup=turn(i,question=f'Prompt {i}')
    if scope:
        markup=markup.replace(f'data-chatgpt-search-message-ids="a{i}"',f'data-chatgpt-search-message-ids="a{i}" data-chatgpt-selection-conversation-id="{scope}"')
    return markup

def transcript(scope,contents,name='transcript'):
    marker=f' data-chatgpt-conversation-selection-target="{scope}"' if scope else ''
    return f'<div id="{name}" data-thread-find-target="conversation"{marker}>{contents}</div>'

def keys(h):
    return h.ev('__test.turns.map(t=>t.key)')

def route(h,name,event=True):
    h.ev('''([name,event])=>{__fixtureLocation.pathname=name?'/c/'+name:'/';__fixtureLocation.href=__fixtureLocation.origin+__fixtureLocation.pathname;if(event)window.dispatchEvent(new Event('popstate'));}''',[name,event])

def append(h,selector,markup):
    h.ev('''([selector,markup])=>document.querySelector(selector).insertAdjacentHTML('beforeend',markup)''',[selector,markup])

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROMIUM,headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    h=Harness(b,doc(transcript('A',shell(0,'A'),'rootA')))
    h.ui('#launcher').click()
    check('initial marked conversation ready',keys(h)==['u0'] and h.ev('__test.conversationDOMReady()'))
    route(h,'B',False);h.wait(1700)
    check('URL-only switch clears previous directory',keys(h)==[] and h.debug()['conversationBinding']['state']=='waiting-scope')
    check('open directory remains open',h.ui('#panel').is_visible())
    check('previous export snapshots cleared',h.ev('__test.exportDOM.size')==0)
    h.ui('#refresh').click();h.wait(500)
    check('manual refresh cannot re-import old transcript',keys(h)==[] and not h.ev('__test.conversationDOMReady()'))
    append(h,'#space',transcript('B',shell(1,'B'),'rootB'));h.wait(700)
    check('reused scroll host selects the new marked root',keys(h)==['u1'] and h.ev('__test.getTranscriptRoot().id')=='rootB')
    check('new transcript ready automatically',h.ev('__test.conversationDOMReady()'))
    md=h.ev('__test.exportTurnBody(__test.turns[0],1).markdown')
    check('new export contains current Q/A only','uniqueBody1' in md and 'uniqueBody0' not in md)
    route(h,'C')
    h.ev('''()=>document.querySelector('#rootB').setAttribute('data-chatgpt-conversation-selection-target','C')''')
    h.wait(700)
    check('new root marker alone does not admit old child messages',keys(h)==[] and h.debug()['conversationBinding']['excludedOldShells']>0)
    append(h,'#rootB',shell(2,'C'));h.wait(700)
    check('old and new children cannot mix',keys(h)==['u2'])
    route(h,'A');h.wait(700)
    check('return to previous conversation works',keys(h)==['u0'])
    route(h,'D')
    append(h,'main','<div id="hostD" data-app-action-timeline-scroll>'+transcript('D',shell(3,'D'),'rootD')+'</div>')
    h.wait(700)
    check('new host selected while previous host remains attached',keys(h)==['u3'] and h.ev('__test.getTimeline().id')=='hostD')
    check('sidebar untouched',h.ev('document.querySelector("aside").scrollTop')==0)
    h.close('marked SPA switch')

    h=Harness(b,doc(transcript(None,shell(0),'legacy')))
    h.ui('#launcher').click()
    route(h,'B');h.wait(700)
    check('unmarked reused host excludes known old message IDs',keys(h)==[] and not h.ev('__test.conversationDOMReady()'))
    append(h,'#legacy',shell(1));h.wait(700)
    check('unmarked new messages are admitted',keys(h)==['u1'])
    route(h,'C')
    append(h,'main','<div id="hostC" data-app-action-timeline-scroll>'+transcript(None,shell(2),'legacyC')+'</div>')
    h.wait(700)
    check('ambiguous visible legacy hosts wait',keys(h)==[] and h.debug()['conversationBinding']['state']=='ambiguous')
    h.ev('''()=>document.querySelector('#space').parentElement.style.display='none' ''')
    h.wait(1700)
    check('polling recovers after old host hidden by CSS',keys(h)==['u2'] and h.ev('__test.getTimeline().id')=='hostC')
    h.close('legacy SPA switch')

    h=Harness(b,doc(transcript('A',shell(0,'A'),'rootA')))
    h.ev('''()=>{window.__oldRelease=null;window.fetch=(url,opts)=>{if(String(url).includes('/conversations/A?'))return new Promise(resolve=>window.__oldRelease=()=>resolve(new Response(JSON.stringify({messages:[{id:'stale-api',role:'user',content:{parts:['STALE OLD API']}}],page_info:{has_previous_page:false}}),{status:200})));return Promise.resolve(new Response('{}',{status:404}));};void __test.loadApiIndex(true);}''')
    h.wait(100)
    check('delayed old request started',h.ev('!!__oldRelease'))
    route(h,'B')
    append(h,'#space',transcript('B',shell(1,'B'),'rootB'));h.wait(700)
    h.ev('()=>__oldRelease()');h.wait(700)
    check('old API response ignored after route switch',keys(h)==['u1'] and h.ev('__test.apiTurns.length')==0)
    check('no stale API content in export','STALE OLD API' not in h.ev('__test.exportTurnBody(__test.turns[0],1).markdown'))
    h.close('stale history request')

    h=Harness(b,doc(transcript(None,shell(4),'draftRoot')),setup="()=>{__fixtureLocation.pathname='/';__fixtureLocation.href=__fixtureLocation.origin+'/';}")
    h.ui('#launcher').click()
    check('new chat draft indexed before route ID',keys(h)==['u4'])
    h.ev('''()=>{__fixtureLocation.pathname='/c/new-chat';__fixtureLocation.href=__fixtureLocation.origin+__fixtureLocation.pathname;document.querySelector('#draftRoot').setAttribute('data-chatgpt-conversation-selection-target','new-chat');window.dispatchEvent(new Event('popstate'));}''')
    h.wait(700)
    check('first route ID assignment keeps draft message',keys(h)==['u4'] and h.ev('__test.conversationDOMReady()'))
    h.ev('''markup=>{__fixtureLocation.pathname='/c/manual';__fixtureLocation.href=__fixtureLocation.origin+__fixtureLocation.pathname;document.querySelector('main').insertAdjacentHTML('beforeend',markup);document.querySelector('#chatgpt-turn-nav-userscript').shadowRoot.getElementById('refresh').click();}''','<div id="hostManual" data-app-action-timeline-scroll>'+transcript('manual',shell(5,'manual'),'rootManual')+'</div>')
    h.wait(700)
    check('manual refresh rebinds immediately without route event',keys(h)==['u5'] and h.ev('__test.getTimeline().id')=='hostManual')
    h.close('new chat and manual refresh')
    b.close()
print('SPA SWITCH TOTAL',sum(x['passed'] for x in RESULT),'/',len(RESULT))
if not all(x['passed'] for x in RESULT):raise SystemExit(1)
