  function isChatPage() { return CHAT_PATH.test(location.pathname); }
  function update(force = false) {
    runtimeMetrics.updates++;
    if (!host?.isConnected) document.body?.appendChild(host);
    currentURL=location.href;
    if (currentScope !== conversationScope()) {
      const nextScope=conversationScope();
      rememberOutgoingTurns(nextScope);
      // Reset before attaching observers or reading any DOM for the new route.
      currentScope=nextScope; fetchGeneration++; jumpSerial++; seekingIndex = -1;
      // Clear cross-conversation data before any UI work that could throw.
      turns=[];indexCatalog=[];apiTurns=[];apiPending=null;apiKey='';
      answerCache.clear();force=true;
      apiController?.abort();apiController=null;
      navigation.cancel('conversation');geometry.reset();orderEvidence.reset();contentTracker.reset();
      apiCooldownUntil=0;searchBodyMemo.clear();
      apiComplete=false;apiFailures=0;apiRetryAt=0;apiOutlineErrors=0;
      resetExportState();
      if(shadow){shadow.getElementById('copyFallback').hidden=true;shadow.getElementById('copyText').value='';shadow.getElementById('mdActions').hidden=true;}
      resumePoint=readingStore.load(conversationScope());readingTouched=false;lastReadingPoint=null;
      clearTimeout(readingTimer);syncReadingButton();
      if(scanToken)scanToken.cancelled=true;
      scanToken=null;scanBusy=false;scanLastSteps=0;scanLastSeen=0;
      if(shadow){const rebuild=shadow.getElementById('rebuildOrder');if(rebuild)rebuild.textContent='↕ 扫描校正排序';}
      totalOrderCorrections=0;lastOrderCheck={mountedCompared:0,corrected:false,corrections:0};
      totalSpatialCorrections=0;lastSpatialCheck={observed:0,corrected:false,corrections:0};
      apiStatus = '等待读取'; apiError = ''; apiPages = 0; apiTruncated=false;
      knownLabels.clear(); lastFingerprint = '';
      clearTimeout(hoverCloseTimer);preview.style.display='none';
      // Keep a pinned directory open across sidebar navigation, but clear
      // its content immediately. Do not leave old rows clickable.
      if(!isChatPage()){pinned=false;togglePanel(false);}
      list.replaceChildren();list.scrollTop=0;counter.textContent='0 轮';
      search.value = ''; lastSearch = '';
      returnPositions = []; updateReturnButton();
      mountedOnly = false; searchSelection = 0; filteredIndices = [];
      syncFilterButton();
      activeIndex = 0; activeSectionKey=''; navigationTargets=[]; loadOutlineState(); hintUntil=0;
      clearTimeout(hintTimer);hintTimer=0;const hintEl=shadow?.getElementById('hint');if(hintEl)hintEl.hidden=true;
    }
    // Re-select the real transcript, even if its old scroll container is
    // still connected, and attach observers to the selected conversation.
    if(lifecycle)lifecycle.flush();else getTimeline(true);
    refreshRightInset();
    host.dataset.theme = document.documentElement.classList.contains('dark') ? 'dark' : 'light';
    const dom = detectTurns();
    const enabled = (isChatPage() || dom.length > 0) && innerWidth >= CONFIG.minViewportWidth && isVisible;
    host.dataset.disabled = enabled ? 'false' : 'true';
    if (!enabled) {acceptedTranscript=null;return;}
    const previousActive=turns[activeIndex];
    turns = mergeTurns(dom).map(enrichTurn);
    if(previousActive) {
      const ids=new Set(turnIds(previousActive)), found=turns.findIndex(t=>turnIds(t).some(id=>ids.has(id)));
      if(found>=0) activeIndex=found;
    }
    for(const turn of turns) {
      try { captureExportDOM(turn); } catch (_) { /* Export capture must not block the navigator. */ }
    }
    acceptedTranscript=dom.length?getTranscriptRoot():null;
    indexCatalog=turns.map(metadataSnapshot);
    // Retain outlines, not detached DOM trees. The live turns array owns live nodes.
    for(const t of indexCatalog) if(t.answers.length) answerCache.set(t.key,t.answers);
    counter.textContent = `${turns.length ? Math.min(activeIndex+1,turns.length) + ' / ' : ''}${turns.length} 轮`;
    const unmounted=turns.filter(t=>!t.node).length, mounted=turns.length-unmounted;
    syncFilterButton();
    // Routine indexing details are available in #coverage and diagnostics, not the footer.
    const fingerprint = (bodySearch&&lastSearch?String(exportContentRevision):'')+turns.map(t => `${t.key}:${t.label}:${t.role}:${!!t.node}:`+(t.answers||[]).map(a=>`${a.key}:${a.source}:`+a.headings.map(h=>`${h.level}:${h.text}:${!!h.node?.isConnected}`).join('|')).join('~')).join('\u0001');
    if (force || fingerprint !== lastFingerprint) {
      lastFingerprint = fingerprint;
      if (panel.classList.contains('open')) renderList();
    }
    renderTicks();updateActive();updateCoverage();syncReadingButton();
    archiveObserve();
    if (chatId() && !apiPending && apiKey !== `${location.origin}:${chatId()}`) {
      // Read once per conversation, not on every DOM mutation.
      const expectedScope=currentScope;
      setTimeout(()=>{if(currentScope===expectedScope&&conversationScope()===expectedScope)loadApiIndex();},150);
    }
  }
  function refreshDirectory() {
    // Keep valid unmounted history for this conversation, but never reuse a
    // cached DOM binding or parsing memo when the user asks to re-read.
    apiFailures=0;apiRetryAt=0;apiCooldownUntil=0;
    invalidateTimelineBinding();contentTracker.reset();exportDOMMemo=new WeakMap();
    lastFingerprint='';
    safeUpdate(true);
    if(currentScope===conversationScope()&&chatId())void loadApiIndex(true);
  }
  function scheduleUpdate() {
    // Throttle instead of trailing-only debounce: streaming never starves indexing.
    if(updateTimer) return;
    updateTimer=setTimeout(()=>{updateTimer=0;safeUpdate();},CONFIG.refreshDelayMs);
  }

