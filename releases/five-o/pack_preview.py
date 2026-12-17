"""Pack the local synthetic FIVE-O browser fixture into a network-free review file."""
from pathlib import Path
from base64 import b64encode
import subprocess, json, re, mimetypes, os
ROOT = Path(__file__).resolve().parent
site = ROOT / 'site'
source = (site/'review.html').read_text()
destination = ROOT/'preview'/'POKERTEN-FIVE-O.html'
destination.parent.mkdir(exist_ok=True)
b64 = lambda data:b64encode(data).decode('ascii')
def asset(name):
    file = (site/name).resolve()
    assert file.is_relative_to(site)
    return file
def dataurl(name):
    file=asset(name)
    return 'data:'+ (mimetypes.guess_type(name)[0] or 'application/octet-stream')+';base64,'+b64(file.read_bytes())
def mini(obj):
    return json.dumps(obj,separators=(',',':'),ensure_ascii=False)
# Preserve the event-to-clip mapping and audio playback interface while embedding
# only the samples the demo can play. No server endpoints are used.
def local_sounds():
    base='assets/sounds/'
    folder=base+json.loads(asset(base+'theme.json').read_text())['active']+'/'
    events=json.loads(asset(folder+'events.json').read_text())
    catalog=json.loads(asset(folder+'catalog.json').read_text())
    types={'deal','chip','chip1','flip','turn','win','bigwin','tick','join','shuffle','click','collect','menuOpen','menuClose','slider','timeout','switchTable'}
    names={k:group for k,group in events['events'].items() if k in types}
    aliases={k:v for k,v in events.get('aliases',{}).items() if k in ['chip_single_1','shuffle']}
    used={s for group in names.values() for s in group}.union(aliases.values())
    clips=[]; blob=bytearray()
    for c in catalog['clips']:
        if c['name'] not in used:continue
        bank=asset(folder+catalog['banks'][c['bank']]['file']).read_bytes()
        clips.append({'name':c['name'],'bank':0,'offset':len(blob),'bytes':c['bytes']})
        blob.extend(bank[c['offset']:c['offset']+c['bytes']])
    assert len(used)==len(clips)
    bankname='five-table.bin'
    clipdata={'count':len(clips),'banks':[{'file':bankname,'bytes':len(blob)}],'clips':clips}
    files={folder+'catalog.json':b64(mini(clipdata).encode()),folder+'events.json':b64(mini({'events':names,'aliases':aliases}).encode()),
        folder+bankname:b64(blob),base+'theme.json':b64(asset(base+'theme.json').read_bytes())}
    return '''
    (()=>{
      const buffers=%s;
      window.fetch=async function localFetch(path){
        const name=String(path).split('?')[0];
        if(!Object.hasOwn(buffers,name))throw new Error('No offline resource: '+name);
        return new Response(Uint8Array.from(atob(buffers[name]),c=>c.charCodeAt(0)));
      };
    })();
    '''%mini(files)
# Parse and retain the client declaration graph for the offline game only.
tree_shaker=r"""
const acorn=require('internal/deps/acorn/acorn/dist/acorn'), walk=require('internal/deps/acorn/acorn-walk/dist/walk');
const source=require('node:fs').readFileSync(0,'utf8');
const ast = acorn.parse(source, {ecmaVersion:'latest'});
const declarations = new Map(), keep=new Set();
function lookup(p,n){
 if(!p)return;
 if(p.type==='Identifier') declarations.set(p.name,n);
 if(p.type==='ObjectPattern')p.properties.forEach(c=>lookup(c.value,n));
 if(p.type==='ArrayPattern')p.elements.forEach(c=>lookup(c,n));
}
for(const n of ast.body) {
 if(n.type==='FunctionDeclaration'||n.type==='ClassDeclaration')lookup(n.id,n);
 if(n.type==='VariableDeclaration')n.declarations.forEach(d=>lookup(d.id,n));
}
const omit=new Set(['WorldClubFelt','WorldCardRoom491','WorldPractice','WorldDailyWheel','WorldBoxBonus','WBonus','WorldGiftBox','WorldGiftBurst','WArt','WFoil','euroWheel','AuthView','ProfileView','PlayerWallet','BackofficeView','PokerCreateView','LeadersView','PendingView','ClubsView','PokerLaunch','App','PokerTable','OfcTable','DurakTable','WorldGamePane']);
const inline={'euroWheel':'[]'};
const actual=new Set();
function requireNode(n){
 if(!n||keep.has(n))return;
 keep.add(n);
 walk.simple(n,{Identifier(id){const k=id.name;if(declarations.has(k)){if(!omit.has(k))requireNode(declarations.get(k));else actual.add(k)}}});
}
for (const [k,n] of declarations) {
 if(/^([pP][tT])?[fF]ive/.test(k)||['WorldRewards477','WorldPlay','WBrand','WCoin','PCard','SuitGlyph','FlagIcon','avatarUrl','playSnd','sfxLoad','setSfxLevel','SFX','formatMoney','CLUB_ID','parseStake'].includes(k))requireNode(n);
}
const startAudio=source.indexOf('window.__pkVolume = .55;'),endAudio=source.indexOf('const creditRakeToClub =');
if (startAudio<0 || endAudio<startAudio)throw Error('Main audio source not found');
for (const n of ast.body) {
 if (n.start>=startAudio && n.start<endAudio)requireNode(n)
}
const list=[...declarations].filter(([,n])=>keep.has(n)).map(([k])=>k);
console.error('Client declarations:',list.join(','));
for (const k of actual)process.stdout.write('const '+k+'='+(inline[k]||'()=>null')+';\n');
for(const n of ast.body) if(keep.has(n))process.stdout.write(source.slice(n.start,n.end)+'\n');
"""
def local_code(js):
    js=subprocess.run(['node','--expose-internals','-e',tree_shaker],input=js,encoding='utf8',stdout=subprocess.PIPE,check=True).stdout
    js=re.sub(r'const publicFlags=(\{[^\n]*?\}),displayCountry=',lambda m:'const publicFlags='+mini({k:v for k,v in json.loads(m[1]).items() if k in ['IL','US','GB','CA','PT','AR','IT','BR','JP','FR','ES','DE','IN','ZA','AU']})+',displayCountry=',js)
    js=js.replace('if (!ctx || SFX.loading) return;','if (!ctx || SFX.loading || window.PokerSoundPack?.active) return;')
    js=js.replace("'assets/world490-'+kind+'.png'","window.PTReviewImages['assets/world490-'+kind+'.png']")
    js=js.replace("AV3D_BASE + String(key).split('::')[1] + '.webp'", "window.PTReviewImages[AV3D_BASE + String(key).split('::')[1] + '.webp']||'assets/avatars/av-designer.webp'")
    js=re.sub(r'  return `https://api.dicebear.com/[^\n]+','  return av3dUrl(av3dPick(sd));',js)
    return js
# Inline CSS image dependencies via variables so shared table and card skins are present once.
varmap={}
def css(text,base='.'):
    def resource(m):
        url=m[1].strip(' \'"').split('?')[0]
        if url.startswith('data:'):
            return m[0] if len(url)<280000 else 'none'
        if url.startswith('#'):return m[0]
        if url.startswith('https://pokerten.com/'):url=url[21:];root='.'
        else:root=base
        if '://' in url:return 'none'
        url=os.path.normpath(os.path.join(root,url))
        if url.endswith('.woff2') and 'fa-solid' in url:return 'url("'+dataurl(url)+'")'
        if url.endswith(('.ttf','.woff2')):return 'url("data:font/woff2;base64,")'
        if not (url in ['genre.webp','casino/art/blackjack.webp','assets/world13-cup.png','assets/world13-hall.png','assets/brand/club-glass-v333.webp'] or url.startswith('assets/design/')):
            return 'url("data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=")'
        if not asset(url).is_file():print('Missing CSS resource',url);return 'none'
        if url not in varmap:varmap[url]='--fo-preview-img-'+str(len(varmap))
        return 'var('+varmap[url]+')'
    return re.sub(r'url\((.*?)\)',resource,text,flags=re.S)
def inline_script(js):
    return '<script>'+js.replace('</script','<\\/script')+'</script>'
def patch_head(m):
    if m[1] is not None:return '<style'+m[1]+'>'+css(m[2])+'</style>'
    link=m[0]
    if 'stylesheet' not in link:return ''
    path=re.search(r'href="([^?"]+)',link)[1]
    if re.search(r'(god|settlement|clubculation|durak-table|ofc-table|tournament-prizes|tournament-blue|club-cashier|poker-unions|login-reference|bot-chat|club-carousel-orbs)',path):return ''
    return '<style>'+css(asset(path).read_text(),os.path.dirname(path))+'</style>'
head, body=source.split('</head>',1)
head=re.sub('<style([^>]*)>(.*?)</style>|<link\\b[^>]*>',patch_head,head,flags=re.S)
head=head.replace('<meta charset="UTF-8">','').replace('<head>',"""<head><meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; media-src data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'">
""",1).replace('<title>POKERTEN</title>','<title>POKERTEN · FIVE-O</title>')
head+='<style>:root{'+''.join(v+':url("'+dataurl(k)+'");' for k,v in varmap.items())+'}</style></head>'
images=set(['assets/world490-'+k+'.png' for k in ['daily','scratch','spin']]+['assets/avatars/av-designer.webp','assets/tournaments/gold-cup.webp','assets/world13-cup.png'])
# Keep the production game selector and POKERTEN wordmark, omitting the unrelated
# account, club administration and cashier code from the standalone practice file.
def review_bootstrap():
    raw=source[source.index('function ReferenceLobbyHeader('):]
    mark=re.search(r"className:'pt-club-wordmark',style:\{backgroundImage:'url\((data:image/webp;base64,[-+/A-Za-z0-9=]+)\)'",raw)[1]
    start=raw.index("className: 'pt-genres pt-club-genres'")
    start=raw.rindex('React.createElement("div", {',0,start)
    end=raw.index('className:"pt-slot"}))',start)+len('className:"pt-slot"}))')
    rail=raw[start:end]
    return r"""
(()=>{
 const h=React.createElement, user=demoUser;
 const clubs=[demoClub,{...demoClub,id:'2',name:'Royal Nights',code:'234567',clubNumber:'234567'}];
 const noop=()=>{}, icon=name=>h('i',{className:'fa-solid fa-'+name,'aria-hidden':true});
 function ClubRoom({club,onBack,balance,onWallet}){
   const [genreSlot,setGenreSlot]=React.useState(null);
   const pokerTables=[],ofcTables=[],durakTables=[],tournaments=[],tab='fiveo',setTab=noop;
   const rail=__GENRE_RAIL__;
   const header=h('header',{className:'reference-lobby-header',dir:'ltr'},
     h('div',{className:'reference-lobby-masthead'},
       h('button',{type:'button','data-practice-nav':true,'aria-label':'Back to WORLD',onClick:onBack},
         icon('chevron-left'),h('strong',{style:{fontSize:11,marginLeft:5}},'WORLD')),
       h('span',{role:'img','aria-label':'POKERTEN',className:'pt-club-wordmark',style:{backgroundImage:'url(__WORDMARK__)'}})),
     h('button',{type:'button',className:'pt-lobby-player',disabled:true},
       h('img',{src:avatarUrl(user),alt:'',width:32,height:32}),h('strong',{dir:'auto'},user.username)),
     h('section',{className:'reference-club-card','aria-label':'Club overview'},
       h('div',{className:'reference-club-identity'},
         h('div',{className:'reference-club-logo'},club.name[0]),
         h('div',{className:'reference-club-name'},h('h1',null,club.name),h('span',null,'ID: '+club.code))),
       h('div',{className:'reference-club-balance','aria-label':'Club chips'},h('span',{className:'reference-blue-chip','aria-hidden':true},'C'),h('strong',{className:'club-member-balance'},formatMoney(balance))),
       genreSlot&&ReactDOM.createPortal(h('button',{type:'button','data-category':'casino',disabled:true},h('span',null,'Casino')),genreSlot)));
   return h('div',{className:'club-lobby scrollable-content aurora-bg p-4 sm:p-6',style:{overflowX:'hidden'}},
    h('div',{className:'max-w-6xl mx-auto animate-fade-in relative z-10'},header,rail,
      h(FiveLobby,{key:'fiveo-'+club.id+'-'+user.uid,scope:club.id,uid:user.uid,onWallet})));
 }
 function Preview(){
   const [active,select]=React.useState(null);
   const [balances,update]=React.useState(()=>Object.fromEntries(clubs.map(c=>[c.id,user.balance])));
   const chooser=React.useRef(null);
   React.useEffect(()=>{
     function historyChanged(e){
       if(window.ptFiveBack)return;
       select(clubs.find(c=>c.id===e.state?.ptPreviewClub)||null);
     }
     window.addEventListener('popstate',historyChanged);
     return ()=>window.removeEventListener('popstate',historyChanged);
   },[]);
   function enter(c){
     chooser.current?.close();
     try{history.pushState({ptPreviewClub:c.id},'')}catch{}
     select(c);
   }
   function back(){
     if(history.state?.ptPreviewClub)history.back();else select(null);
   }
   const members=clubs.map(c=>({...user,clubId:c.id,balance:balances[c.id],status:'approved'}));
   if(active)return h(ClubRoom,{club:active,onBack:back,balance:balances[active.id],
     onWallet:value=>update(old=>old[active.id]===value?old:{...old,[active.id]:value})});
   return h(React.Fragment,null,
     h(WorldRewards477,{uid:user.uid,username:user.name,profile:user,clubs,members,ready:true,
       onClubs:()=>chooser.current?.showModal(),onEnter:enter}),
     h('dialog',{ref:chooser,className:'fo-preview-clubs','aria-label':'My clubs',onClick:e=>{if(e.target===chooser.current)chooser.current.close()}},
       h('div',null,
         h('header',null,h('strong',null,'MY CLUBS'),h('button',{type:'button','aria-label':'Close clubs',onClick:()=>chooser.current.close()},icon('xmark'))),
         ...clubs.map(c=>h('button',{key:c.id,type:'button','aria-label':c.name,onClick:()=>enter(c)},
           h('span',{className:'reference-blue-chip','aria-hidden':true},'C'),h('strong',null,c.name),h('b',null,formatMoney(balances[c.id])),icon('chevron-right'))))));
 }
 ReactDOM.createRoot(document.getElementById('root')).render(h('div',{className:'h-full w-full flex flex-col relative overflow-hidden pt-theme'},h(Preview)));
})();
""".replace('__WORDMARK__',mark).replace('__GENRE_RAIL__',rail)
head=head.replace('</head>',"""
<style>
#root .fo-preview-clubs{margin:auto;width:min(370px,93vw);color:#f6fbff;background:var(--pt-panel,#09141c);border:1px solid #63ceffac;border-radius:19px;box-shadow:0 0 33px #1287d262,0 8px 60px #0009;padding:0;max-height:85dvh}
#root .fo-preview-clubs::backdrop{background:#02070ecb;backdrop-filter:blur(6px)}
#root .fo-preview-clubs>div{display:grid;gap:11px;padding:12px 15px 19px}
#root .fo-preview-clubs header{display:flex;align-items:center;justify-content:space-between;letter-spacing:.05em;font-weight:800}
#root .fo-preview-clubs header button{width:40px;height:40px;font-size:20px;color:#c5edff}
#root .fo-preview-clubs>div>button{color:#f5fbff;background:var(--pt-glass,#112336);border:1px solid #59b5ee86;border-radius:12px;display:grid;grid-template-columns:28px 1fr auto 13px;align-items:center;gap:10px;padding:14px 12px;text-align:left;box-shadow:inset 0 1px #ffffff26,0 3px 8px #0006;font-size:clamp(14px,3.9vw,16px)}
#root .fo-preview-clubs>div>button b{color:#7ad9ff;font-variant-numeric:tabular-nums}
#root .fo-preview-clubs button:focus-visible{outline:2px solid #50c6ff}
#root .fo-preview-clubs button:hover{filter:brightness(1.25)}
</style></head>""")
def script(m):
    attrs,js=m[1],m[2]
    if 'src=' in attrs:
        path=re.search('src="([^"?]+)',attrs)[1]
        if path.startswith('assets/js/') and not path.endswith('poker-sound-pack.js'):return ''
        js=asset(path).read_text()
        if path=='review.js':
            js=review_bootstrap()
        if path=='mock.js':
            js=js.replace('event=>window.ptWorldCasinoHistory?.(event)','event=>{if(!window.ptFiveBack)window.ptWorldCasinoHistory?.(event)}')
    if 'const pokerCommand=' in js:js=local_code(js)
    for avatar in re.findall(r'av3d::([a-zA-Z0-9_-]+)',js):
        if asset('assets/avatars/av-'+avatar+'.webp').is_file():images.add('assets/avatars/av-'+avatar+'.webp')
    for path in re.findall(r"""['"](assets/(?:avatars|design|brand)/[-.\w]+\.(?:webp|png|svg))['"]""",js):images.add(path)
    return inline_script(js)
body=re.sub(r'<script\b([^>]*)>(.*?)</script>',script,body,flags=re.S)
for name in list(images):
    if asset(name).is_file():
        body=body.replace("'"+name+"'",'window.PTReviewImages['+mini(name)+']')
    else:
        print('Image not yet in local assets:',name)
        images.remove(name)
for name in ['av-artist','av-asian-man','av-engineer','av-asia-woman','av-astronaut','av-hacker','av-businessman','av-singer','av-chef','av-doctor','av-pilot','av-black-man','av-brunette','av-judge']:
    full='assets/avatars/'+name+'.webp'
    if asset(full).is_file():images.add(full)
images_js='window.PTFivePreview=true;window.PTReviewImages='+mini({x:dataurl(x) for x in sorted(images)})+';'
body=body.replace('<script>',inline_script(images_js+local_sounds())+'<script>',1)
doc=head+body
guard="""
(()=>{
  const app=document.getElementById('root');
  function disableUnrelated(){
    for(const item of app.querySelectorAll('button,a,input,select')) {
      if(item.closest('.fo-lobby,.ft-overlay,.fo-admin,.fo-admin-toggle,.fo-observe,[data-category=FIVEO],.ww-my-clubs,.ww-money.ww-blue,.fo-preview-clubs,[data-practice-nav]'))continue;
      if(!item.disabled){
        item.disabled=true;
        item.setAttribute('aria-disabled','true');
        item.style.setProperty('opacity','1','important');
        item.style.setProperty('cursor','default','important');
      }
    }
  }
  disableUnrelated();
  new MutationObserver(disableUnrelated).observe(app,{childList:true,subtree:true});
})();
"""
doc=doc.replace('</body>',inline_script(guard)+'</body>')
assert not re.search(r'(AIza[\w-]{20,}|cloudfunctions\.net|firebaseapp\.com|firebaseio\.com|<script\s+src=|@[a-zA-Z][\w-]+\.[a-z]{2,}(?!\w))',doc)
destination.write_text(doc)
print('Created',destination,destination.stat().st_size,'bytes','CSS art:',list(varmap))
