// Private club character catalogue. Only support acknowledgements are cached.
const characterGames522=['NLH','PLO4','PLO5','PLO6','PLO7','NLO4','NLO5','NLO6','Pineapple','DC'];
const characterProbes522=new Map();
function characterScope522(user,clubId){
  if(!clubId || clubId!==CLUB_ID || !isGodUser(user) || !canManageGame(user,'poker'))return '';
  const grant=window.fb.viewerGrant;
  return JSON.stringify([user.uid,clubId,grant.generation,grant.email]);
}
async function probeCharacters522(user,clubId,game){
  const scope=characterScope522(user,clubId);
  if(!scope || !characterGames522.includes(game))return false;
  const cached=characterProbes522.get(scope);
  if(cached>Date.now())return true;
  try {
    const v=await pokerCommand('pkTableManage',{op:'club-characters',clubId,game,action:'probe'});
    if(scope!==characterScope522(user,clubId)||v?.ok!==true||v.version!==1)return false;
    if(characterProbes522.size>16)characterProbes522.clear();
    characterProbes522.set(scope,Math.min(Date.now()+180000,window.fb.viewerGrant.expiresAt));
    return true;
  } catch {return false}
}
function CharacterPicker522({user,clubId,game,count,selected=[],onSelect,disabled,manageOnly=false,occupied=[]}){
  const h=React.createElement,lang=ptL518.useLanguage();
  const [,refresh]=React.useReducer(n=>n+1,0);
  const scope=characterScope522(user,clubId);
  const variant=manageOnly&&!game?'NLH':game;
  const key=scope && characterGames522.includes(variant) ? JSON.stringify([scope,variant,manageOnly]):'';
  const [supported,allow]=React.useState(''),[opened,show]=React.useState('');
  React.useEffect(()=>{
    let live=true,timer;
    const invalidate=()=>{if(!live)return;clearTimeout(timer);if(characterScope522(user,clubId)!==scope){show('');allow('')}
      refresh();
      if(scope && scope===characterScope522(user,clubId))timer=setTimeout(invalidate,Math.max(1,window.fb.viewerGrant.expiresAt-Date.now()+1));
    };
    if(key){
      timer=setTimeout(invalidate,Math.max(1,window.fb.viewerGrant.expiresAt-Date.now()+1));
      probeCharacters522(user,clubId,variant).then(ok=>{if(live)allow(ok?key:'')});
    }
    window.addEventListener('pokerten-access-changed',invalidate);
    return ()=>{live=false;clearTimeout(timer);window.removeEventListener('pokerten-access-changed',invalidate)};
  },[key]);
  React.useEffect(()=>{show('')},[key]);
  if(!key||supported!==key)return null;
  const he=lang==='he',tr=(en,iw)=>he?iw:en;
  const title=manageOnly?tr('Character favorites','דמויות מועדפות'):tr('Choose characters','בחירת דמויות');
  const canOpen=!disabled&&(manageOnly||count>0);
  const current=()=>scope===characterScope522(user,clubId);
  return h('div',{dir:he?'rtl':'ltr',style:{minWidth:0,gridColumn:'1 / -1',margin:'8px 0'},onClick:e=>e.stopPropagation()},
    h('button',{type:'button','aria-haspopup':'dialog','aria-label':title,disabled:!canOpen,
      onClick:()=>{if(canOpen&&current())show(key)},
      style:{display:'flex',width:'100%',minHeight:44,alignItems:'center',gap:8,padding:'9px 12px',border:'1px solid #c29d564f',
        borderRadius:13,background:'#0c2037',color:'#ffdfa3',textAlign:'start',opacity:canOpen?1:0.5}},
      h('i',{className:'fa-solid '+(manageOnly?'fa-star':'fa-user-group'),'aria-hidden':true}),
      h('span',{style:{flex:1,minWidth:0,fontSize:13,fontWeight:750}},title,
        !manageOnly&&selected.length>0&&h('bdi',{dir:'ltr',style:{display:'block',whiteSpace:'normal',overflowWrap:'anywhere',fontWeight:500,fontSize:12,color:'#d6e7fa'}},selected.join(' · '))),
      h('i',{className:'fa-solid fa-chevron-'+(he?'left':'right'),'aria-hidden':true,style:{fontSize:11}})),
    opened===key&&h(CharacterChooser522,{key,title,initial:variant,he,tr,clubId,count,selected,onSelect,occupied,manageOnly,disabled,current,close:()=>show('')}));
}
function CharacterChooser522({title,initial,he,tr,clubId,count,selected,onSelect,disabled,manageOnly,occupied,current,close}){
  const h=React.createElement;
  const [game,changeGame]=React.useState(initial),[reload,retry]=React.useReducer(n=>n+1,0);
  const [data,setData]=React.useState(null),[stars,setStars]=React.useState([]),[picks,setPicks]=React.useState([...selected]);
  const [query,search]=React.useState(''),[mode,filter]=React.useState('all'),[limit,more]=React.useState(36);
  const [saving,setSaving]=React.useState(false),[issue,error]=React.useState(''),[confirm,promptClose]=React.useState(false);
  const list=React.useRef(null),saveLock=React.useRef(false),ticket=React.useRef(null),latest=React.useRef();
  const clean=name=>String(name||'').normalize('NFKC').toLowerCase().trim().replace(/[־–—-]/g,' ').replace(/\s+/g,' ');
  const validNames=a=>Array.isArray(a)&&a.every(n=>typeof n==='string'&&n.length>0&&n.length<=80);
  const valid=v=>v?.ok===true&&v.version===1&&v.game===game&&Number.isSafeInteger(v.revision)&&v.revision>=0&&
    validNames(v.firstNames)&&validNames(v.lastNames)&&validNames(v.nicknames)&&v.firstNames.length*v.lastNames.length+v.nicknames.length<=10000&&
    Array.isArray(v.favorites)&&v.favorites.every(x=>typeof x?.name==='string'&&typeof x.avatarSeed==='string')&&
    Number.isInteger(v.maxFavorites)&&v.maxFavorites>0&&v.maxFavorites<=100&&v.favorites.length<=v.maxFavorites;
  const command=extra=>pokerCommand('pkTableManage',{op:'club-characters',clubId,game,...extra});
  React.useEffect(()=>{
    const stamp={};ticket.current=stamp;
    setData(null);search('');filter('all');error('');promptClose(false);
    if(!current()){close();return}
    command({action:'read'}).then(v=>{
      if(ticket.current!==stamp||!current())return;
      if(!valid(v))throw Error();
      setStars(v.favorites.map(x=>x.name));setData(v);
    }).catch(()=>{if(ticket.current===stamp&&current())error('read')});
    return ()=>{ticket.current=null};
  },[game,reload]);
  const roster=React.useMemo(()=>{
    if(!data)return [];
    const names=data.firstNames.flatMap(first=>data.lastNames.map(last=>first+' '+last));
    return Array.from(new Set([...data.favorites.map(x=>x.name),...data.nicknames,...names]));
  },[data]);
  const preferred=(data?.favorites||[]).map(x=>x.name);
  const namesChanged=!!data&&JSON.stringify(preferred)!==JSON.stringify(stars);
  const changed=namesChanged||JSON.stringify(selected)!==JSON.stringify(picks);
  const searchTerm=clean(query);
  const rows=(mode==='stars'?stars:mode==='picks'?picks:roster).filter(n=>clean(n).includes(searchTerm));
  const surnames=React.useMemo(()=>(data?.lastNames||[]).map(clean).sort((a,b)=>b.length-a.length),[data]);
  const family=name=>{
    if(!data||data.nicknames.includes(name))return null;
    const n=clean(name);
    return surnames.find(last=>n.endsWith(' '+last));
  };
  const unavailable=name=>{
    const other=count===1?occupied:[...occupied,...picks.filter(p=>p!==name)];
    const surname=family(name),canonical=clean(name);
    return other.some(n=>clean(n)===canonical||!!surname&&surname===family(n));
  };
  const validPicks=manageOnly||picks.length<=count&&picks.every(n=>roster.includes(n)&&!unavailable(n));
  latest.current={ok:current()&&!disabled&&validPicks,onSelect};
  React.useEffect(()=>{more(36);if(list.current)list.current.scrollTop=0},[query,game,mode]);
  const leave=()=>{if(saveLock.current)return;if(changed&&!confirm)promptClose(true);else close()};
  const toggle=(name,favorite)=>{
    if(!current()||saveLock.current||disabled||!data)return;
    const a=favorite?stars:picks,has=a.includes(name),cap=favorite?data.maxFavorites:count;
    if(!has&&(a.length>=cap&&(favorite||cap!==1)||!favorite&&unavailable(name)))return;
    (favorite?setStars:setPicks)(has?a.filter(x=>x!==name):!favorite&&cap===1?[name]:a.concat(name));
    promptClose(false);
  };
  async function apply(){
    if(!data||!current()||!validPicks||disabled||saveLock.current||issue)return;
    const stamp=ticket.current;
    if(namesChanged){
      saveLock.current=true;setSaving(true);
      try{
        const v=await command({action:'save',revision:data.revision,favorites:stars});
        if(!valid(v)||JSON.stringify(v.favorites.map(x=>x.name))!==JSON.stringify(stars))throw Error();
        if(stamp!==ticket.current||!current())return;
        setData(v);
      }catch{if(stamp===ticket.current&&current())error('save');return}
      finally{saveLock.current=false;if(stamp===ticket.current)setSaving(false)}
    }
    if(!current()||!stamp||stamp!==ticket.current||!latest.current.ok)return;
    if(!manageOnly)latest.current.onSelect([...picks]);
    close();
  }
  const btn=(text,fn,opt={})=>h('button',{type:'button',onClick:fn,...opt},text);
  const label=v=>gameName519(v==='DC'?'DC · Dealer’s Choice':v);
  const starText=tr('Favorites','מועדפים'),choiceText=tr('Selected','נבחרו');
  const accept=manageOnly?tr('Save favorites','שמירת מועדפים'):tr('Use selection','אישור בחירה');
  const tabs=[['all',tr('All','הכול')],['stars',starText+' '+stars.length+'/'+(data?.maxFavorites||12)]];
  if(!manageOnly)tabs.push(['picks',choiceText+' '+picks.length+'/'+count]);
  const blocked=saving||!!disabled;
  const listRow=name=>{
    const picked=picks.includes(name),favorite=stars.includes(name),taken=!manageOnly&&unavailable(name);
    const seed=data.favorites.find(x=>x.name===name)?.avatarSeed||'pt522:'+name;
    const main=h(React.Fragment,null,h('img',{src:avatarUrl({avatarSeed:seed}),width:36,height:36,loading:'lazy',alt:''}),
      h('bdi',{dir:'ltr'},name,taken&&h('small',null,tr('Unavailable','לא זמין'))),
      !manageOnly&&h('span',{'aria-hidden':true,className:'ch522-tick'},picked?'✓':''));
    const starLabel=tr('Favorite ','מועדף ')+name;
    return h('div',{key:name,className:'ch522-row','data-chosen':picked},
      manageOnly?h('div',{className:'ch522-name'},main):btn(main,()=>toggle(name,false),{
        className:'ch522-name','aria-pressed':picked,'aria-label':tr('Select ','בחירת ')+name,
        disabled:blocked||!picked&&(taken||picks.length>=count&&count!==1)}),
      btn(h('span',{'aria-hidden':true},favorite?'★':'☆'),()=>toggle(name,true),{className:'ch522-star',
        'aria-label':starLabel,'aria-pressed':favorite,disabled:blocked||!favorite&&stars.length>=data.maxFavorites}));
  };
  return h(TournamentDialog,{title,onClose:leave,closeLabel:tr('Close','סגירה'),className:'ch522',layer:650},
    h('style',null,characterStyle522),
    h('div',{className:'ch522-body',dir:he?'rtl':'ltr',onKeyDown:e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT')e.preventDefault()}},
      h('header',null,h('h2',null,title),manageOnly?
        h('select',{value:game,'aria-label':tr('Game','משחק'),disabled:blocked||namesChanged,
          onChange:e=>{if(current()&&!namesChanged&&!saveLock.current){setData(null);changeGame(e.target.value)}}},
          characterGames522.map(k=>h('option',{key:k,value:k},label(k)))):h('b',null,label(game))),
      issue?h('div',{className:'ch522-notice',role:'alert'},
        issue==='save'?tr('Save not confirmed. Reload before editing again.','השמירה לא אושרה. יש לטעון מחדש לפני עריכה נוספת.'):tr('Could not load characters.','טעינת הדמויות נכשלה.'),
        btn(tr('Reload','טעינה מחדש'),retry,{className:'ch522-go'})):
      !data?h('p',{role:'status'},ptL518.t('Loading…')):h(React.Fragment,null,
        h('input',{type:'search','aria-label':tr('Search characters','חיפוש דמויות'),placeholder:tr('Search by name','חיפוש לפי שם'),
          dir:'auto',value:query,disabled:blocked,onChange:e=>search(e.target.value)}),
        h('div',{className:'ch522-tabs'},tabs.map(([key,text])=>btn(text,()=>{filter(key);search('')},{key,'aria-pressed':mode===key}))),
        h('div',{ref:list,className:'ch522-list'},rows.slice(0,limit).map(listRow),
          !rows.length&&h('p',null,searchTerm?tr('No matching names','לא נמצאו שמות מתאימים'):
            mode==='stars'?tr('Star a character to add it here.','סמנו כוכב ליד דמות כדי להוסיף אותה לכאן.'):tr('No manual selection','אין בחירה ידנית')),
          rows.length>limit&&btn(tr('Show more','הצגת שמות נוספים'),()=>more(n=>n+36),{className:'ch522-more'})),
        confirm?h('div',{className:'ch522-notice',role:'alert'},
          h('span',null,tr('Discard changes?','לוותר על השינויים?')),
          btn(tr('Keep editing','המשך עריכה'),()=>promptClose(false)),btn(tr('Discard','ויתור'),close)):
        h('footer',null,
          h('p',{role:'status'},!validPicks?tr('Seats changed. Review your selection.','המושבים השתנו. בדקו את הבחירה.'):
            manageOnly?tr('Starred characters get priority when seats open.','דמויות שסומנו בכוכב יקבלו עדיפות בהושבה.'):
            tr('Manual picks first, then favorites, then random.','קודם הבחירה הידנית, אחריה מועדפים ולבסוף בחירה אקראית.')),
          btn(saving?ptL518.t('Saving…'):namesChanged&&!manageOnly?tr('Save favorites & apply','שמירת מועדפים ואישור בחירה'):accept,apply,{
            'aria-label':accept,className:'ch522-go',disabled:blocked||!validPicks||manageOnly&&!namesChanged})))));
}
const characterStyle522=`
.pt-tour-dialog.ch522{width:min(100%,430px);padding:14px;overflow:hidden;background:linear-gradient(147deg,#102a45,#071729 70%);border:1px solid #466076;border-radius:21px;color:#edf6fd;line-height:1.24}
.ch522 .ch522-body{display:flex;flex-direction:column;gap:9px;height:min(690px,calc(100dvh - 66px - env(safe-area-inset-top) - env(safe-area-inset-bottom)));overflow:auto;overscroll-behavior:contain;text-align:start}
.ch522 .ch522-body>*{flex-shrink:0}
.ch522 header{min-height:46px;margin-right:48px;display:flex;align-items:start;justify-content:center;flex-direction:column;gap:3px}
.ch522 h2{font-weight:800;line-height:1.16;font-size:19px;overflow-wrap:anywhere;margin:0}
.ch522 header b,.ch522 header select{font-size:13px;font-weight:750;color:#ffda8d;max-width:100%}
.ch522 header select{appearance:auto;border-radius:9px;background-color:#132f49;padding:4px 6px;border:1px solid #cdaa5c60;min-height:35px}
.ch522 .ch522-body input[type=search]{width:100%;font-size:16px;line-height:1.25;min-height:42px;color:#f6fbff;border:1px solid #34516e;border-radius:11px;background:#050f20a1;padding:9px 12px;touch-action:manipulation}
.ch522 input::placeholder{color:#95adc4}
.ch522 .ch522-body :focus-visible{outline:2px solid #7cddff;outline-offset:-2px}
.ch522 .ch522-tabs{display:flex;align-items:stretch;gap:3px;background:#060f1e8c;border-radius:11px;padding:3px}
.ch522 .ch522-tabs button{flex:1 1 auto;min-height:38px;font-size:12px;font-weight:700;color:#b6cede;padding:2px 5px;line-height:1.15;border:0;border-radius:8px;background:transparent}
.ch522 .ch522-tabs button[aria-pressed=true]{color:#ffdfa0;background:#24394c;box-shadow:0 1px 3px #0208167a}
.ch522 .ch522-list{min-height:100px;flex:1 1 auto;overflow-y:auto;overscroll-behavior:contain;scrollbar-color:#34516e transparent;scrollbar-width:thin;display:block;touch-action:pan-y}
.ch522 .ch522-row{display:flex;align-items:center;border-radius:11px;border:1px solid transparent;background:#18324a88;margin:0 0 4px}
.ch522 .ch522-row[data-chosen=true]{background:#164554;border-color:#49b4b994}
.ch522 .ch522-row button{border:0;background:transparent}
.ch522 .ch522-name{border-radius:10px;display:flex;align-items:center;text-align:start;flex:1;gap:10px;padding:5px 7px;min-width:0;color:#f1f7fd}
.ch522 .ch522-name img{display:block;width:36px;height:36px;object-fit:cover;background:#061224;border-radius:50%;flex:none;border:1px solid #75879b55}
.ch522 .ch522-name bdi{font-size:14px;font-weight:700;overflow-wrap:anywhere;line-height:1.12}
.ch522 small{display:block;margin-top:3px;font-size:11px}
.ch522 .ch522-tick{margin-inline-start:auto;width:19px;height:19px;flex:none;border-radius:50%;border:1px solid #7894aa;display:grid;place-items:center;font-size:14px;font-weight:900}
.ch522 [aria-pressed=true] .ch522-tick{background:#79e7d4;border-color:#79e7d4;color:#002325}
.ch522 .ch522-star{font-family:Arial,sans-serif;font-size:25px;width:45px;flex:none;line-height:1;color:#9bb6cf;border-radius:9px}
.ch522 .ch522-star[aria-pressed=true]{color:#ffd176}
.ch522 p{font-size:12px;line-height:1.3;text-align:center;color:#b5cce2;margin:0}
.ch522 .ch522-list p{padding:15px 5px}
.ch522 .ch522-go,.ch522 .ch522-more,.ch522 .ch522-notice button{width:100%;border:0;border-radius:12px;background:#193850;color:#bfe2fa;font-size:14px;font-weight:800;margin-top:7px}
.ch522 button.ch522-go{background:linear-gradient(180deg,#ffdf97,#e7ac50);color:#1d1b18}
.ch522 .ch522-notice{display:flex;align-items:center;flex-wrap:wrap;gap:6px;font-size:14px;color:#f5d6a8;justify-content:center}
.ch522 .ch522-notice span{width:100%;text-align:center}
.ch522 .ch522-notice button{flex:1 0 43%;margin:0;padding:4px}
@media(max-height:560px),(max-width:350px){.pt-tour-dialog.ch522{padding:10px}
.ch522 .ch522-body{gap:6px}.ch522 .ch522-name{gap:6px}.ch522 .ch522-tabs button{font-size:11px;padding:2px 3px}
.ch522 h2{font-size:17px}.ch522 .ch522-tick{width:16px;height:16px;font-size:12px}.ch522 .ch522-name bdi{font-size:13px}}
`;
