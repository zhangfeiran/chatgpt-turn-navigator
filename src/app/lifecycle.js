  function safeUpdate(force=false) {
    try {update(force);}catch(error){runtimeMetrics.errors++;console.warn('[Turn Navigator] update failed:',error);setHint('目录更新遇到错误，将在页面继续加载后重试。');}
  }
  function startLifecycle() {
    let observed=null,observedTranscript=null,observedScope='',stopped=false,interval;
    const sizes=new WeakMap(),measured=new Set();
    const resize=new ResizeObserver(entries=>{
      let changed=false;
      for(const e of entries){if(!e.target.isConnected||!observed?.contains(e.target)&&e.target!==observed){resize.unobserve(e.target);measured.delete(e.target);continue;}const size=[Math.round(e.contentRect.width),Math.round(e.contentRect.height)].join(':');
        const old=sizes.get(e.target);sizes.set(e.target,size);if(old&&old!==size)changed=true;}
      if(changed){geometry.invalidate('resize observer');scheduleUpdate();}
    });
    function relevant(records) {
      let changed=false;if(records.length)contentTracker.batch();
      for(const r of records) {
        const el=r.target.nodeType===1?r.target:r.target.parentElement;
        if(!el||el===host||el.closest?.('[data-app-action-sidebar-scroll],button,svg,[role="menu"]'))continue;
        if(r.type==='attributes'&&r.attributeName==='class'&&!el.matches?.(SHELL_SELECTOR+','+BODY_SELECTOR+','+USER_SELECTOR+','+ANSWER_SELECTOR+','+HEADING_SELECTOR)&&!el.querySelector?.(ANSWER_SELECTOR))continue;
        contentTracker.touch(el,observed);changed=true;
        if((r.type==='characterData'||r.type==='childList')&&el.closest?.(BODY_SELECTOR+','+USER_SELECTOR))geometry.invalidate('message content');
      }
      return changed;
    }
    const bodyObserver=new MutationObserver(records=>{if(relevant(records))scheduleUpdate();});
    function attach(force=false) {
      const next=getTimeline(force),transcript=getTranscriptRoot(),scope=conversationScope();
      if(next===observed&&transcript===observedTranscript&&scope===observedScope)return false;
      bodyObserver.disconnect();resize.disconnect();measured.clear();
      observed=next;observedTranscript=transcript;observedScope=scope;
      if(next) {
        bodyObserver.observe(next,{childList:true,subtree:true,characterData:true,attributes:true,
          attributeFilter:['data-turn','data-role','data-turn-key','data-user-message-bubble','data-message-author-role',
            'data-testid','class','data-is-streaming','data-message-status','data-talvt-turn-state','data-response-body','data-chatgpt-search-message-ids',
            'data-chatgpt-copy-code','data-code-block','data-markdown-copy','data-code-language','data-language','data-lang',
            'data-chatgpt-mermaid-preview','data-code-block-preview-pane','data-code-block-source','data-mermaid-source','data-diagram-source','data-mermaid-render-status','data-client-defined-widget',
            'data-final-response','data-chatgpt-assistant-response','data-content-search-unit-key','data-chatgpt-search-unit-key',
            'data-message-id','data-message-uuid','data-chatgpt-selection-message-id','data-dil-message-id','data-dil-source-message-id',
            'data-message-channel','data-channel','data-markdown-text-style','data-d-component','data-d-tabular-nums','hidden','aria-hidden','inert',
            'data-chatgpt-conversation-selection-target','data-chatgpt-selection-conversation-id']});
        resize.observe(next);
      }
      geometry.invalidate('timeline replaced');return true;
    }
    const routeChanged=()=>{
      if(stopped)return;
      if(currentScope!==conversationScope())safeUpdate(true);
      else scheduleUpdate();
    };
    const rootObserver=new MutationObserver(records=>{
      if(currentScope!==conversationScope()){routeChanged();return;}
      const outside=records.some(r=>!observed?.contains(r.target)&&r.target!==host&&!host?.contains(r.target)&&
        !(r.target.nodeType===1?r.target:r.target.parentElement)?.closest?.('[data-app-action-sidebar-scroll]'));
      const changed=attach(outside||records.some(r=>r.type==='attributes'&&r.attributeName==='data-chatgpt-conversation-selection-target'));
      if(changed||outside)scheduleUpdate();
    });
    rootObserver.observe(document.documentElement,{childList:true,subtree:true,attributes:true,
      attributeFilter:['data-chatgpt-conversation-selection-target','data-chatgpt-selection-conversation-id','hidden','aria-hidden','inert']});
    window.addEventListener('popstate',routeChanged);
    // Chromium's Navigation API also reports pushState/replaceState without
    // modifying the page's history methods. Polling remains the fallback.
    window.navigation?.addEventListener('currententrychange',routeChanged);
    attach(true);
    interval=setInterval(()=>{
      if(stopped)return;
      if(currentScope!==conversationScope()){routeChanged();return;}
      if(location.href!==currentURL||attach(true)||(!document.hidden&&isChatPage()&&!conversationDOMReady()))scheduleUpdate();
      if(!document.hidden&&!apiPending&&apiRetryAt&&Date.now()>=apiRetryAt)loadApiIndex();
      refreshRightInset();archiveObserve();
    },1200);
    return {
      flush(){if(stopped)return;rootObserver.takeRecords();relevant(bodyObserver.takeRecords());attach(true);
        for(const t of measured)if(!t.isConnected||!observed?.contains(t)){resize.unobserve(t);measured.delete(t);}
        for(const t of getTimeline()?.querySelectorAll('[data-measured-turn]')||[])if(!measured.has(t)){measured.add(t);resize.observe(t);}},
      stop(){stopped=true;rootObserver.disconnect();bodyObserver.disconnect();resize.disconnect();clearInterval(interval);clearTimeout(updateTimer);updateTimer=0;
        window.removeEventListener('popstate',routeChanged);
        window.navigation?.removeEventListener('currententrychange',routeChanged);
      }
    };
  }

  function bootstrap() {
    loadOutlineState();resumePoint=readingStore.load(conversationScope());initUI();
    // Establish recovery BEFORE the first update. Missing containers are normal.
    lifecycle=startLifecycle();safeUpdate(true);
    window.addEventListener('pagehide',()=>{saveReadingPosition();navigation.cancel('pagehide');lifecycle?.stop();});
    window.addEventListener('pageshow',e=>{if(e.persisted){lifecycle=startLifecycle();safeUpdate(true);}});
  }

