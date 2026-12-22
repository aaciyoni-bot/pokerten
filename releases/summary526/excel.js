// Export only the currently visible, authorized settlement summary.
// Numeric cells stay numeric; edited-rate notes are kept in a separate column.
function ccSummaryExcelReport(paper,clubId,clubName,agent,period,casino){
 const table=paper?.querySelector('table');
 if(!table?.tHead?.rows[0]||!table.tBodies[0])throw Error('Summary is not available');
 const clean=s=>String(s??'').replace(/[\u200e\u200f\u061c]/g,'').trim();
 const literal=cell=>{
  const clone=cell.cloneNode(true);
  clone.querySelectorAll('button,details,small').forEach(node=>node.remove());
  return clean(clone.querySelector('bdi')?.textContent??clone.textContent);
 };
 const numeric=s=>{
  const v=clean(s).replace(/\u2212/g,'-').replace(/\u00a0/g,' ');
  return /^[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(v)?Number(v.replace(/,/g,'')):s;
 };
 const header=Array.from(table.tHead.rows[0].cells,(cell,i)=>({
  i,casinoColumn:cell.classList.contains('cc-casino-game')||cell.classList.contains('cc-casino-cell'),label:[literal(cell),...Array.from(cell.querySelectorAll('small'),n=>clean(n.textContent))].filter(Boolean).join(' ')
 })).filter(c=>casino||(!c.casinoColumn&&!/^casino(?:\s|$)/i.test(c.label)));
 if(header.length<2)throw Error('Summary columns are not available');
 const columns=header.map((c,i)=>({key:'c'+c.i,label:c.label,width:i===0?30:20,money:i>0}));
 function line(row){
  const cells=[];
  for(const cell of row.cells){
   const index=cells.length;
   const label=literal(cell),notes=Array.from(cell.querySelectorAll('small'),n=>clean(n.textContent)).filter(Boolean);
   cells.push({value:index===0?label:numeric(label),notes});
   for(let i=1;i<cell.colSpan;i++)cells.push({value:null,notes:[]});
  }
  const selected=header.map(c=>cells[c.i]||{value:null,notes:[]});
  return {values:selected.map(c=>c.value),notes:selected.flatMap((c,i)=>c.notes.map(n=>header[i].label+': '+n)).join(' · ')};
 }
 const rows=Array.from(table.tBodies[0].rows,line),footer=Array.from(table.tFoot?.rows||[],line);
 if(!rows.length)throw Error('No settlement figures to export');
 const final=paper.querySelector('.cc-settlement-total > bdi');
 const finalLabel=clean(paper.querySelector('.cc-settlement-total strong')?.textContent)||'Total result + total rake';
 const finalValue=final?numeric(clean(final.textContent)):null;
 const finalRow=Array(columns.length).fill(null);
 finalRow[0]=finalLabel;finalRow[1]=finalValue;
 const all=rows.concat(footer),notes=all.some(r=>r.notes);
 if(notes){columns.push({key:'notes',label:'Notes',width:48});finalRow.push(null);}
 const values=all.map(r=>notes?[...r.values,r.notes||null]:r.values);
 const totals=finalValue!==null?finalRow:null;
 const filename=('POKERTEN-'+clubId+'-'+period+'-'+agent).replace(/[^\p{L}0-9_-]+/gu,'-').slice(0,110)+'.xlsx';
 const sheet={name:'Player settlement',columns,notes:['POKERTEN — Player settlement','Club: '+(clubName||'Club')+' · '+clubId,'Period: '+period+' · '+agent,casino==='period'?'Casino and poker cover the selected period; use the displayed combined result, without adding casino again.':casino?'Casino figures cover all time and are separate from poker totals.':'Poker settlement · Casino not included.'],rows:values,rowKinds:all.map((_,i)=>i>=rows.length?'subtotal':''),totals};
 return {filename,sheets:[sheet]};
}
function ccSummaryClipboard(report){
 const sheet=report.sheets[0],asText=v=>{
  if(v==null)return '';
  const s=String(v).replace(/[\t\r\n]+/g,' ');
  return typeof v==='string'&&/^\s*[=+\-@]/.test(s)?"'"+s:s;
 };
 return [...sheet.notes.map(n=>[n]),sheet.columns.map(c=>c.label),...sheet.rows,...(sheet.totals?[sheet.totals]:[])].map(row=>row.map(asText).join('\t')).join('\n');
}
async function ccSaveSummaryFile(blob,name){
 if(global.navigator?.canShare&&global.navigator?.share&&global.File){
  const files=[new File([blob],name,{type:blob.type})];
  if(navigator.canShare({files})){
   try{await navigator.share({files});return 'Share menu completed.'}
   catch(err){if(err?.name==='AbortError')return 'Share cancelled.'}
  }
 }
 const a=document.createElement('a'),url=URL.createObjectURL(blob);
 a.href=url;a.download=name;document.body.append(a);
 try{a.click()}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
 return 'Download requested. If no file opens, use Copy for Excel.';
}
function SummaryDownload({clubId,clubName,userId,agent,casino,ready,period}){
 const h=React.createElement,[msg,notify]=useState(''),[busy,mark]=useState(''),[manual,setManual]=useState('');
 const textRef=React.useRef(null),scope=JSON.stringify([clubId,userId,period,agent,ready,!!casino.book?.complete]);
 React.useEffect(()=>{setManual('');notify('')},[scope]);
 const available=ready&&!busy&&!casino.busy;
 function summary(e){
  if(global.fb?.auth?.currentUser?.uid!==userId)throw Error('Session expired');
  const paper=e.currentTarget.closest('#cc-player-summary')?.querySelector('.cc-paper');
  if(!paper)throw Error('Summary not ready');return paper;
 }
 async function output(e,kind){
  if(!available)return;
  mark(kind);notify('');setManual('');
  try{
   const paper=summary(e),includeCasino=casino.book?.complete?(casino.period?'period':'all'):null;
   if(kind==='pdf'){
    const pdf=ccSummaryFile(paper,(clubName||'Club')+'  ·  '+clubId,agent,includeCasino,casino.filtered);
    const name=('POKERTEN-'+clubId+'-'+period+'-'+agent).replace(/[^\p{L}0-9_-]+/gu,'-').slice(0,110)+'.pdf';
    notify(await ccSaveSummaryFile(pdf,name));
   }else{
    const report=ccSummaryExcelReport(paper,clubId,clubName,agent,period,includeCasino);
    if(kind==='excel'){
     const {blob,filename}=global.ClubculationWorkbook.createFile(report);
     notify(await ccSaveSummaryFile(blob,filename));
    }else{
     const value=ccSummaryClipboard(report);
     try{if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable');await navigator.clipboard.writeText(value);notify('Copied. Paste into Excel.')}
     catch{
      const input=document.createElement('textarea');input.value=value;input.style.cssText='position:fixed;left:0;top:0;opacity:.01';document.body.append(input);input.select();
      let copied=false;try{copied=document.execCommand('copy')}catch{}finally{input.remove()}
      if(copied)notify('Copied. Paste into Excel.');else{setManual(value);notify('Select and copy the report below.')}
     }
    }
   }
  }catch(err){notify('Unable to save the report. Check your session or use Copy for Excel.')}
  finally{mark('')}
 }
 const button=(kind,label)=>h('button',{key:kind,type:'button',disabled:!available,onClick:e=>output(e,kind),style:{fontWeight:700,background:kind==='excel'?'#89d2df':'#e2edf0',color:'#081c27',borderRadius:9,opacity:available?1:.55,minHeight:44}},busy===kind?'Preparing…':label);
 return h('div',{style:{margin:'12px 0'}},
  h('div',{style:{display:'flex',gap:8,flexWrap:'wrap',alignItems:'center'}},button('excel','Download Excel'),button('pdf','Download PDF'),button('copy','Copy for Excel')),
  h('small',{role:'status',style:{display:'block',marginTop:6,color:'#c2d4df'}},msg||(!ready?'Waiting for complete settlement figures.':casino.owner&&!casino.book?.complete?'Poker only · Load all Casino players to include Casino.':'Includes the selected period and agent.')),
  manual&&h('div',null,h('textarea',{ref:textRef,readOnly:true,value:manual,rows:6,style:{width:'100%',marginTop:8},'aria-label':'Report text for Excel'}),h('button',{type:'button',onClick:()=>{textRef.current?.focus();textRef.current?.select()}},'Select all'),h('button',{type:'button',onClick:()=>setManual('')},'Close')));
}
