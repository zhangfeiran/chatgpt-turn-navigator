  const OUTLINE_KEY = 'chatgpt-turn-nav-outline-v17:';
  const ANSWER_SELECTOR = '[data-final-response], [data-chatgpt-assistant-response], [data-response-body], [data-chatgpt-search-unit-key$=":assistant"], [data-content-search-unit-key$=":assistant"], [data-message-author-role="assistant"], [data-role="assistant"], [data-message-author="assistant"]';
  const BODY_SELECTOR = '[data-markdown-text-style="assistant-message"], .markdown, .prose, [class*="MarkdownRoot-"]';
  const HEADING_SELECTOR = 'h1,h2,h3,h4,h5,h6,[role="heading"][aria-level]';
  const OUTLINE_EXCLUDE = 'pre,code,blockquote,table,button,nav,aside,[role="dialog"],[role="menu"],[hidden],[aria-hidden="true"],.sr-only,[data-d-component="box"],[data-d-component="card"],[data-d-component="table"]';
  let expandedAnswers = new Set(), foldedHeadings = new Set(), answerCache = new Map();
  // Per-answer presets expose one, two, or three visible hierarchy levels.
  let answerDepths = new Map();
  // Default: show root-level headings. Manual closed answers/branches persist;
  // auto expansion of the currently read root is ephemeral and never persisted.
  let collapsedAnswers = new Set(), pinnedOpenHeadings = new Set();
  let activeAutoAnswerKey = '', activeAutoRootKey = '', autoOutlineRaf = 0;
  const WRAP_TITLES_KEY = 'chatgpt-turn-nav-wrap-titles-v1';
  let wrapTitles = false;
  try { wrapTitles = localStorage.getItem(WRAP_TITLES_KEY) === '1'; } catch (_) {}
  let navigationTargets = [], activeSectionKey = '', hintUntil = 0, hintTimer = 0;

  function outlineStorageKey() { return OUTLINE_KEY + location.pathname; }
  function loadOutlineState() {
    expandedAnswers = new Set(); foldedHeadings = new Set(); answerDepths = new Map();
    collapsedAnswers = new Set(); pinnedOpenHeadings = new Set();
    activeAutoAnswerKey = ''; activeAutoRootKey = '';
    if (autoOutlineRaf) cancelAnimationFrame(autoOutlineRaf);
    autoOutlineRaf = 0;
    try {
      const data = JSON.parse(sessionStorage.getItem(outlineStorageKey()) || 'null');
      if (data) {
        // Ignore pre-1.7.2 expansion state once on upgrade. Thereafter, restore
        // only the choices explicitly saved under the collapsed-by-default policy.
        if (data.defaultsVersion === 2 || data.defaultsVersion === 3)
          expandedAnswers = new Set((Array.isArray(data.answers) ? data.answers : []).filter(x=>typeof x==='string'));
        foldedHeadings = new Set((Array.isArray(data.headings) ? data.headings : []).filter(x=>typeof x==='string'));
        answerDepths = new Map((Array.isArray(data.depths) ? data.depths : []).filter(x=>
          Array.isArray(x) && typeof x[0]==='string' && [1,2,3,6].includes(x[1])));
        if (data.defaultsVersion === 3) {
          collapsedAnswers = new Set((Array.isArray(data.collapsedAnswers) ? data.collapsedAnswers : []).filter(x=>typeof x==='string'));
          pinnedOpenHeadings = new Set((Array.isArray(data.pinnedHeadings) ? data.pinnedHeadings : []).filter(x=>typeof x==='string'));
        }
      }
    } catch (_) {}
  }
  function saveOutlineState() {
    try {
      sessionStorage.setItem(outlineStorageKey(), JSON.stringify({
        defaultsVersion:3,
        answers:[...expandedAnswers].slice(-2000), headings:[...foldedHeadings].slice(-4000),
        depths:[...answerDepths].slice(-2000),
        collapsedAnswers:[...collapsedAnswers].slice(-2000),
        pinnedHeadings:[...pinnedOpenHeadings].slice(-4000)
      }));
    } catch (_) {}
  }
  function setHint(text, hold = 4000) {
    const el = shadow?.getElementById('hint');
    if (!el) return;
    clearTimeout(hintTimer);
    el.textContent = text;
    el.hidden = false;
    hintUntil = Date.now() + hold;
    // No permanently occupied bottom status row. Long operations refresh this toast.
    hintTimer = setTimeout(() => { if (el.isConnected) el.hidden = true; }, Math.min(hold, 9000));
  }
  function outermost(nodes) {
    return nodes.filter((node,i)=>!nodes.some((other,j)=>j!==i && other.contains(node)));
  }
  function headingText(node) {
    const copy = node.cloneNode(true);
    copy.querySelectorAll('button,.sr-only,[aria-hidden="true"],[data-testid*="citation"],'+
      '[data-citation-id],svg').forEach(n=>n.remove());
    return (copy.textContent || '').replace(/\s+/g,' ').trim().slice(0,300);
  }
  function decorateHeadings(answerKey, headings) {
    const stack = [], seen = new Map();
    return headings.map((h,i)=>{
      while(stack.length && stack.at(-1).level >= h.level) stack.pop();
      const parent = stack.length ? stack.at(-1).index : -1;
      const sameTextKey = `${h.level}:${h.text}`;
      const occurrence = seen.get(sameTextKey) || 0; seen.set(sameTextKey,occurrence+1);
      const result = {...h,key:`${answerKey}|h${i}`,index:i,parent,depth:stack.length,occurrence};
      stack.push({level:h.level,index:i});
      return result;
    });
  }
  const ANSWER_FINAL_SELECTOR='[data-final-response]:not([data-final-response="false"])';
  const ANSWER_IGNORE='[hidden],[aria-hidden="true"],[inert],.sr-only,[data-markdown-copy="exclude"],'+
    '[data-message-channel="analysis"],[data-channel="analysis"],[data-message-channel="commentary"],[data-channel="commentary"],'+
    '[data-message-author-role="tool"],[data-role="tool"],[data-message-author-role="system"]';
  const ANSWER_CHROME=ANSWER_IGNORE+',button,nav,aside,script,style,template,[role="toolbar"],[role="menu"],h1[data-conversation-role],h2[data-conversation-role],h3[data-conversation-role],h4[data-conversation-role],h5[data-conversation-role],h6[data-conversation-role]';
  const LAYOUT_HEADING_SELECTOR='[data-d-component="grid"],[data-d-component="grid-item"],[data-d-component="flow"],[data-d-component="flow-item"]';
  function isLayoutHeading(node) {
    // DIL metric/card-grid titles use semantic H1/H2 for typography, not document sections.
    return !!node.closest(LAYOUT_HEADING_SELECTOR) || node.matches('[data-d-component="title"][data-d-tabular-nums="true"]');
  }
  function answerNodeExcluded(node) {
    if(node.closest(USER_SELECTOR)||node.closest(ANSWER_IGNORE))return true;
    for(let p=node;p;p=p.parentElement) {
      if(p.style?.display==='none'||p.style?.visibility==='hidden')return true;
      if(p.classList.contains('hidden')&&getComputedStyle(p).display==='none')return true;
      if(p.matches(SHELL_SELECTOR))break;
    }
    return false;
  }
  function answerBodyRoots(root) {
    const bodies=outermost([...(root.matches(BODY_SELECTOR)?[root]:[]),...root.querySelectorAll(BODY_SELECTOR)]);
    if(bodies.length)return bodies.filter(n=>!answerNodeExcluded(n));
    const responses=outermost([...(root.matches('[data-response-body]')?[root]:[]),...root.querySelectorAll('[data-response-body]')]);
    return (responses.length?responses:[root]).filter(n=>!answerNodeExcluded(n));
  }
  function answerHasPayload(root) {
    const rich='img,video,audio,canvas,iframe,math,[data-math-source]:not([data-math-source=""]),'+
      '[data-chatgpt-copy-code]:not([data-chatgpt-copy-code=""]),[data-chatgpt-mermaid-preview],'+
      '[data-markdown-copy="code-block"],[data-d-component="svg"],[data-d-component="chart"],svg[aria-label]';
    for(const body of answerBodyRoots(root)) {
      if(body.matches(ANSWER_CHROME))continue;
      if(body.matches(rich))return true;
      const walker=document.createTreeWalker(body,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT,{acceptNode(n){
        if(n.nodeType===1 && (n.matches(ANSWER_CHROME)||n.style?.display==='none'||n.style?.visibility==='hidden'))return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }});
      for(let n=walker.nextNode();n;n=walker.nextNode()) {
        if(n.nodeType===1) {
          if(n.matches(rich))return true;
          continue;
        }
        // Empty wrappers and accessibility labels are not answers. Short real
        // answers, including numeric answers, still count as content.
        const text=(n.nodeValue||'').trim();
        if(text&&!/^(?:ChatGPT said|You said|ChatGPT 说|你说|您说|Latest response)\s*[:：]?$/i.test(text))return true;
      }
    }
    return false;
  }
  function answerIds(node) {
    // Prefer IDs attached to actual response content over wrapper search IDs,
    // which can include earlier streaming fragments and transient messages.
    for(const attrs of [['data-response-body'],['data-chatgpt-selection-message-id','data-message-id','data-message-uuid','data-dil-message-id','data-dil-source-message-id'],['data-chatgpt-search-message-ids']]) {
      const ids=new Set();
      const selector=attrs.map(a=>'['+a+']').join(',');
      for(const el of [node,...node.querySelectorAll(selector)]) {
        if(answerNodeExcluded(el))continue;
        for(const attr of attrs)for(const id of (el.getAttribute(attr)||'').split(/\s+/))if(id)ids.add(id);
      }
      if(ids.size)return [...ids];
    }
    return [];
  }
  function getDOMAnswerState(turn) {
    const node=turn.node;
    if(!node?.isConnected)return {observed:false,answers:[]};
    return contentTracker.read(node,'outline',turn.key,()=>{
      contentTracker.metrics.outlineBuilds++;
      const collect=selector=>outermost([...(node.matches(selector)?[node]:[]),...node.querySelectorAll(selector)]);
      let roots=collect(ANSWER_SELECTOR);
      if(!roots.length)roots=collect(BODY_SELECTOR);
      const observed=roots.length>0;
      if(!roots.length&&turn.role==='assistant'&&!node.querySelector(USER_SELECTOR))roots=[node];
      // New pages explicitly mark final replies. Once a nonempty final reply
      // exists, activity/streaming siblings are not additional answers.
      const usable=roots.filter(n=>!answerNodeExcluded(n)&&answerHasPayload(n));
      const finals=collect(ANSWER_FINAL_SELECTOR).filter(n=>!answerNodeExcluded(n)&&answerHasPayload(n));
      const selected=finals.length?finals:usable;
      const answers=[];
      for(const root of selected) {
        const ids=answerIds(root);
        const key=ids[0]||`${turn.key}|reply${roots.indexOf(root)>=0?roots.indexOf(root):answers.length}`;
        const contentRoots=answerBodyRoots(root);
        const headings=[...root.querySelectorAll(HEADING_SELECTOR)].map(h=>{
          if(h.closest(USER_SELECTOR)||h.closest(OUTLINE_EXCLUDE)||h.closest(ANSWER_IGNORE)||isLayoutHeading(h))return null;
          if(!contentRoots.some(body=>body.contains(h)))return null;
          const text=headingText(h);
          if(!text||/^(ChatGPT said|You said|你说|您说|ChatGPT 说)\s*[:：]?$/i.test(text))return null;
          return {node:h,text,level:clamp(Number(h.getAttribute('aria-level'))||Number(h.tagName.slice(1))||2,1,6),source:'dom'};
        }).filter(Boolean);
        const answer={key,ids,node:root,source:'dom',provisional:!finals.length&&!!root.closest('[data-final-response="false"]'),headings:decorateHeadings(key,headings)};
        // A reused message ID may have several DOM copies during a render.
        // Prefer the latest nonempty copy, not a second answer entry.
        const index=answers.findIndex(a=>sameAnswer(a,answer));
        if(index<0)answers.push(answer);else answers[index]=answer;
      }
      return {observed:observed||selected.length>0,answers};
    });
  }
  function getDOMAnswers(turn) {return getDOMAnswerState(turn).answers;}
  function answerInInventory(turn,id) {
    return !turn.answerInventory||(turn.answers||[]).some(a=>a.key===id||(a.ids||[]).includes(id));
  }
  function sameAnswer(a,b) {
    return a.key===b.key || (a.ids||[]).some(id=>(b.ids||[]).includes(id));
  }
  function enrichTurn(turn) {
    const state=getDOMAnswerState(turn),dom=state.answers,cached=answerCache.get(turn.key)||[];
    const remote=turn.answers||[];
    // A mounted, observed reply inventory is authoritative even when empty.
    // Retain this inventory across virtualization instead of unioning stale fragments.
    const answerInventory=state.observed||!!turn.answerInventory;
    let answers;
    if (state.observed) {
      // Live DOM is authoritative (DIL UI cards and Markdown may differ from API).
      answers = dom;
      for (const a of dom) {
        for (const old of [...cached,...remote].filter(b=>sameAnswer(a,b))) {
          if (expandedAnswers.has(old.key)) expandedAnswers.add(a.key);
          if (collapsedAnswers.has(old.key)) collapsedAnswers.add(a.key);
          if (answerDepths.has(old.key) && !answerDepths.has(a.key))
            answerDepths.set(a.key,answerDepths.get(old.key));
          // Reconciliation may replace a DOM answer's identity; transfer pin states
          // only for matching heading positions/text to prevent pinning a wrong title.
          for (let hi=0;hi<Math.min(old.headings.length,a.headings.length);hi++) {
            const from=old.headings[hi],to=a.headings[hi];
            if(from.level!==to.level || from.text!==to.text) continue;
            if(pinnedOpenHeadings.has(from.key)) pinnedOpenHeadings.add(to.key);
            if(foldedHeadings.has(from.key)) foldedHeadings.add(to.key);
          }
        }
      }
    } else {
      answers = turn.answerInventory ? remote : remote.length ? remote.map(a=>{
        const old=cached.find(b=>sameAnswer(a,b));
        return old?.headings.length ? {...old,source:'cache'} : a;
      }) : cached;
      answers = answers.map(a=>({...a,node:a.node?.isConnected?a.node:null,
        headings:a.headings.map(h=>({...h,node:h.node?.isConnected?h.node:null}))}));
    }
    if (answerInventory||answers.length) {
      answerCache.set(turn.key,answers);
      if (answerCache.size>1500) answerCache.delete(answerCache.keys().next().value);
    }
    return {...turn,answers,answerInventory,answerDOMObserved:state.observed};
  }
  function rawMessageText(item) {
    const c=item?.message?.content||item?.content||{};
    if(typeof c==='string') return c;
    let parts=c.parts||c.content||[];
    if(!Array.isArray(parts)) parts=[parts];
    return parts.map(x=>readable(x)||readable(x?.text)||readable(x?.content)||readable(x?.text?.value)).filter(Boolean).join('\n') || readable(c.text)||readable(c.value);
  }
  function plainMarkdownTitle(text) {
    return text.replace(/!\[([^\]]*)\]\([^)]*\)/g,'$1').replace(/\[([^\]]+)\]\([^)]*\)/g,'$1')
      .replace(/<[^>]*>/g,'').replace(/\*\*|__|~~|`/g,'').replace(/(^|[^\w])(\*|_)(?=\S)(.+?\S|\S)\2(?=$|[^\w])/g,'$1$3').replace(/\\([\\`*_{}\[\]()#+.!>-])/g,'$1')
      .replace(/\s+/g,' ').trim().slice(0,300);
  }
  function markdownHeadings(text) {
    const out=[],lines=text.split(/\r?\n/); let fence=null, htmlComment=false;
    for(let i=0;i<lines.length;i++) {
      const line=lines[i];
      if(htmlComment) {if(line.includes('-->')) htmlComment=false;continue;}
      if(/^\s*<!--/.test(line)) {htmlComment=!line.includes('-->');continue;}
      const f=line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
      if(f) {
        if(!fence) fence={char:f[1][0],size:f[1].length};
        else if(f[1][0]===fence.char && f[1].length>=fence.size && !f[2].trim()) fence=null;
        continue;
      }
      if(fence || /^(?: {4}|\t|\s*>)/.test(line)) continue;
      const atx=line.match(/^ {0,3}(#{1,6})(?:[ \t]+(.*?)|\s*)$/);
      if(atx) {
        const title=plainMarkdownTitle((atx[2]||'').replace(/\s+#+\s*$/,''));
        if(title) out.push({text:title,level:atx[1].length,node:null,source:'api'});
      } else if(line.trim() && i+1<lines.length && /^ {0,3}(?:=+|-+)\s*$/.test(lines[i+1]) &&
        !/^\s*(?:[-*+]\s|\d+[.)]\s|<)/.test(line)) {
        const title=plainMarkdownTitle(line);
        if(title) out.push({text:title,level:lines[i+1].trim()[0]==='='?1:2,node:null,source:'api'});
        i++;
      }
    }
    return out;
  }
  function apiAnswer(item,id) {
    try {
      return {key:id,ids:[id],node:null,source:'api',headings:decorateHeadings(id,markdownHeadings(rawMessageText(item)))};
    } catch (_) {
      apiOutlineErrors++;
      return {key:id,ids:[id],node:null,source:'api',headings:[]};
    }
  }
  function isInHeadingSubtree(answer,heading,rootKey) {
    let current=heading;
    while(current) {
      if(current.key===rootKey) return true;
      current=current.parent>=0 ? answer.headings[current.parent] : null;
    }
    return false;
  }
  function isOutlineHeadingFolded(answer,heading) {
    // Explicit user action always outranks auto-follow (including explicit close).
    if(foldedHeadings.has(heading.key)) return true;
    for(const key of pinnedOpenHeadings) {
      if(key.startsWith(answer.key+'|') && isInHeadingSubtree(answer,heading,key)) return false;
    }
    const limit=answerDepths.get(answer.key);
    if(limit) return heading.depth >= limit-1; // Manual H1/H2/H3 choice locks the depth.
    if(activeAutoAnswerKey===answer.key && activeAutoRootKey &&
       isInHeadingSubtree(answer,heading,activeAutoRootKey)) return false;
    return true; // Default H1 outline: show roots, fold their descendants.
  }
  function materializeOutlineDepth(answer) {
    // Kept as a compatibility helper: manual heading choices no longer destroy
    // the saved per-answer depth preset.
    answerDepths.delete(answer.key);
  }
  function setAnswerOutlineDepth(answer,depth) {
    if(![1,2,3].includes(depth)) return;
    if(lastSearch) {search.value='';lastSearch='';searchSelection=0;}
    collapsedAnswers.delete(answer.key);
    expandedAnswers.add(answer.key);
    // Clicking an already selected preset returns to automatic follow mode.
    if(answerDepths.get(answer.key)===depth) answerDepths.delete(answer.key);
    else answerDepths.set(answer.key,depth);
    for(const h of answer.headings) {
      foldedHeadings.delete(h.key);pinnedOpenHeadings.delete(h.key);
    }
    saveOutlineState();renderList();
  }
  function expandAllOutlines(expand) {
    if(!expand && lastSearch) {search.value='';lastSearch='';searchSelection=0;}
    for(const t of turns) for(const a of t.answers||[]) {
      if(expand) {
        collapsedAnswers.delete(a.key);expandedAnswers.add(a.key);
        answerDepths.set(a.key,6); // All available heading levels.
      } else {
        collapsedAnswers.add(a.key);expandedAnswers.delete(a.key);
        answerDepths.delete(a.key);
      }
    }
    if(expand) {foldedHeadings.clear();pinnedOpenHeadings.clear();}
    saveOutlineState();renderList();
    setHint(expand?'已展开全部回答的章节。':'已折叠全部回答目录。');
  }
  function focusCurrentOutline() {
    if(seekingIndex<0) updateActive();
    for(const a of turns[activeIndex]?.answers||[]) {
      expandedAnswers.add(a.key);collapsedAnswers.delete(a.key);
      a.headings.forEach(h=>{foldedHeadings.delete(h.key);pinnedOpenHeadings.delete(h.key);});
      answerDepths.set(a.key,6);
    }
    search.value=''; lastSearch=''; mountedOnly=false;
    syncFilterButton();
    saveOutlineState(); renderList(); updateActiveSection();
    const link=[...list.querySelectorAll('.toc-link')].find(el=>el.dataset.section===activeSectionKey);
    scrollWithinList(link || list.querySelector(`.item[data-idx="${activeIndex}"]`));
  }
  function scrollWithinList(node) {
    if(!node) return;
    const r=node.getBoundingClientRect(),box=list.getBoundingClientRect();
    if(r.top<box.top+8) list.scrollTop+=r.top-box.top-8;
    else if(r.bottom>box.bottom-8) list.scrollTop+=r.bottom-box.bottom+8;
  }
  function resolveOutlineNode(turn,target) {
    const shell=findMountedTurn(turn);
    if(!shell) return null;
    if(!target) return shell;
    const answers=getDOMAnswers({...turn,node:shell});
    let answer=answers.find(a=>a.key===target.answerKey || a.ids.some(id=>(target.answerIds||[]).includes(id)));
    // Only allow index fallback for anonymous bodies. Never jump to a different known message.
    if(!answer && target.anonymous && answers[target.answerIndex]) answer=answers[target.answerIndex];
    if(!answer) return null;
    if(target.kind==='answer') return answer.node;
    const matches=answer.headings.filter(h=>h.level===target.level && h.text===target.text);
    const match=matches[target.occurrence||0];
    return match?.node || null;
  }
  function outlineTarget(answer,answerIndex,h=null) {
    return {kind:h?'heading':'answer',answerKey:answer.key,answerIds:answer.ids,answerIndex,
      anonymous:!answer.ids.length,...(h?{text:h.text,level:h.level,occurrence:h.occurrence,sectionKey:h.key}:{})};
  }
  function updateActiveSection() {
    let current='', currentAnswer=null, currentHeading=null;
    const timeline=getTimeline();
    if(timeline && turns.length) {
      const boundary=timeline.getBoundingClientRect().top+Math.min(120,timeline.clientHeight*.25);
      let top=-Infinity;
      for(const answer of turns[activeIndex]?.answers||[]) {
        // Don't carry the previous answer's H1 into the next reply.
        const box=answer.node?.isConnected?answer.node.getBoundingClientRect():null;
        if(box && (box.bottom<=boundary || box.top>boundary+2)) continue;
        for(const heading of answer.headings) {
          if(!heading.node?.isConnected || !timeline.contains(heading.node)) continue;
          const rect=heading.node.getBoundingClientRect();
          if(rect.height>0 && rect.top<=boundary+2 && rect.top>top) {
            top=rect.top;current=heading.key;currentAnswer=answer;currentHeading=heading;
          }
        }
      }
    }
    activeSectionKey=current;
    let rootKey='',answerKey='';
    if(currentAnswer && currentHeading) {
      let root=currentHeading;
      while(root.parent>=0) root=currentAnswer.headings[root.parent];
      rootKey=root.key;answerKey=currentAnswer.key;
    }
    const changed=rootKey!==activeAutoRootKey || answerKey!==activeAutoAnswerKey;
    activeAutoRootKey=rootKey;activeAutoAnswerKey=answerKey;
    if(panel?.classList.contains('open')) {
      const visibleCurrent=list.querySelector('.toc-link[data-section="'+current+'"]');
      const highlighted=visibleCurrent ? current : rootKey;
      for(const el of list.querySelectorAll('.toc-link')) {
        const active=el.dataset.section===highlighted;
        el.classList.toggle('section-active',active);
        if(active) el.setAttribute('aria-current','location');else el.removeAttribute('aria-current');
      }
      // One queued list rebuild per root transition. No state is saved, and
      // scrolling does not override manual choices or move the main transcript.
      if(changed && !lastSearch && !autoOutlineRaf) {
        autoOutlineRaf=requestAnimationFrame(()=>{
          autoOutlineRaf=0;
          if(panel?.classList.contains('open') && !lastSearch)renderList();
        });
      }
    }
  }
  function cancelSeek() {
    const running=navigation.current;
    navigation.cancel('user');jumpSerial++;seekingIndex=-1;
    if(running)setHint('已停止自动查找/扫描，保留你当前的正文位置。');
  }

