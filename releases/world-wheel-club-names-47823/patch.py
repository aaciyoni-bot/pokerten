from pathlib import Path
import hashlib
art={}
def require(ok,msg):
    if not ok:raise ValueError(msg)
def replace(s,a,b):
    require(s.count(a)==1,'Unexpected source '+a[:55])
    return s.replace(a,b)
def report(raw):
    require(hashlib.sha256(raw).hexdigest()=='6b76cde2aed3b0a7b89489b7e90d26c8872b93788983ea92933ac6df174b3104','Unexpected period report')
    return replace(raw.decode(),'          }while(cursor);\n          if(valid())set({data,book:{complete:true,rows,net}})',r"""          }while(cursor);
          const missing=[...rows.values()].filter(p=>p.name==='Player');
          if(valid()&&missing.length){
            let timer;
            const directory=new Map();
            try{
              const answer=await Promise.race([
                global.fb.fx('pkClubDirectory',{clubId,directoryOnly:true,requestId:crypto.randomUUID()}),
                new Promise(resolve=>{timer=setTimeout(resolve,10000)})
              ]);
              if(!valid())return;
              if(answer&&(!answer.clubId||answer.clubId===clubId)&&Array.isArray(answer.members)){
                for(const m of answer.members)if(m?.uid)directory.set(m.uid,m)
              }
            }catch{}finally{clearTimeout(timer)}
            const clean=v=>typeof v==='string'&&!v.includes('@')?v.replace(/[\u202a-\u202e\u2066-\u2069]/gi,'').trim().replace(/\s+/g,' '):'';
            for(const p of missing){
              const m=directory.get(p.uid);
              const name=clean(m?.username);
              const id=clean(m?.playerId);
              p.name=name&&name!=='Player'&&name!==p.uid?name:/^P[0-9]{4,16}$/.test(id)?id:'Name unavailable';
            }
          }
          if(valid())set({data,book:{complete:true,rows,net}})""").encode()
def patch(raw,native=False):
    s=replace(raw.decode(),'src="assets/js/clubculation-period-47822.js"','src="assets/js/clubculation-names-47823.js"')
    s=replace(s,"sector(won,231,341,'#ffdd88')","sector(won,231,341,'#ffdd88',rot)")
    return replace(s,"sector(won,235,337,'#976022',0,","sector(won,235,337,'#976022',rot,").encode()
