// POKERTEN edition of the CLUBCULATION staff office. All figures are provided
// by the signed-in account's settlement report for the selected club and period.
(function (global) {
'use strict';
const {useEffect,useMemo,useState}=React;
const CLUB_TIME_ZONE='Asia/Jerusalem';
const date=n=>n?new Date(n).toLocaleString('en-US',{timeZone:CLUB_TIME_ZONE,day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}):'—';
const status={open:"Open",closed:"Closed",locked:"Locked",all:"All cycles",range:"Date range · Read only"};
const clubClock=new Intl.DateTimeFormat('en-GB',{timeZone:CLUB_TIME_ZONE,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
const clubParts=epoch=>Object.fromEntries(clubClock.formatToParts(new Date(epoch)).filter(p=>p.type!=='literal').map(p=>[p.type,Number(p.value)]));
const clubWall=epoch=>{const p=clubParts(epoch);return Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute,p.second);};
// Resolve calendar inputs in the same club timezone as report timestamps.
// Checking both sides of a transition rejects nonexistent and repeated wall times.
function clubEpoch(target){
 const offsets=new Set([-36,0,36].map(hours=>{const epoch=target+hours*3600000;return clubWall(epoch)-epoch;}));
 const matches=[...offsets].map(offset=>target-offset).filter(epoch=>clubWall(epoch)===target);
 return matches.length===1?matches[0]:null;
}
function clubDayStart(value,nextDay=false){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return null;
 const [year,month,day]=value.split('-').map(Number),check=new Date(Date.UTC(year,month-1,day));
 if(check.getUTCFullYear()!==year||check.getUTCMonth()!==month-1||check.getUTCDate()!==day)return null;
 return clubEpoch(Date.UTC(year,month-1,day+(nextDay?1:0)));
}
const clubDay=n=>{if(!Number.isFinite(n))return '';const p=clubParts(n);return `${p.year}-${String(p.month).padStart(2,'0')}-${String(p.day).padStart(2,'0')}`;};
const rangeDates = range => clubDay(range.fromAt) + " – " + clubDay(range.toAt - 1);
function ReportDates({data,range,onRange,onCurrent,busy}){
 const [from,setFrom]=useState(''),[to,setTo]=useState(''),[error,setError]=useState('');
 useEffect(()=>{if(range){setFrom(clubDay(range.fromAt));setTo(clubDay(range.toAt-1));}},[range?.fromAt,range?.toAt]);
 if(!data.supportsDateRange)return null;
 return <details className="st-panel" open={!!range}><summary style={{minHeight:44,cursor:'pointer',fontWeight:750}}>Report dates · View history</summary><p className="st-muted">The current cycle stays open until a manager closes it manually. Viewing history does not reset the cycle or change balances.</p><form className="st-filters" aria-label="Report date range" onSubmit={e=>{e.preventDefault();const fromAt=clubDayStart(from),toAt=clubDayStart(to,true);if(!Number.isFinite(fromAt)||!Number.isFinite(toAt)||fromAt>=toAt){setError('Choose a valid start and end date. The end date must be on or after the start date.');return;}setError('');onRange({fromAt,toAt});}}><label>From date<input type="date" required value={from} onChange={e=>setFrom(e.target.value)}/></label><label>To date (inclusive)<input type="date" required value={to} onChange={e=>setTo(e.target.value)}/></label><button disabled={busy} className="st-primary">View date range</button></form>{error&&<p role="alert" className="st-error">{error}</p>}<p className="st-muted">All dates use club time (Asia/Jerusalem). Both selected dates are included. Historical reports use cash-outs and completed tournaments recorded within the selected dates. Chips shown are the current balance.</p>{range&&<div className="st-actions"><strong>Date range · Read only · {rangeDates(range)}</strong><button disabled={busy} onClick={onCurrent}>Back to current cycle</button></div>}</details>;
}
function previousCycle(data){
 const current=(data.cycles||[]).find(c=>c.id===data.currentCycleId);
 return (data.cycles||[]).filter(c=>c.id!==data.currentCycleId&&['closed','locked'].includes(c.status)&&(!current||c.number<current.number)).sort((a,b)=>b.number-a.number)[0]||null;
}
function CyclePicker({data,cycleId,setCycleId}){
 const previous=previousCycle(data),selected=cycleId||data.currentCycleId;
 return <div className="st-cycle-picker"><div className="st-tabs" aria-label="Cycle period"><button type="button" aria-pressed={selected===data.currentCycleId} onClick={()=>setCycleId('')}>Current cycle</button><button type="button" disabled={!previous} aria-pressed={!!previous&&selected===previous.id} onClick={()=>setCycleId(previous.id)}>Previous cycle</button></div><details><summary>Older cycles</summary><label>Cycle<select aria-label="Select cycle" value={selected} onChange={e=>setCycleId(e.target.value)}>{data.cycles.map(c=><option key={c.id} value={c.id}>{c.id===data.currentCycleId?'Current cycle':c.id===previous?.id?'Previous cycle':'Cycle '+c.number} · {date(c.startAt)} · {status[c.status]}</option>)}</select></label></details></div>;
}

const number=new Intl.NumberFormat('en-US',{maximumFractionDigits:2});
const value=v=>v==null?'—':typeof v==='number'?number.format(v):String(v);

function officeSheets(data,options) {
  const report=global.ClubculationWorkbook.buildReport(data,options);
  const accounts=data.legacy?data.legacyReport.agents||[]:data.agents||[data.agent].filter(Boolean);
  const dues=new Map(accounts.map(a=>[a.uid||a.agentId,a.toClub]));
  const sheets=report.sheets.filter(s=>s.name!=='By agent').map(sheet=>{
    const agentSummary=sheet.name==='Agents';
    const columns=sheet.columns.map((c,index)=>({...c,index})).filter(c=>!['id','tab'].includes(c.key));
    const idIndex=sheet.columns.findIndex(c=>c.key==='id');
    function cells(row,total=false) {
      const result=columns.map(c=>row[c.index]);
      if(agentSummary) {
        const due=!total?dues.get(row[idIndex]):null;
        result.push(Number.isSafeInteger(due)?due/100:null);
      }
      return result;
    }
    const visible=columns.map(({index,...column})=>column);
    if(agentSummary)visible.push({key:'toClub',label:'Net due to club (+) / agent (−)',width:31,money:true});
    return {...sheet,columns:visible,rows:sheet.rows.map(row=>cells(row)),totals:sheet.totals&&cells(sheet.totals,true),
      notes:[sheet.notes[0],sheet.notes[1],options.clubName+' · '+sheet.notes[2],sheet.notes[3]]};
  });
  return {...report,sheets};
}

function ReportTable({sheet}) {
  return <table className="cc-table"><thead><tr>{sheet.columns.map(c=><th key={c.key} scope="col">{c.label}</th>)}</tr></thead>
    <tbody>{sheet.rows.map((row,i)=><tr key={i}>{row.map((v,j)=><td key={j} dir="auto" className={typeof v==='number'?'cc-number':undefined}>{value(v)}</td>)}</tr>)}</tbody>
    {sheet.totals&&<tfoot><tr>{sheet.totals.map((v,j)=><td key={j}>{value(v)}</td>)}</tr></tfoot>}</table>;
}

function printReport(sheet) {
  // Only the selected, authorized rows enter the print document. Browser print
  // sees this document, including all pages, regardless of screen pagination.
  const page=document.createElement('iframe');
  page.className='cc-print-frame';page.title='CLUBCULATION print report';
  document.body.appendChild(page);
  const view=page.contentWindow,doc=page.contentDocument;
  const add=(parent,tag,text)=>{const e=doc.createElement(tag);if(text!=null)e.textContent=text;parent.appendChild(e);return e;};
  let fallback;
  const dispose=()=>{clearTimeout(fallback);page.remove();};
  try{
    doc.title='POKERTEN · CLUBCULATION';doc.documentElement.lang='en';
    add(doc.head,'style','@page{size:landscape;margin:12mm}body{font:10pt system-ui,sans-serif;color:#172336}h1{font-size:18pt}p{margin:3pt 0}table{margin-top:9pt;width:100%;border-collapse:collapse;font-size:8pt}th,td{border-bottom:1px solid #bdc7d1;padding:4pt;text-align:start;overflow-wrap:anywhere}th{background:#eef1f4}thead{display:table-header-group}tr{break-inside:avoid}tfoot{display:table-row-group;font-weight:bold}');
    add(doc.body,'h1','CLUBCULATION · POKERTEN');
    sheet.notes.forEach(note=>add(doc.body,'p',note));
    const table=add(doc.body,'table'),head=add(add(table,'thead'),'tr');
    sheet.columns.forEach(c=>add(head,'th',c.label));
    const body=add(table,'tbody');
    const row=(container,cells)=>{const tr=add(container,'tr');cells.forEach(v=>add(tr,'td',value(v)).dir='auto');};
    sheet.rows.forEach(cells=>row(body,cells));
    if(sheet.totals)row(add(table,'tfoot'),sheet.totals);
    view.addEventListener('afterprint',dispose,{once:true});
    fallback=setTimeout(dispose,300000);view.focus();view.print();
  }catch(error){dispose();throw error;}
}

function searchReport(sheet,term,column) {
  if(!term)return sheet;
  return {...sheet,rows:sheet.rows.filter(row=>String(row[column]??'').toLocaleLowerCase().includes(term)),totals:null,
    notes:[...sheet.notes.slice(0,3),sheet.notes[3]+' Filtered rows only.']};
}

function ReportView({data,clubId,clubName,userId}) {
  const [selection,setSelection]=useState('Players'),[query,setQuery]=useState(''),[page,setPage]=useState(0),[notice,setNotice]=useState('');
  const report=useMemo(()=>officeSheets(data,{clubId,clubName,userId}),[data,clubId,clubName,userId]);
  const base=report.sheets.find(s=>s.name===selection)||report.sheets.find(s=>s.name==='Players');
  const term=query.trim().toLocaleLowerCase();
  const searchCol=base.columns.findIndex(c=>c.key===(base.name==='Agents'?'agent':'name'));
  const sheet=useMemo(()=>searchReport(base,term,searchCol),[base,term,searchCol]);
  const pages=Math.max(1,Math.ceil(sheet.rows.length/25)),shownPage=Math.min(page,pages-1);
  const preview={...sheet,rows:sheet.rows.slice(shownPage*25,(shownPage+1)*25),totals:shownPage===pages-1?sheet.totals:null};
  const select=s=>{setSelection(s);setQuery('');setPage(0);setNotice('');};
  function output(kind){
    setNotice('');
    try{
      if(kind==='print'){printReport(sheet);return;}
      const excel=officeSheets(data,{clubId,clubName,userId,omitZeroResults:true});
      const selected=excel.sheets.find(s=>s.name===base.name);
      const result=selected&&searchReport(selected,term,searchCol);
      if(!result || !result.rows.length){setNotice('No results to export.');return;}
      const name=report.filename.replace('pokerten-agents-','POKERTEN-CLUBCULATION-').replace('.xlsx','-'+sheet.name.replace(/[^a-z0-9_-]/gi,'_')+'.xlsx');
      global.ClubculationWorkbook.downloadReport({filename:name,sheets:[result]});
    }catch{setNotice(kind==='print'?'Printing could not open. Try your web browser.':'The Excel file could not be downloaded. Please try again.');}
  }
  return <section className="cc-panel" aria-label="Clubculation report">
    <div className="cc-tools"><label>Report<select value={base.name} onChange={e=>select(e.target.value)}>{report.sheets.map(s=><option key={s.name} value={s.name}>{s.name==='Agents'?'Agent summary':s.name==='Players'?'Player totals':s.notes[0].replace(/^POKERTEN — /,'')}</option>)}</select></label>
      <label>{base.name==='Agents'?'Search agents':'Search players'}<input type="search" value={query} onChange={e=>{setQuery(e.target.value);setPage(0);}}/></label>
      <button type="button" onClick={()=>output('excel')}>Export Excel</button><button type="button" onClick={()=>output('print')}>Print report</button></div>
    {global.__POKERTEN_NATIVE__&&<a className="cc-browser" href="https://pokerten.com/backoffice.html" target="_blank" rel="noopener noreferrer">Open in browser to print or save files</a>}
    {notice&&<p role="alert">{notice}</p>}
    <h2>{base.notes[0].replace(/^POKERTEN — /,'')}</h2><p className="cc-muted">{base.notes[1]} · {sheet.rows.length} rows</p>
    {sheet.rows.length?<div className="cc-scroll"><ReportTable sheet={preview}/></div>:<p role="status">No matching records.</p>}
    {pages>1&&<div className="cc-pager"><button disabled={!shownPage} onClick={()=>setPage(shownPage-1)}>Previous</button><span>{shownPage+1} / {pages}</span><button disabled={shownPage>=pages-1} onClick={()=>setPage(shownPage+1)}>Next</button></div>}
  </section>;
}

function Office({user,clubId,clubName,call,onBack}) {
  const [cycle,setCycle]=useState(''),[range,setRange]=useState(null),[attempt,setAttempt]=useState(0),[state,setState]=useState(null);
  const scope=JSON.stringify([clubId,user.uid,user.role,cycle,range,attempt]);
  const fresh=state?.scope===scope?state:null;
  useEffect(()=>{
    let alive=true,seq=0;
    const load=async()=>{
      const id=++seq;
      try{
        const request=call('pkSettlementReport',{clubId,...(range|| (cycle?{cycleId:cycle}:{}))});
        const d=await (global.PokerAuthUI?.withTimeout?global.PokerAuthUI.withTimeout(request,30000):request);
        if(!alive||id!==seq)return;
        if(!['owner','agent'].includes(d.role)){
          setState({scope,error:'Club manager or agent access is required.'});
        }else if(range&&(d.dateRange?.fromAt!==range.fromAt||d.dateRange?.toAt!==range.toAt||!d.readOnly)){
          setState({scope,error:'The selected period could not be verified.'});
        }else if(cycle&&d.cycle?.id!==cycle){
          setState({scope,error:'The selected cycle could not be verified.'});
        }else{
          setState({scope,data:d});
        }
      }catch(e){
        if(!alive||id!==seq)return;
        const code=String(e?.code||'').split('/').pop();
        const error=code==='permission-denied'?'Club manager or agent access is required.':
          code==='unauthenticated'?'Sign in to view this club report.':'Unable to load this club report. Please try again.';
        setState({scope,error});
      }
    };
    const wake=()=>{if(!document.hidden)load();};
    load();const timer=setInterval(wake,60000);
    global.addEventListener('pk-club-changed',wake);document.addEventListener('visibilitychange',wake);
    return()=>{alive=false;clearInterval(timer);global.removeEventListener('pk-club-changed',wake);document.removeEventListener('visibilitychange',wake);};
  },[scope,call]);
  const d=fresh?.data,reset=()=>{setCycle('');setRange(null);};
  return <main className="cc-office settlement-app" dir="ltr">
    <header className="cc-head"><div><p>POKERTEN · {clubName||clubId}</p><h1>CLUBCULATION</h1>{d&&<p>{d.role==='agent'?'Agent reports':'Club management reports'}</p>}</div><button type="button" onClick={onBack}>Back to management</button></header>
    {fresh?.error?<div className="cc-panel" role="alert">{fresh.error} <button onClick={()=>setAttempt(n=>n+1)}>Retry</button></div>:!d?<p role="status">Loading your club report…</p>:<>
      <div className="cc-period">{!range&&d.cycles?.length>0&&<CyclePicker data={d} cycleId={cycle} setCycleId={setCycle}/>}
        <ReportDates data={d} range={range} onRange={x=>{setRange(x);setCycle('');}} onCurrent={reset} busy={false}/></div>
      {d.needsPeriodStart||!d.legacy&&!d.active?<p role="status">A confirmed reporting period is required. Select a previous cycle or date range.</p>:<ReportView data={d} clubId={clubId} clubName={clubName||clubId} userId={user.uid}/>}
    </>}
    {(!d||fresh?.error)&&(cycle||range)&&<button onClick={reset}>Back to current cycle</button>}
  </main>;
}
global.PokerClubculation={Office};
})(window);
