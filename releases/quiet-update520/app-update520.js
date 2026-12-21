/* Refresh the app shell without clearing sign-in, saved settings or game data. */
(function(root){
  'use strict';
  const current=Number(document.querySelector('meta[name="app-version"]')?.content)||345;
  let view='auth',latest=current,checking,registration,banner,message,button,applying=false,verified=false;
  // A nested table can cover WORLD or a club without changing the parent route.
  const surfaces=[
    '.poker-room','.card-game-room','.w491-game','.ww-game','.ft-overlay','.wx-practice',
    '.additional-table-lobby','dialog.wg501[open]','dialog.pt-cup513-surface[open]',
    'dialog.pt-rummy514[open][data-full="true"]','iframe[src^="casino/world483.html"]'
  ].join(',');
  const atTable=()=>String(view).endsWith('-table') ||
    String(root.__pkAppView||'').endsWith('-table') || !!document.querySelector(surfaces);
  const pending='A new version is ready.';
  const paused='Return to the lobby before updating.';
  const dismissalKey='pkDismissedWebRelease';
  let dismissed=0, changes, active=false, generation=0;
  try { dismissed=Number(root.localStorage.getItem(dismissalKey))||0; } catch {}
  const hide=()=>{if(banner)banner.hidden=true;};
  const eligible=()=>verified && latest>current && latest!==dismissed;
  const inLobby=()=>['clubs','lobby','world'].includes(root.__pkAppView||view);
  function dismiss(){
    if(latest>current&&verified){
      dismissed=latest;
      try {root.localStorage.setItem(dismissalKey,String(latest));} catch {}
    }
    hide();
    reconcile();
  }
  // Listen only while there is a prompt, deferred release or pending install.
  // Portal transitions do not all call setView. Never observe card animations or clocks.
  function observe(){
    if(!document.body||!root.MutationObserver)return;
    if(!changes){
      changes=new root.MutationObserver(records=>{
        for(const record of records){
          if(record.type==='attributes'||[...record.addedNodes,...record.removedNodes].some(el=>
            el.nodeType===1 && (el.matches(surfaces)||el.querySelector(surfaces)))){
            reconcile();return;
          }
        }
      });
      changes.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open','data-full']});
    }
  }
  function reconcile(){
    const playing=atTable();
    if(playing&&!active)generation++;
    active=playing;
    if(playing)hide();
    else if(eligible()&&inLobby()&&!applying&&(!banner||banner.hidden))render(pending);
    else if(!inLobby()&&banner&&!banner.hidden&&message.textContent===pending)hide();
    if(checking||eligible()||applying||(banner&&!banner.hidden))observe();
    else if(changes){changes.disconnect();changes=null;}
  }
  const offline='Could not check for updates. Check your connection and try again.';
  async function read(url,format){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
    try{
      const response=await fetch(url,{cache:'no-store',signal:controller.signal});
      if(!response.ok)throw Error('Update unavailable');
      return await response[format]();
    }finally{clearTimeout(timer);}
  }
  function render(text){
    if(atTable()){hide();return;}
    observe();
    if(!banner){
      banner=document.createElement('aside');banner.className='app-update-notice';banner.setAttribute('aria-label','App update');
      message=document.createElement('span');message.setAttribute('role','status');
      button=document.createElement('button');button.type='button';button.addEventListener('click',()=>apply(true));
      const close=document.createElement('button');close.type='button';close.textContent='×';close.setAttribute('aria-label','Dismiss update notice');close.addEventListener('click',dismiss);
      banner.append(message,button,close);document.body.append(banner);
    }
    banner.hidden=false;
    message.textContent=text||pending;
    button.textContent=applying?'Loading update…':latest>current?'Update now':'Reload app';
    button.hidden=!verified;button.disabled=atTable()||applying;
    const output=document.getElementById('repair-status');if(output)output.textContent=message.textContent;
  }
  async function check(manual=false, reloading=false){
    if(document.hidden&&!manual)return;
    const started=generation, blocked=atTable();
    if(manual||reloading)observe();
    if(!checking)checking=(async()=>{
      try{
        registration?.update().catch(()=>{});
        // A fresh URL also avoids an old CDN response at the installed app's origin.
        const release=await read('assets/release.json?check='+Date.now(),'json'),version=Number(release.version);
        if(!Number.isSafeInteger(version)||version<1)throw Error('Invalid release');
        verified=true;latest=version;
      }catch(_){verified=false;}
    })().finally(()=>checking=null);
    await checking;
    if(!verified){
      if(manual&&!blocked&&started===generation)render(offline);
      else if(!applying)hide();
      reconcile();
      return offline;
    }
    if(atTable()||blocked||started!==generation){
      reconcile();
      return latest>current?paused:'You’re up to date · v'+current;
    }
    if(manual&&latest>current)return apply();
    const result=latest>current?pending:'You’re up to date · v'+current;
    if(manual)render(result);
    else if(latest<=current&&banner&&message.textContent===pending)hide();
    reconcile();
    return result;
  }
  async function apply(force=false){
    if(atTable()){reconcile();return paused;}
    const started=generation;
    if(applying)return 'Loading the latest app…';
    if(!verified)return offline;
    if(!force&&latest<=current)return 'You’re up to date · v'+current;
    applying=true;render('Loading the latest app…');
    try{
      const url=new URL(root.location.href);
      if(url.pathname.endsWith('/update.html'))url.pathname=url.pathname.slice(0,-'update.html'.length);
      // Keep v=lobby and other navigation parameters; appVersion is separate.
      url.searchParams.set('appVersion',String(latest));url.searchParams.set('reload',String(Date.now()));
      const html=await read(url.href,'text');
      const match=html.match(/<meta\s+name=["']app-version["']\s+content=["'](\d+)["']/i);
      if(!match||Number(match[1])<latest)throw Error('The latest app is not available yet');
      // A player can enter a table while the network request is pending.
      if(atTable()||started!==generation){hide();return paused;}
      root.location.replace(url.href);
      return 'Starting the updated game…';
    }catch(_){if(atTable()||started!==generation){hide();return paused;}const result='The update could not load. Check your connection and try again.';render(result);return result;}
    finally{applying=false;if(button){button.disabled=atTable();button.textContent=latest>current?'Update now':'Reload app';}reconcile();}
  }
  const reload=async()=>{const started=generation,blocked=atTable();await check(false,true);if(blocked||atTable()||started!==generation)return paused;if(!verified){render(offline);return offline;}return apply(true);};
  root.PokerAppUpdate={version:current,check,reload,setView(next){view=next;reconcile();}};
  function start(){
    // A stuck registration must never prevent the version check from starting.
    if('serviceWorker' in navigator){
      navigator.serviceWorker.register('./sw.js?v='+String(current),{updateViaCache:'none'}).then(r=>{registration=r;}).catch(()=>{});
      navigator.serviceWorker.addEventListener?.('controllerchange',()=>check());
      navigator.serviceWorker.addEventListener?.('message',event=>{if(event.data?.type==='POKERTEN_RELEASE')check();});
    }
    document.getElementById('repair-update')?.addEventListener('click',reload);
    check();
  }
  if(document.readyState==='complete')start();else root.addEventListener('load',start,{once:true});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)check();});
  for(const event of ['pageshow','focus','online'])root.addEventListener(event,()=>check());
  setInterval(()=>check(),60000);
})(window);
