from pathlib import Path
p=Path('review.js')
s=p.read_text()
a="default:el=h(WorldRewards477,props)"
b="""default: {
 const q=new URLSearchParams(location.search);
 const otherClubs=[
  {id:'pending',name:'Pending club'}, {id:'foreign',name:'Foreign club'},
  {id:'removed',name:'Removed club'}, {id:'archive',name:'Archive club',archived:true},
  {id:'missing',name:'Missing balance'}, {id:'outside',name:'Outside club'}
 ];
 const membership=[
  {...user,clubId:clubs[0].id,status:'approved',balance:1234},
  {...user,clubId:clubs[1].id,status:'approved',balance:0},
  {...user,clubId:'pending',status:'pending',balance:999},
  {...user,uid:'other',clubId:'foreign',status:'approved',balance:999},
  {...user,clubId:'removed',status:'approved',removedFromClub:true,balance:999},
  {...user,clubId:'archive',status:'approved',balance:999},
  {...user,clubId:'missing',status:'approved',balance:undefined}
 ];
 function ClubHeaderTest(){
  const [members,setMembers]=React.useState(q.has('empty')?[]:membership);
  window.testMembershipUpdate=balance=>setMembers(old=>old.map(m=>m.clubId===clubs[0].id?{...m,balance}:m));
  window.enteredClub=null;
  return h(WorldRewards477,{...props,ready:!q.has('notready'),clubs:[...clubs,...otherClubs],
   members, onEnter:c=>window.enteredClub=c.id});
 }
 el=h(ClubHeaderTest); break;
}"""
assert s.count(a)==1
p.write_text(s.replace(a,b))
