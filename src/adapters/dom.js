  const SHELL_SELECTOR = '[data-turn-key], [data-testid^="conversation-turn-"], [data-turn-id][data-turn]';
  const USER_SELECTOR = '[data-user-message-bubble="true"], [data-message-author-role="user"], [data-role="user"], [data-message-author="user"], [data-testid="user-message"]';
  const ASSISTANT_SELECTOR = '[data-message-author-role="assistant"], [data-role="assistant"]';
  const TIMELINE_SELECTOR='[data-app-action-timeline-scroll],.thread-scroll-container,[data-testid="conversation-scroll-container"]';
  const TRANSCRIPT_SCOPE_ATTR='data-chatgpt-conversation-selection-target';
  const TRANSCRIPT_SCOPE_SELECTOR='['+TRANSCRIPT_SCOPE_ATTR+']';
  const MESSAGE_SCOPE_ATTR='data-chatgpt-selection-conversation-id';
  const TIMELINE_EXCLUDED='nav,aside,[data-app-action-sidebar-scroll],[hidden],[aria-hidden="true"],[inert]';
  let liveTranscript=null,liveTimelineScope='',timelineBindingState='unbound',acceptedTranscript=null;
  const outgoingScopeIds=new Map(),outgoingShellScopes=new WeakMap();
  let foreignTurnIds=new Set(),foreignShellCount=0;
  function reliableDOMId(id) {
    return typeof id==='string'&&!!id&&!/^(?:local-\d+|anon-\d+|fallback-turn-\d+|true|false)$/i.test(id);
  }
  function invalidateTimelineBinding() {
    liveTimeline=null;liveTranscript=null;liveTimelineScope='';timelineBindingState='unbound';acceptedTranscript=null;
  }
  function rememberOutgoingTurns(nextScope) {
    // Use the previous *accepted* inventory, never the DOM after URL changes.
    // A draft/new-chat page can acquire its first /c/ ID without replacing
    // its messages. Only a previously identified conversation is foreign.
    if(CHAT_PATH.test(new URL(currentScope).pathname)) {
      const ids=new Set(turns.flatMap(turnIds).filter(reliableDOMId));
      if(ids.size)outgoingScopeIds.set(currentScope,ids);
      for(const t of turns)if(t.node)outgoingShellScopes.set(t.node,currentScope);
    }
    outgoingScopeIds.delete(nextScope);
    while(outgoingScopeIds.size>6)outgoingScopeIds.delete(outgoingScopeIds.keys().next().value);
    foreignTurnIds=new Set([...outgoingScopeIds.values()].flatMap(s=>[...s]));
    foreignShellCount=0;invalidateTimelineBinding();
  }
  function visibleTimelineCandidate(node,requireBox=true) {
    if(!node?.isConnected||node.closest(TIMELINE_EXCLUDED))return false;
    for(let el=node;el;el=el.parentElement) {
      const css=getComputedStyle(el);
      if(css.display==='none'||css.visibility==='hidden'||css.visibility==='collapse'||css.contentVisibility==='hidden')return false;
    }
    if(!requireBox)return true;
    const box=node.getBoundingClientRect();
    return box.width>0&&box.height>0;
  }
  function timelineForTranscript(root) {
    const exact=root.closest(TIMELINE_SELECTOR);
    if(exact&&visibleTimelineCandidate(exact))return exact;
    for(let el=root.parentElement;el;el=el.parentElement) {
      if(el.closest(TIMELINE_EXCLUDED))break;
      if(/^(auto|scroll|overlay)$/.test(getComputedStyle(el).overflowY)&&visibleTimelineCandidate(el))return el;
    }
    return null;
  }
  function chooseTimelineBinding(id) {
    // Modern pages expose the conversation ID on the actual transcript, not
    // on the reusable scrolling container. Never read a mismatched transcript.
    const marked=[];
    for(const root of document.querySelectorAll(TRANSCRIPT_SCOPE_SELECTOR)) {
      if(!visibleTimelineCandidate(root,false))continue;
      const timeline=timelineForTranscript(root);
      if(timeline)marked.push({root,timeline,id:root.getAttribute(TRANSCRIPT_SCOPE_ATTR)});
    }
    if(marked.length) {
      const matching=id?marked.filter(m=>m.id===id):marked;
      if(!matching.length)return {state:'waiting-scope'};
      // Prefer the current matching transcript when equivalent candidates
      // coexist, then the primary document region and the larger viewport.
      const score=m=>(m.root===liveTranscript?1e12:0)+(m.timeline.closest('main')?1e9:0)+m.timeline.clientWidth*m.timeline.clientHeight;
      matching.sort((a,b)=>score(b)-score(a));
      return {...matching[0],state:id?'matched':'unverified'};
    }
    // Compatibility for older layouts without a conversation scope marker.
    // Exclude hosts containing hidden marked transcripts, rather than reading
    // their old message shells through a generic fallback.
    const candidates=[...document.querySelectorAll(TIMELINE_SELECTOR)].filter(n=>
      visibleTimelineCandidate(n)&&!n.querySelector(TRANSCRIPT_SCOPE_SELECTOR)&&!n.matches(TRANSCRIPT_SCOPE_SELECTOR));
    for(const root of document.querySelectorAll('[data-thread-find-target="conversation"]')) {
      if(!visibleTimelineCandidate(root,false)||root.closest(TRANSCRIPT_SCOPE_SELECTOR))continue;
      const timeline=timelineForTranscript(root);
      if(timeline&&!timeline.querySelector(TRANSCRIPT_SCOPE_SELECTOR)&&!candidates.includes(timeline))candidates.push(timeline);
    }
    if(!candidates.length)return {state:'waiting-dom'};
    // If two legacy hosts are simultaneously visible, there is no reliable
    // conversation identity. Do not arbitrarily adopt the first old host.
    const primary=candidates.filter(n=>n.closest('main'));
    const pool=primary.length?primary:candidates;
    const outer=pool.filter(n=>!pool.some(p=>p!==n&&p.contains(n)));
    if(outer.length!==1)return {state:'ambiguous'};
    const timeline=outer[0];
    const roots=[...timeline.querySelectorAll('[data-thread-find-target="conversation"]')].filter(n=>visibleTimelineCandidate(n,false));
    if(roots.length>1)return {state:'ambiguous'};
    return {timeline,root:roots[0]||timeline,state:'unverified'};
  }
  function getTimeline(force=false) {
    const scope=conversationScope();
    // Route events may arrive between two normal update ticks. Old bindings
    // are never returned to navigation, capture or export in that interval.
    if(scope!==currentScope)return null;
    const id=chatId();
    if(!force&&liveTimelineScope===scope) {
      if(!liveTimeline)return null;
      if(liveTimeline.isConnected&&liveTranscript?.isConnected&&liveTimeline.contains(liveTranscript)&&
         !liveTranscript.closest(TIMELINE_EXCLUDED)&&
         (!id||(timelineBindingState!=='matched'&&!liveTranscript.hasAttribute(TRANSCRIPT_SCOPE_ATTR))||
          liveTranscript.getAttribute(TRANSCRIPT_SCOPE_ATTR)===id))return liveTimeline;
    }
    const next=chooseTimelineBinding(id);
    if(next.root!==liveTranscript)acceptedTranscript=null;
    liveTimeline=next.timeline||null;liveTranscript=next.root||null;
    liveTimelineScope=scope;timelineBindingState=next.state;
    return liveTimeline;
  }
  function getTranscriptRoot() {return getTimeline()?liveTranscript:null;}
  function foreignTurnShell(node,ids,currentIds) {
    const id=chatId(),oldScope=outgoingShellScopes.get(node);
    const scopes=id?new Set([node,...node.querySelectorAll('['+MESSAGE_SCOPE_ATTR+']')]
      .map(n=>n.getAttribute(MESSAGE_SCOPE_ATTR)).filter(Boolean)):new Set();
    // Some shells carry their own conversation identity. Reject mismatched
    // children even if the outer transcript has already changed its marker.
    if(id&&[...scopes].some(scope=>scope!==id))return true;
    if(ids.some(id=>currentIds.has(id)))return false;
    const reliable=ids.filter(reliableDOMId);
    if(reliable.length) {
      if(!reliable.some(id=>foreignTurnIds.has(id)))return false;
      // Copied/forked conversation histories may legitimately reuse IDs.
      // Permit a fresh node carrying both matching scope markers, or API
      // confirmation above; an old still-mounted shell remains quarantined.
      return !(id&&scopes.has(id)&&timelineBindingState==='matched'&&(!oldScope||oldScope===currentScope));
    }
    return !!oldScope&&oldScope!==currentScope;
  }
  function conversationDOMReady() {
    const root=getTranscriptRoot();
    return !!root&&root===acceptedTranscript&&currentScope===conversationScope();
  }
  function normalizedText(element) {
    return (element?.innerText || element?.textContent || '').replace(/\s+/g, ' ').trim();
  }
  function getPromptText(node) {
    if (!node) return '';
    const user = node.matches(USER_SELECTOR) ? node : node.querySelector(USER_SELECTOR);
    if (!user) return '';
    const body = user.querySelector('[data-search-result-target] .text-size-chat, .text-size-chat.whitespace-pre-wrap, [data-search-result-target], .whitespace-pre-wrap') || user;
    return normalizedText(body).slice(0, CONFIG.maxPromptLength);
  }
  function getAssistantSummary(node) {
    // Saved 2026 automation pages mark assistant output with a search-unit key,
    // not a user bubble. The visible answer headline is more useful than an empty '问题'.
    const unit = node.querySelector('[data-chatgpt-search-unit-key$=":assistant"], [data-content-search-unit-key$=":assistant"], [data-conversation-role="assistant"]');
    if (!unit) return '';
    const title = node.querySelector('[data-chatgpt-search-unit-key$=":assistant"] button span.truncate');
    const taskName = normalizedText(title);
    const headline = unit.querySelector('h1,h2,h3,[class*="markdown"] h4,p,[data-message-content]') ||
      node.querySelector('[data-conversation-role="assistant"]')?.parentElement?.querySelector('h1,h2,h3,p');
    let snippet = normalizedText(headline);
    if (!snippet) {
      // Avoid copying button text, citations and the entire long AI answer.
      const content = unit.querySelector('.markdown, [class*="markdown"], .prose');
      snippet = normalizedText(content).slice(0, 90);
    }
    if (snippet === 'ChatGPT said:' || /^ChatGPT said:/.test(snippet)) snippet = '';
    return [taskName, snippet].filter(Boolean).join(' · ').slice(0, CONFIG.maxPromptLength);
  }
  function formatTurnTime(node) {
    const raw = node.querySelector('time[datetime]')?.getAttribute('datetime');
    if (!raw) return '';
    const date = new Date(raw);
    if (!Number.isFinite(date.valueOf())) return '';
    // Browser local timezone, consistent with the visible ChatGPT timestamps.
    return `${String(date.getMonth()+1).padStart(2,'0')}/${String(date.getDate()).padStart(2,'0')} ${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`;
  }
  function turnTime(node) {
    const raw = node.querySelector('time[datetime]')?.getAttribute('datetime');
    const time = raw ? Date.parse(raw) : NaN;
    return Number.isFinite(time) ? time : null;
  }
  function isUserShell(shell) {
    if (shell.hasAttribute('data-turn-key')) return true; // Includes scheduled assistant-only turns.
    const role=(shell.getAttribute('data-turn')||'').toLowerCase();
    if (role==='user') return true;
    if (role==='assistant') return true; // Assistant-only announcements are navigable too.
    return !!shell.querySelector(USER_SELECTOR) || !!shell.querySelector('[data-chatgpt-search-unit-key$=":assistant"]');
  }
  function getMessageIdsInDOM(node) {
    if (!node) return [];
    const ids = new Set();
    const key = node.closest('[data-turn-key]') || node.querySelector('[data-turn-key]');
    if (key?.getAttribute('data-turn-key')) ids.add(key.getAttribute('data-turn-key'));
    for(const unit of node.querySelectorAll('[data-chatgpt-search-message-ids]'))
      for (const id of (unit.getAttribute('data-chatgpt-search-message-ids') || '').split(/\s+/)) if (id) ids.add(id);
    for(const el of [node,...node.querySelectorAll('[data-message-id], [data-message-uuid]')])
      for (const attr of ['data-message-id','data-turn-id','data-message-uuid']) if (el.getAttribute(attr)) ids.add(el.getAttribute(attr));
    return [...ids];
  }
  function getMessageIdFromDOM(node) {
    return getMessageIdsInDOM(node)[0] || '';
  }
  function detectTurns() {
    const transcript=getTranscriptRoot();
    foreignShellCount=0;
    if (!transcript) return [];
    const shells=[...transcript.querySelectorAll(SHELL_SELECTOR)];
    let nodes=shells.filter(isUserShell);
    if (!nodes.length) {
      nodes=[...transcript.querySelectorAll(USER_SELECTOR+', [data-chatgpt-search-unit-key$=":assistant"]')]
        .map(el => el.closest(SHELL_SELECTOR)||el).filter(el=>transcript.contains(el));
    }
    const unique=[];
    for(const node of nodes) {
      if(unique.some(n => n===node || n.contains(node))) continue;
      unique.push(node);
    }
    const currentIds=foreignTurnIds.size?new Set(apiTurns.flatMap(turnIds)):new Set();
    const candidates=unique.map(node=>({node,ids:getMessageIdsInDOM(node)})).filter(({node,ids})=>{
      if(node.closest(TIMELINE_EXCLUDED)||foreignTurnShell(node,ids,currentIds)){foreignShellCount++;return false;}
      return true;
    });
    return candidates.map(({node,ids},i)=>{
      const id = ids[0] || '';
      if (!id && !anonymousDOMKeys.has(node)) anonymousDOMKeys.set(node, `local-${++anonymousDOMSerial}`);
      const key = id || anonymousDOMKeys.get(node);
      const prompt = getPromptText(node);
      const automated = !(node.matches(USER_SELECTOR)||node.querySelector(USER_SELECTOR));
      const timestamp = turnTime(node);
      let label = prompt;
      if (automated) {
        const stamp = formatTurnTime(node);
        const summary = getAssistantSummary(node) || '助手回复（无用户提问）';
        label = `⏱ ${stamp ? stamp+' · ' : ''}${summary}`;
      }
      if (label) knownLabels.set(key,label);
      const fallbackKey=node.querySelector('[data-chatgpt-search-unit-key^="fallback-turn-"]')?.getAttribute('data-chatgpt-search-unit-key') || '';
      const ordinalMatch=fallbackKey.match(/^fallback-turn-(\d+):/);
      return {node,id,key,ids,role:automated?'assistant':'user',time:timestamp,
        fallbackOrdinal:ordinalMatch ? Number(ordinalMatch[1]) : null,
        label:label || knownLabels.get(key) || `轮次 ${i+1}（内容尚未渲染）`,source:'dom'};
    });
  }
  // Outline state is per tab/conversation. Only IDs + fold states are persisted;
  // answer text and heading text stay in memory, never in local/session storage.
