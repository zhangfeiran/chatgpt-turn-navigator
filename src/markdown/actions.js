  const EXPORT_DOWNLOAD_MODE_KEY='chatgpt-turn-nav-download-mode-v1';
  let exportDownloadMode='picker';
  try{if(localStorage.getItem(EXPORT_DOWNLOAD_MODE_KEY)==='direct')exportDownloadMode='direct';}catch(_){}
  function exportPickerSupported() {
    return typeof window.showSaveFilePicker==='function';
  }
  function setExportDownloadMode(mode) {
    exportDownloadMode=mode==='direct'?'direct':'picker';
    try{localStorage.setItem(EXPORT_DOWNLOAD_MODE_KEY,exportDownloadMode);}catch(_){}
  }
  function initializeExportDownloadSettings() {
    const control=shadow.getElementById('exportDownloadMode'),help=shadow.getElementById('exportDownloadHelp');
    const render=()=>{
      control.value=exportDownloadMode;
      help.textContent=exportDownloadMode==='direct'?'按浏览器原有下载设置保存。':
        exportPickerSupported()?'每次选择文件位置和名称；上次目录由浏览器记忆。':'当前浏览器不支持原生另存为，将按普通下载处理。';
    };
    render();
    control.addEventListener('change',()=>{setExportDownloadMode(control.value);render();});
    window.addEventListener('storage',e=>{
      if(e.key===EXPORT_DOWNLOAD_MODE_KEY||e.key===null){exportDownloadMode=e.newValue==='direct'?'direct':'picker';render();}
    });
  }
  function exportChooseFile(suggestedName) {
    // Called directly in the initiating click, before any history request
    // or await. The browser manages the last directory for this picker ID.
    return window.showSaveFilePicker({
      id:'ctn-markdown-export',suggestedName,
      types:[{description:'Markdown 文档',accept:{'text/markdown':['.md']}}],
      excludeAcceptAllOption:true
    });
  }
  async function exportWriteChosenFile(handle,markdown,live) {
    if(!live())return false;
    const writable=await handle.createWritable();
    try {
      if(!live()){await writable.abort();return false;}
      await writable.write(markdown);
      if(!live()){await writable.abort();return false;}
      await writable.close();
      return true;
    } catch(error){try{await writable.abort();}catch(_){}throw error;}
  }
  async function exportMarkdown(kind='all',target=null,answerSelection=null,delivery='download') {
    // Do not export old DOM rows under a new route, even before the route
    // observer has had a chance to reset the conversation.
    if(currentScope!==conversationScope()){
      safeUpdate(true);setHint('对话刚切换，请在新目录中重新选择导出。',7000);return;
    }
    if(exportBusy)return;
    pinPanelOpen();
    const scope=conversationScope(),ticket=++exportEpoch;
    const live=()=>scope===conversationScope()&&scope===currentScope&&ticket===exportEpoch;
    const targetIds=target?turnIds(target):kind==='all'?[]:turnIds(turns[activeIndex]);
    const requestedAt=Date.now(),mode=exportDownloadMode;
    const usePicker=delivery==='download'&&mode==='picker'&&exportPickerSupported();
    const unsupported=delivery==='download'&&mode==='picker'&&!usePicker;
    const selection=()=>{
      const all=turns.map((turn,i)=>({turn,number:i+1}));
      return kind==='all'?all:all.filter(({turn})=>turnIds(turn).some(id=>targetIds.includes(id))).slice(0,1);
    };
    exportBusy=true;syncExportButtons();
    let handle=null;
    try {
      if(usePicker) {
        // A native save picker needs transient user activation. Do not wait
        // for API or heavy Markdown serialization before opening it.
        const initial=selection();
        if(!initial.length)throw new Error('当前尚未取得要导出的轮次，请加载后重试。');
        const suggestedName=exportFilename(exportTitle(),exportFileSuffix(kind,initial[0].number),requestedAt);
        setHint('请选择 Markdown 文件的保存位置和名称…',120000);
        try {handle=await exportChooseFile(suggestedName);}
        catch(error) {
          if(!live())return;
          if(error?.name==='AbortError'){setHint('已取消保存。');return;}
          if(error?.name==='SecurityError'||error?.name==='NotAllowedError')
            throw new Error('浏览器未允许打开另存为窗口。可在设置中切换为直接下载后重试。');
          throw error;
        }
        if(!live())return;
      }
      setHint(delivery==='copy'?'正在准备 Markdown 以复制…':'正在准备 Markdown 文件…',120000);
      safeUpdate(false);
      if(!live())return;
      let selected=selection();
      const hasBody=selected.length&&selected.every(({turn,number})=>!exportTurnBody(turn,number,answerSelection).missing.length);
      // Full history is optional. Keep the existing cooldown and never
      // scroll automatically to obtain history.
      const needHistory=kind==='all'?!apiComplete:!hasBody;
      if(needHistory&&chatId()&&Date.now()>=apiCooldownUntil)await loadApiIndex(false);
      if(!live())return;
      safeUpdate(false);
      if(!live())return;
      selected=selection();
      if(!selected.length)throw new Error('要导出的消息当前不在索引中，请重新选择。');
      const result=exportBuild(selected,kind,answerSelection,requestedAt);
      const detail=result.partial?'（部分内容，见文件说明）':'';
      if(delivery==='copy') {
        const copied=await copyMarkdownText(result.markdown);
        if(!live())return;
        setHint(copied?'已复制 '+result.count+' 轮 Markdown'+(result.partial?'（部分内容/快照）':'')+'。':'Markdown 已准备好，请在文本框中手动复制。',10000);
      } else if(handle) {
        // The user's chosen filename is authoritative. Partial status is
        // still recorded in the document and toast, never renamed silently.
        const saved=await exportWriteChosenFile(handle,result.markdown,live);
        if(saved&&live())setHint('已保存 '+result.count+' 轮 Markdown'+detail+'。',12000);
      } else {
        if(!live())return;
        exportDownload(result);
        setHint((unsupported?'浏览器不支持另存为，已按普通下载处理。':'')+'已发起 '+result.count+' 轮 Markdown 下载'+detail+'。',12000);
      }
    } catch(error){if(live())setHint('Markdown 操作失败：'+String(error?.message||error).slice(0,160),9000);}
    finally{if(ticket===exportEpoch){exportBusy=false;syncExportButtons();}}
  }

