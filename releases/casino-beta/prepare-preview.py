"""Rehearse a v463 web overlay on the verified v462 Pages artifact only."""
import argparse,hashlib,json,re,shutil,tarfile,subprocess
from pathlib import Path

def once(s,x,y):
    if s.count(x)!=1: raise ValueError("Expected one occurrence: "+x)
    return s.replace(x,y)
def bump(s):
    s=once(s,'app-version" content="462"', 'app-version" content="463"')
    return once(s,'assets/js/app-update.js?v=462"', 'assets/js/app-update.js?v=463"')

parser=argparse.ArgumentParser()
parser.add_argument('--artifact',required=True)
parser.add_argument('--out',required=True)
args=parser.parse_args()
root=Path(args.out).resolve();root.mkdir(parents=True,exist_ok=True)
if any(root.iterdir()):raise RuntimeError('Preview requires an empty directory')
with tarfile.open(args.artifact) as tar:
    tar.extractall(root,filter="data")
base=root/'index.html'
if hashlib.sha256(base.read_bytes()).hexdigest()!='851e41e78b85250ed8ca05787571e30fd97f2b8f78449f520d522f8dd81dc0ef':raise RuntimeError('Unexpected source page')
s=base.read_text()
release=root/'assets/release.json'
if json.loads(release.read_text())['version']!=462:raise RuntimeError('Release mismatch')
anchor="function ReferenceLobbyHeader({club, tables, user, balance, onCashier, onSettlement, onClubs, onRanks, onManage, onProfile, onInstall, showInstall}) {"
start=s.index(anchor)
end=s.index('function CardTableSetup(',start)
header=s[start:end]
# Ask only for the active source club. The server owns union routing and accounting.
header=once(header,anchor,anchor+"""
  const casinoScope=club?.id&&user?.uid?JSON.stringify([club.id,user.uid]):'';
  const [casinoAccess,setCasinoAccess]=React.useState(null);
  const [casinoBusy,setCasinoBusy]=React.useState(false);
  const casinoCurrent=React.useRef(null);
  React.useEffect(()=>{
    setCasinoAccess(null);setCasinoBusy(false);
    if(!casinoScope||!window.fb?.fx)return;
    const session={pending:false};
    casinoCurrent.current=session;
    window.fb.fx('pkCasinoBetaGate',{clubId:club.id,op:'status'}).then(v=>{
      if(casinoCurrent.current!==session||v?.clubId!==club.id||v.balanceMode!=='isolated'||v.version!==1)return;
      const setup=v.enabled===false&&v.canEnable===true;
      if(v.enabled===true||setup)setCasinoAccess({scope:casinoScope,session,setup});
    }).catch(()=>{});
    return ()=>{casinoCurrent.current=null};
  },[casinoScope]);
  const casinoVisible=!!casinoScope&&casinoAccess?.scope===casinoScope;
  const casinoLabel=casinoAccess?.setup?'Enable Casino':'CASINO';
  const openCasino=async()=>{
    if(!casinoVisible||casinoBusy||casinoCurrent.current!==casinoAccess.session||casinoAccess.session.pending)return;
    const session=casinoAccess.session;
    if(casinoAccess.setup){
      if(!window.confirm('Enable Casino for approved members of '+club.name+' ('+clubCode(club.id)+')? This club keeps separate balances and results, even at shared union tables.'))return;
      session.pending=true;setCasinoBusy(true);
      try{
        const ok=await window.fb.fx('pkCasinoBetaConfigure',{clubId:club.id,enabled:true,firstActivation:true,allowAllApproved:true,allowedUids:[],virtualSeats:1});
        if(ok?.ok!==true)throw Error('not enabled');
      }catch(e){
        if(casinoCurrent.current===session){session.pending=false;setCasinoBusy(false);window.alert('Could not verify Casino activation. Reopen your club and try again.')}
        return;
      }
    }
    if(casinoCurrent.current===session)window.location.assign('/casino/?club='+encodeURIComponent(club.id));
  };
""")
marker="action('fa-wallet','Wallet',onCashier),"
header=once(header,marker,marker+"casinoVisible&&action('fa-dice',casinoLabel,openCasino),")
marker="      noticeOpen&&h('p',{className:'reference-notice-body'}"
header=once(header,marker,"""      casinoVisible&&h('button',{type:'button',className:'pt-casino-open',onClick:openCasino,disabled:casinoBusy,
        style:{display:'flex',alignItems:'center',justifyContent:'center',gap:9,gridColumn:'1 / -1',width:'100%',minHeight:40,marginTop:7,
        padding:'7px 12px',borderRadius:8,color:'#ffdf9d',background:'linear-gradient(105deg,#0d2734,#103f50,#0d2734)',border:'1px solid #93764a',fontSize:14,fontWeight:800,letterSpacing:1.1}},
        icon('fa-dice'),casinoBusy?'Enabling…':casinoLabel,icon('fa-chevron-right')),
"""+marker)
subprocess.run(['node','--check'],input=header,text=True,check=True)
s=bump(s[:start]+header+s[end:])
if 'function watchAccountChanges(load)' not in s or 'setInterval(load,30000)' in s:raise RuntimeError('Missing v462 protections')
cfg=re.search(r'apiKey\s*:\s*"([^"]+)"',s)
if not cfg:raise RuntimeError('Firebase configuration missing')
c=root/'casino'
if c.exists(): raise RuntimeError('Casino path already exists')
source=Path(__file__).resolve().parent/'client'
allowed={'api.js','index.html','lobby.js','casino-lobby.css','style.css','shared.css','table.html','table.js','ui-values.js','dealers.webp','assets/poker-deck-ivory.webp','assets/pokerten-half-table.webp'}
for file in sorted(allowed):
    item=source/file
    if item.is_symlink() or not item.is_file() or not item.stat().st_size: raise ValueError('Invalid file '+file)
    (c/file).parent.mkdir(parents=True,exist_ok=True)
    shutil.copyfile(item,c/file)
api=c/'api.js';api.write_text(once(api.read_text(),'PLACEHOLDER_FIREBASE_WEB_API_KEY',cfg.group(1)))
for name in ['dealers.webp','assets/poker-deck-ivory.webp','assets/pokerten-half-table.webp']:
    if (c/name).read_bytes()[8:12]!=b'WEBP':raise ValueError('Invalid image '+name)
if "['soft_pot_win', 1.12" not in s:raise ValueError('Unexpected win cue')
for sound in ['card_flip_1','chip_single_1','check_knock','fold_toss_1']:
    if not (root/'assets/sounds'/(sound+'.wav')).is_file():raise ValueError('Missing sound: '+sound)
base.write_text(s)
subprocess.run(['python3',str(Path(__file__).with_name('patch-accounting.py')),str(root)],check=True)
update=root/'update.html';update.write_text(bump(update.read_text()))
sw=root/'sw.js'
sw.write_text(once(once(sw.read_text(),'pokerten-shell-v462','pokerten-shell-v463'),"type:'POKERTEN_RELEASE',version:462","type:'POKERTEN_RELEASE',version:463"))
release.write_text(once(release.read_text(),'"version": 462','"version": 463'))
print('Built candidate v463 from v462. No publishing step.')
