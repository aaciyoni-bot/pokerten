import argparse,pathlib,re,shutil,tarfile,os
from pathlib import Path
parser=argparse.ArgumentParser()
parser.add_argument('--artifact',required=True)
parser.add_argument('--out',required=True)
args=parser.parse_args()
root=Path(args.out).resolve();root.mkdir(parents=True,exist_ok=True)
with tarfile.open(args.artifact) as tar:
    tar.extractall(root, filter="data")
base=root/'index.html'
s=base.read_text(encoding='utf-8')
release=(root/'assets/release.json').read_text(encoding='utf-8')
if '"version": 461' not in release and '"version":461' not in release:
    raise RuntimeError("Refusing to patch: base is not verified web version 461")
# Exact function anchor from the known source, verify uniqueness in actual built artifact.
anchor="function ClubShellNav({user, club, currentView, onClubs, onLobby, onManage, onCashier, onWallet, onSettlement, onRanks, onProfile, onInstall, showInstall}) {"
if s.count(anchor)!=1: raise RuntimeError('Club navigation anchor changed; inspect published artifact before proceeding')
body=anchor+"""
  const [casinoPilotAllowed,setCasinoPilotAllowed]=React.useState(false);
  React.useEffect(()=>{
    let live=true;setCasinoPilotAllowed(false);
    if(!club?.id||!user?.uid||!window.fb?.fx)return;
    window.fb.fx('pkCasinoBetaGate',{clubId:club.id,op:'status'}).then(v=>{if(live)setCasinoPilotAllowed(v?.enabled===true)}).catch(()=>{});
    return ()=>{live=false};
  },[club?.id,user?.uid]);
"""
s=s.replace(anchor,body,1)
marker="{key:'clubs', icon:'fa-building-columns', label:'Clubs', action:onClubs, show:true},"
if s.count(marker)!=1: raise RuntimeError('Club navigation items changed; inspect actual artifact')
s=s.replace(marker,marker+"\n    {key:'casino',icon:'fa-dice',label:'CASINO',action:()=>location.assign('/casino/?club='+encodeURIComponent(club.id)),show:casinoPilotAllowed},",1)
cfg=re.search(r'apiKey\s*:\s*"([^"]+)"',s)
if not cfg:raise RuntimeError('Firebase web config anchor changed')
c=root/'casino'
if c.exists(): raise RuntimeError('Existing Casino path; stopping to avoid overwrite')
shutil.copytree(Path(__file__).resolve().parent/'client',c)
api=c/'api.js';api.write_text(api.read_text().replace('PLACEHOLDER_FIREBASE_WEB_API_KEY',cfg.group(1)))
base.write_text(s)
print('Prepared isolated preview, not a production deployment; base retained at v461.')
