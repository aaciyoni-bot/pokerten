// A4 landscape. Paint the rendered, authorized rows locally (including RTL names).
function ccSummaryFile(paper,club,agent,casino){
 const table=paper.querySelector('table'),headers=Array.from(table.tHead.rows[0].cells);
 const cols=headers.map((cell,i)=>({i,title:cell.firstChild.textContent,sub:cell.querySelector('small')?.textContent.trim()||''}))
  .filter(c=>casino||c.title!=='CASINO');
 function line(row){
  const cells=[];
  for(const cell of row.cells){
   const copy=cell.cloneNode(true);
   copy.querySelectorAll('button,details span').forEach(n=>n.remove());
   const notes=Array.from(copy.querySelectorAll('small'),n=>n.textContent.trim());
   copy.querySelectorAll('small').forEach(n=>n.remove());
   cells.push([copy.textContent.trim(),...notes]);
   for(let i=1;i<cell.colSpan;i++)cells.push([]);
  }
  return cols.map(c=>cells[c.i]||[])
 }
 const rows=Array.from(table.tBodies[0].rows,line),totals=table.tFoot&&line(table.tFoot.rows[0]);
 const sum=paper.querySelector('.cc-settlement-total > bdi')?.textContent||'';
 const period=paper.querySelector('header span').textContent;
 const canvas=document.createElement('canvas');canvas.width=2400;canvas.height=1696;
 const g=canvas.getContext('2d');g.scale(2,2);g.textBaseline='middle';
 function rect(x,y,w,h,color){g.fillStyle=color;g.fillRect(x,y,w,h)}
 const teal='#123d40',ink='#162e35',muted='#426066';
 function text(t,x,y,w,size=16,color=ink,bold=false,right=false){
  if(!t)return;
  g.font=(bold?'bold ':'')+size+'px Arial,sans-serif';g.textAlign=right?'right':'left';
  g.fillStyle=color;g.fillText(t,right?x+w:x,y,w)
 }
 const first=cols.length>6?200:248, cw=(1112-first)/(cols.length-1);
 function drawRow(cells,y,header=false,foot=false){
  cells.forEach((cell,i)=>{
   const x=i?44+first+(i-1)*cw:44,width=i?cw:first;
   text(cell[0],x+9,y+(cell.length>1?14:22),width-18,header?15:16,header?'white':ink,foot||header||!i||i>=cols.length-2,i>0);
   if(cell.length>1)text(cell.slice(1).join(' · '),x+9,y+32,width-18,12,header?'#cee5e2':muted,false,i>0)
  })
 }
 const count=Math.max(1,Math.ceil(rows.length/13)),parts=[],offsets=[0];
 let pos=0;
 function add(v){const b=typeof v==='string'?new TextEncoder().encode(v):v;parts.push(b);pos+=b.length}
 function obj(id,body,bytes){
  offsets[id]=pos;add(id+' 0 obj\n'+body);
  if(bytes){add('\nstream\n');add(bytes);add('\nendstream')}
  add('\nendobj\n')
 }
 add('%PDF-1.4\n%âãÏÓ\n');
 obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
 obj(2,'<< /Type /Pages /Count '+count+' /Kids ['+Array.from({length:count},(_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>');
 for(let p=0;p<count;p++){
  rect(0,0,1200,848,'white');rect(44,26,6,56,'#149385');
  text('Player settlement',65,43,600,28,teal,true);text(club,65,73,510,17,muted);
  text(period,620,43,536,20,teal,true,true);text(agent,620,73,536,16,muted,false,true);
  rect(44,99,1112,45,teal);drawRow(cols.map(c=>c.sub?[c.title,c.sub]:[c.title]),99,true);
  let y=144;
  rows.slice(p*13,p*13+13).forEach((row,i)=>{
   rect(44,y,1112,43,i%2?'#edf4f3':'#fbfcfc');drawRow(row,y);y+=44
  });
  if(p===count-1&&totals){
   rect(44,y,1112,44,'#cde7e3');drawRow(totals,y,false,true);
   text('Total result + total rake',44,y+66,500,18,teal,true);
   text(sum,600,y+66,556,21,teal,true,true)
  }
  rect(44,797,1112,1,'#afc9c7');
  text('POKERTEN   /   '+(casino?'Casino figures cover all time and are separate from poker totals.':'Poker settlement'),44,818,900,14,muted);
  text((p+1)+' / '+count,964,818,192,14,teal,true,true);
  const jpeg=canvas.toDataURL('image/jpeg',.94);
  if(!jpeg.startsWith('data:image/jpeg;base64,'))throw Error('JPEG unavailable');
  const bytes=Uint8Array.from(atob(jpeg.split(',')[1]),v=>v.charCodeAt(0)),id=3+p*3;
  obj(id,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /XObject << /PageImg '+(id+1)+' 0 R >> >> /Contents '+(id+2)+' 0 R >>');
  obj(id+1,'<< /Type /XObject /Subtype /Image /Width 2400 /Height 1696 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+bytes.length+' >>',bytes);
  const commands='q 842 0 0 595 0 0 cm /PageImg Do Q';
  obj(id+2,'<< /Length '+commands.length+' >>',commands)
 }
 const xref=pos;add('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
 for(const n of offsets.slice(1))add(String(n).padStart(10,'0')+' 00000 n \n');
 add('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
 return new Blob(parts,{type:'application/pdf'})
}
function SummaryDownload({clubId,clubName,userId,agent,casino,ready,period}){
 const h=React.createElement,[msg,notify]=useState(''),[busy,mark]=useState(false);
 async function download(e){
  if(busy||!ready||casino.busy)return;
  const paper=e.currentTarget.closest('#cc-player-summary').querySelector('.cc-paper');
  mark(true);notify('');
  try{
   if(global.fb?.auth?.currentUser?.uid!==userId)throw Error('Session expired');
   const pdf=ccSummaryFile(paper,(clubName||'Club')+'  ·  '+clubId,agent,!!casino.book?.complete);
   const name=('POKERTEN-'+clubId+'-'+period+'-'+agent).replace(/[^\p{L}0-9_-]+/gu,'-').slice(0,110)+'.pdf';
   if(/Android|iPhone|iPad/i.test(navigator.userAgent)&&navigator.canShare&&global.File){
    const files=[new File([pdf],name,{type:'application/pdf'})];
    if(navigator.canShare({files})){await navigator.share({files});return}
   }
   const a=document.createElement('a'),url=URL.createObjectURL(pdf);
   a.href=url;a.download=name;document.body.append(a);
   try{a.click()}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
  }catch(err){if(err.name!=='AbortError')notify('Unable to save PDF. Check your session or open this report in your browser.')}
  finally{mark(false)}
 }
 return h('div',{style:{display:'flex',gap:12,flexWrap:'wrap',alignItems:'center',margin:'12px 0'}},
  h('button',{type:'button',disabled:!ready||busy||casino.busy,onClick:download,style:{fontWeight:700,background:'#89d2df',color:'#081c27',borderRadius:9,opacity:ready&&!busy&&!casino.busy?1:.55}},busy?'Preparing PDF…':'Download PDF'),
  h('small',{role:'status',style:{color:'#c2d4df'}},msg||(!ready?'Waiting for complete settlement figures.':casino.owner&&!casino.book?.complete?'Poker only · Load all Casino players to include Casino.':'Includes the selected period and agent.')))
}
// Keep only offsets in memory. Re-entering the office still checks authorization.
const ccPositions=new Map();
function useSummaryPosition(key){
 const root=React.useRef(null);
 React.useLayoutEffect(()=>{
  const paper=root.current;
  const outer=paper.closest('.scrollable-content')||document.scrollingElement;
  const inner=paper.querySelector('.cc-summary-scroll');
  const old=ccPositions.get(key);
  if(old){outer.scrollTop=old.y;inner.scrollLeft=old.x}
  function save(){
   ccPositions.set(key,{y:outer.scrollTop,x:inner.scrollLeft});
   if(ccPositions.size>25)ccPositions.delete(ccPositions.keys().next().value)
  }
  const viewport=outer===document.scrollingElement?window:outer;
  viewport.addEventListener('scroll',save);inner.addEventListener('scroll',save);
  return ()=>{viewport.removeEventListener('scroll',save);inner.removeEventListener('scroll',save)}
 },[key]);
 return root
}
