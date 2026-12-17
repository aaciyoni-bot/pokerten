// Generated from the read-only workbook model and src/clubculation.jsx.
/* Excel export of an already authorized settlement response. No data requests or writes. */
(function (global) {
'use strict';
const MIME='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const NS='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const day=n=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jerusalem',year:'numeric',month:'2-digit',day:'2-digit'}).format(n);
const stamp=n=>new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Jerusalem',dateStyle:'short',timeStyle:'short'}).format(n);
const amount=n=>n==null?null:Number.isSafeInteger(n)?n/100:(()=>{throw Error('The report contains an invalid amount. Refresh and try again.');})();
const xml=value=>String(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').slice(0,32767).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const col=n=>{let name='';for(n++;n;n=Math.floor((n-1)/26))name=String.fromCharCode(65+(n-1)%26)+name;return name;};

const sum=(rows,key)=>rows.reduce((n,p)=>n+(p[key]??0),0);
const handCount=n=>Number.isSafeInteger(n)&&n>=0?n:null;
const counted=rows=>rows.some(p=>p.hands!=null)?sum(rows,'hands'):null;
const coverage=rows=>rows.every(p=>p.hands!=null)&&rows.every(p=>p.handStatus==='Recorded cash hands')?'Recorded cash hands':rows.some(p=>p.hands!=null)?'Partial history; recorded cash hands only':'Not recorded';
const money=(key,label,width=23)=>({key,label,width,money:true});
const countStatus={key:'handStatus',label:'Hand count coverage',width:39};
const handsColumn={key:'hands',label:'Recorded cash hands',width:22};
const playerColumn={key:'name',label:'Player',width:28};
const agentColumn={key:'agent',label:'Agent',width:28};
const resultColumn=money('result','Profit / loss (chips)');
const rakeColumn=money('rake','Rake (included in result)',25);
const idColumn={key:'id',label:'Player ID',width:30};
// Excel names are limited to 31 UTF-16 units and unique ignoring case. Keep
// complete agent names in the sheet title when a tab name needs shortening.
function tabName(label,used){
 const clean=String(label||'Agent').replace(/[\\/?*\[\]:\u0000-\u001f\ufffe\uffff]/g,' ').replace(/\s+/g,' ').trim().replace(/^'+|'+$/g,'').trim()||'Agent';
 const cut=(text,length)=>{let out='';for(const ch of text){if(out.length+ch.length>length)break;out+=ch;}return out.replace(/'+$/g,'')||'Agent';};
 let suffix='',name=cut(clean,31),n=2;
 while(used.has(name.toLowerCase())){suffix=` (${n++})`;name=cut(clean,31-suffix.length)+suffix;}
 used.add(name.toLowerCase());return name;
}

// Use only agent accounts present in the authorized report. An agent's own
// play belongs to that agent, even if the membership has a different agent.
// This is a report grouping rule only; no stored transaction is modified.
function reportAgency(data){
 const accounts=data.legacy?data.legacyReport.agents||[]:data.agents||[data.agent].filter(Boolean);
 const ids=new Set(accounts.map(a=>a.uid||a.agentId).filter(Boolean));
 return (playerId,assigned)=>ids.has(playerId)?playerId:assigned||'club';
}

function reportModel(data,userId){
 const staff=data.role!=='player',agents=data.legacy?data.legacyReport.agents||[]:data.agents||[data.agent].filter(Boolean);
 const agency=reportAgency(data);
 const names=new Map(agents.map(a=>[a.uid||a.agentId,a.name||a.agentName]));
 for(const f of data.funds||[])if(!names.has(f.uid))names.set(f.uid,f.name||f.uid);
 const agentName=id=>id==='club'?'Direct / no agent':names.get(id)||id;
 let segments=[];
 if(data.legacy){
  segments=data.legacyReport.players.filter(p=>staff||p.uid===userId).map(p=>({id:p.uid,name:p.name,agentId:agency(p.uid,p.agentUid===p.uid?null:p.agentUid),result:p.result,rake:p.rake,chips:p.chips,hands:handCount(p.recordedHands),handStatus:p.handCountStatus||'Not recorded'}));
 }else if(!staff){
  const p=data.player;if(!p||p.playerId!==userId)throw Error('Your player report is unavailable.');
  segments=[{id:p.playerId,name:p.playerName,...p.totals,hands:handCount(p.totals.hands),handStatus:(p.rows||[]).some(r=>r.kind==='tournament')?'Cash only; tournament counts not recorded':'Recorded cash hands',chips:data.chips??data.balance,agentId:'club'}];
 }else{
  segments=(data.details||[]).map(p=>({id:p.playerId,name:p.playerName,agentId:agency(p.playerId,p.agentId),...p.totals,hands:handCount(p.totals.hands),handStatus:(p.rows||[]).some(r=>r.kind==='tournament')?'Cash only; tournament counts not recorded':'Recorded cash hands'}));
  for(const p of data.funds||[]){
   // Wallets are displayed once per player, never repeated in group subtotals.
   const own=segments.filter(s=>s.id===p.uid);
   if(own.length)for(const row of own)row.chips=p.chips??p.balance;
   else if(!(data.role==='agent'&&p.uid===userId))segments.push({id:p.uid,name:p.name||p.uid,agentId:agency(p.uid,p.agentId|| (data.role==='agent'?userId:'club')),result:0,rake:0,hands:0,games:0,handStatus:'Recorded cash hands',chips:p.chips??p.balance});
  }
 }
 const byId=new Map(),groups=new Map();
 for(const s of segments){
  s.agent=agentName(s.agentId);
  if(!byId.has(s.id))byId.set(s.id,[]);byId.get(s.id).push(s);
  if(!groups.has(s.agentId))groups.set(s.agentId,[]);groups.get(s.agentId).push(s);
 }
 const combine=rows=>({id:rows[0].id,name:rows[0].name,agent:[...new Set(rows.map(s=>s.agent))].join(', '),result:sum(rows,'result'),rake:sum(rows,'rake'),hands:counted(rows),handStatus:coverage(rows),games:sum(rows,'games'),chips:rows.find(s=>s.chips!=null)?.chips});
 const players=[...byId.values()].map(combine).sort((a,b)=>String(a.name).localeCompare(String(b.name)));
 if(staff)for(const a of agents){const id=a.uid||a.agentId;if(!groups.has(id))groups.set(id,[]);}
 const grouped=[...groups].map(([id,segments])=>{
  const byPlayer=new Map();for(const s of segments){if(!byPlayer.has(s.id))byPlayer.set(s.id,[]);byPlayer.get(s.id).push(s);}
  const rows=[...byPlayer.values()].map(combine).sort((a,b)=>String(a.name).localeCompare(String(b.name))),a=agents.find(a=>(a.uid||a.agentId)===id);
  return{id,agent:agentName(id),rows,players:rows.length,result:sum(rows,'result'),rake:sum(rows,'rake'),hands:counted(rows),handStatus:coverage(rows),commission:id==='club'?0:a?.commission??null};
 }).sort((a,b)=>a.agent.localeCompare(b.agent));
 return{players,groups:grouped,staff};
}

function buildReport(data,{clubId,userId,now=Date.now(),omitZeroResults=false}){
 if(!data||data.needsPeriodStart||!data.cycle||!['owner','agent','player'].includes(data.role)||!data.legacy&&!data.active)throw Error('Load a complete report with confirmed dates before downloading.');
 const range=data.dateRange,closed=data.legacy&&!range&&data.cycle.status!=='open';
 const from=range?.fromAt??data.cycle.startAt,to=range?.toAt??(data.cycle.status==='open'?null:data.cycle.endAt);
 const period=range?`${day(from)} to ${day(to-1)} (inclusive)`:`${data.cycle.id}: ${stamp(from)} to ${to==null?'open':stamp(to)}`;
 const basis=(range?'Profit/loss uses cash-outs and completed tournaments recorded in these dates. Hands use cash journal segments recorded in these dates; older history may be missing.':closed?'Saved cycle results. Historical hand counts may not have been recorded.':'Selected cycle results include settled open-table activity. Hand counts cover recorded cash hands; tournament hand counts are unavailable.')+' Positive result = won; negative result = lost.';
 const {players,groups,staff}=reportModel(data,userId),asOf=data.legacyReport?.asOf??now;
 const resultRows=rows=>omitZeroResults?rows.filter(p=>p.result!==0):rows;
 const listedPlayers=resultRows(players);
 const exportNote=omitZeroResults?' Player rows with zero profit/loss are omitted. Financial and hand totals cover the full report period.':'';
 const context=[period,`Club: ${clubId}   |   As of: ${stamp(asOf)} (Asia/Jerusalem)`];
 const totalRow=rows=>({name:'Total',agent:'Total',result:sum(rows,'result'),rake:sum(rows,'rake'),hands:counted(rows),handStatus:coverage(rows),games:sum(rows,'games'),chips:rows.every(p=>p.chips!=null)?sum(rows,'chips'):null,commission:rows.every(p=>p.commission!=null)?sum(rows,'commission'):null});
 const sheet=(name,title,columns,rows,totals,note)=>({name,columns,notes:[title,...context,note+exportNote],rows:rows.map(p=>columns.map(c=>c.money?amount(p[c.key]):p[c.key]??null)),rowKinds:rows.map(p=>p.kind||''),totals:columns.map(c=>c.money?amount(totals[c.key]):totals[c.key]??null)});
 const sheets=[],tabs=new Map();
 if(staff){
  const used=new Set(['agents','players','by agent','history']);
  const agents=groups.map(g=>{
   const players=resultRows(g.rows).length;
   const name=tabName(g.agent,used);
   const tab=players||!omitZeroResults?name:null;
   if(tab)tabs.set(g.id,tab);
   return {...g,players,tab};
  });
  const totals={...totalRow(players),players:listedPlayers.length,commission:groups.every(g=>g.commission!=null)?sum(groups,'commission'):null};
  sheets.push(sheet('Agents','POKERTEN — Agent summary',[agentColumn,{key:'players',label:'Players',width:14},resultColumn,rakeColumn,handsColumn,countStatus,money('commission','Recorded commission'),{key:'tab',label:'Player details tab',width:28},{key:'id',label:'Agent ID',width:30}],agents,totals,basis+' Agent results are net totals of their players. Hand totals count player participations. A player may appear under several agents; the total counts unique players.'));
 }
 sheets.push(sheet('Players','POKERTEN — Player totals',[playerColumn,...(staff?[agentColumn]:[]),resultColumn,...(staff?[rakeColumn]:[]),handsColumn,countStatus,...(!data.legacy?[{key:'games',label:'Recorded segments',width:22}]:[]),money('chips',closed?'Chips at closing':'Current chips (wallet + tables)',29),idColumn],listedPlayers,totalRow(players),basis+(closed?'':' Current chips are a current balance, not period profit.')));
 if(staff){
  const detail=[];
  for(const g of groups){
   const rows=resultRows(g.rows);
   if(omitZeroResults&&!rows.length)continue;
   detail.push({kind:'group',agent:g.agent,name:`${rows.length} player${rows.length===1?'':'s'}`,id:g.id});
   detail.push(...rows.map(p=>({...p,agent:g.agent})));
   detail.push({...totalRow(g.rows),kind:'subtotal',agent:g.agent,name:'Agent subtotal'});
  }
  sheets.push(sheet('By agent','POKERTEN — Players by agent',[agentColumn,playerColumn,resultColumn,rakeColumn,handsColumn,countStatus,idColumn],detail,totalRow(players),basis+(data.legacy?' Agent grouping uses the membership assignment in this report.':' Each segment keeps its recorded agent. The Players sheet combines each player once.')));
  for(const g of groups)if(tabs.has(g.id))sheets.push(sheet(tabs.get(g.id),`POKERTEN — ${g.agent} — Player details`,[playerColumn,resultColumn,rakeColumn,handsColumn,countStatus,...(!data.legacy?[{key:'games',label:'Recorded segments',width:22}]:[]),idColumn],resultRows(g.rows),totalRow(g.rows),basis+(data.legacy?' Agent grouping uses the membership assignment in this report.':' Only activity recorded under this agent is included. The Players sheet combines each player across agents.')));
 }
 return {sheets,filename:`pokerten-agents-${String(clubId).replace(/[^a-zA-Z0-9_-]/g,'_')}-${day(from)}-${day(to==null?asOf:range?to-1:to)}.xlsx`};
}

// Minimal Open XML workbook: typed numbers and inline text, including names
// beginning with '='. No formulas or external links are accepted from report data.
function workbookXml(report){
 const last=col(report.columns.length-1),end=6+report.rows.length;
 const numeric=value=>{if(!Number.isFinite(value))throw Error('The report contains an invalid number. Refresh and try again.');return value;};
 const cell=(value,r,c,style)=>value==null?`<c r="${col(c)}${r}" s="${style}"/>`:typeof value==='number'?
  `<c r="${col(c)}${r}" s="${style}" t="n"><v>${numeric(value)}</v></c>`:
  `<c r="${col(c)}${r}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
 const notes=report.notes.map((n,i)=>`<row r="${i+1}" ht="${i===3?80:28}" customHeight="1">${cell(n,i+1,0,i===0?1:2)}</row>`).join('');
 const headers=`<row r="6" ht="38" customHeight="1">${report.columns.map((c,i)=>cell(c.label,6,i,3)).join('')}</row>`;
 const body=report.rows.map((row,i)=>`<row r="${i+7}" ht="${Math.max(23,...row.map((v,j)=>typeof v==='string'?Math.ceil(v.length/(report.columns[j].width-2))*16+7:23))}" customHeight="1">${row.map((v,j)=>cell(v,i+7,j,report.rowKinds?.[i]==='group'||report.rowKinds?.[i]==='subtotal'?(report.columns[j].money?5:6):(report.columns[j].money?4:0))).join('')}</row>`).join('');
 const total=!report.totals?'':`<row r="${end+1}" ht="27" customHeight="1">${report.totals.map((v,j)=>cell(v,end+1,j,report.columns[j].money?5:6)).join('')}</row>`;
 return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="${NS}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${last}${end+1}"/><sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="6" topLeftCell="A7" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="23"/><cols>${report.columns.map((c,i)=>`<col min="${i+1}" max="${i+1}" width="${c.width}" customWidth="1"/>`).join('')}</cols><sheetData>${notes}${headers}${body}${total}</sheetData>${report.rows.length&&report.name!=='By agent'?`<autoFilter ref="A6:${last}${end}"/>`:''}<mergeCells count="4">${report.notes.map((_,i)=>`<mergeCell ref="A${i+1}:${last}${i+1}"/>`).join('')}</mergeCells><pageMargins left="0.25" right="0.25" top="0.3" bottom="0.3" header="0.1" footer="0.1"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;
}
const styles=`<?xml version="1.0" encoding="UTF-8"?><styleSheet xmlns="${NS}"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00;[Red]-#,##0.00"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="18"/><color rgb="FF123C46"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD5EFE9"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="7"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="center" horizontal="left" indent="1"/></xf><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="center" horizontal="left" indent="1"/></xf><xf numFmtId="0" fontId="2" fillId="2" borderId="0" xfId="0" applyAlignment="1" applyFill="1" applyFont="1"><alignment wrapText="1" vertical="center" horizontal="left" indent="1"/></xf><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="center" horizontal="right" indent="1"/></xf><xf numFmtId="164" fontId="2" fillId="2" borderId="0" xfId="0" applyNumberFormat="1" applyFill="1" applyFont="1" applyAlignment="1"><alignment vertical="center" horizontal="right" indent="1"/></xf><xf numFmtId="0" fontId="2" fillId="2" borderId="0" xfId="0" applyFill="1" applyFont="1" applyAlignment="1"><alignment wrapText="1" vertical="center" horizontal="left" indent="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

// ZIP STORE avoids a network dependency and works offline in mobile browsers.
// Standard local headers, CRC-32 and central directory, with UTF-8 filenames.
function zip(files){
 const encoder=new global.TextEncoder(),parts=[],directory=[];let offset=0;
 const crcTable=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
 const header=n=>{const bytes=new Uint8Array(n);return {bytes,view:new DataView(bytes.buffer)};};
 for(const [path,content] of Object.entries(files)){
  const name=encoder.encode(path),data=encoder.encode(content);let crc=0xffffffff;
  for(const byte of data)crc=crcTable[(crc^byte)&255]^(crc>>>8);crc=(crc^0xffffffff)>>>0;
  const local=header(30),central=header(46),l=local.view,c=central.view;
  l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x800,true);l.setUint16(12,33,true);l.setUint32(14,crc,true);l.setUint32(18,data.length,true);l.setUint32(22,data.length,true);l.setUint16(26,name.length,true);
  c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x800,true);c.setUint16(14,33,true);c.setUint32(16,crc,true);c.setUint32(20,data.length,true);c.setUint32(24,data.length,true);c.setUint16(28,name.length,true);c.setUint32(42,offset,true);
  parts.push(local.bytes,name,data);directory.push(central.bytes,name);offset+=30+name.length+data.length;
 }
 const size=directory.reduce((n,p)=>n+p.length,0),end=header(22),e=end.view;
 e.setUint32(0,0x06054b50,true);e.setUint16(8,directory.length/2,true);e.setUint16(10,directory.length/2,true);e.setUint32(12,size,true);e.setUint32(16,offset,true);
 return new global.Blob([...parts,...directory,end.bytes],{type:MIME});
}
function createFile(report){
 const files={
  '[Content_Types].xml':`<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${report.sheets.map((s,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
  '_rels/.rels':`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  'xl/workbook.xml':`<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="${NS}" xmlns:r="${REL}"><sheets>${report.sheets.map((s,i)=>`<sheet name="${xml(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`,
  'xl/_rels/workbook.xml.rels':`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${report.sheets.map((s,i)=>`<Relationship Id="rId${i+1}" Type="${REL}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="styles" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
  'xl/styles.xml':styles
 };
 report.sheets.forEach((sheet,i)=>{files[`xl/worksheets/sheet${i+1}.xml`]=workbookXml(sheet);});
 return {blob:zip(files),filename:report.filename};
}
function downloadReport(report){
 const {blob,filename}=createFile(report),url=global.URL.createObjectURL(blob),a=global.document.createElement('a');
 a.href=url;a.download=filename;global.document.body.appendChild(a);
 try{a.click();}finally{a.remove();global.setTimeout(()=>global.URL.revokeObjectURL(url),30000);}
}
global.ClubculationWorkbook={buildReport,downloadReport};
global.PokerSettlementExcel={
  createFile(data,options){return createFile(buildReport(data,{...options,omitZeroResults:true}));},
  download(data,options){return downloadReport(buildReport(data,{...options,omitZeroResults:true}));}
};
})(window);

// POKERTEN edition of the CLUBCULATION staff office. All figures are provided
// by the signed-in account's settlement report for the selected club and period.
(function (global) {
  'use strict';

  const {
    useEffect,
    useMemo,
    useState
  } = React;
  const CLUB_TIME_ZONE = 'Asia/Jerusalem';
  const date = n => n ? new Date(n).toLocaleString('en-US', {
    timeZone: CLUB_TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }) : '—';
  const status = {
    open: "Open",
    closed: "Closed",
    locked: "Locked",
    all: "All cycles",
    range: "Date range · Read only"
  };
  const clubClock = new Intl.DateTimeFormat('en-GB', {
    timeZone: CLUB_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  });
  const clubParts = epoch => Object.fromEntries(clubClock.formatToParts(new Date(epoch)).filter(p => p.type !== 'literal').map(p => [p.type, Number(p.value)]));
  const clubWall = epoch => {
    const p = clubParts(epoch);
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  };
  // Resolve calendar inputs in the same club timezone as report timestamps.
  // Checking both sides of a transition rejects nonexistent and repeated wall times.
  function clubEpoch(target) {
    const offsets = new Set([-36, 0, 36].map(hours => {
      const epoch = target + hours * 3600000;
      return clubWall(epoch) - epoch;
    }));
    const matches = [...offsets].map(offset => target - offset).filter(epoch => clubWall(epoch) === target);
    return matches.length === 1 ? matches[0] : null;
  }
  function clubDayStart(value, nextDay = false) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return null;
    const [year, month, day] = value.split('-').map(Number),
      check = new Date(Date.UTC(year, month - 1, day));
    if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
    return clubEpoch(Date.UTC(year, month - 1, day + (nextDay ? 1 : 0)));
  }
  const clubDay = n => {
    if (!Number.isFinite(n)) return '';
    const p = clubParts(n);
    return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
  };
  const rangeDates = range => clubDay(range.fromAt) + " – " + clubDay(range.toAt - 1);
  function ReportDates({
    data,
    range,
    onRange,
    onCurrent,
    busy
  }) {
    const [from, setFrom] = useState(''),
      [to, setTo] = useState(''),
      [error, setError] = useState('');
    useEffect(() => {
      if (range) {
        setFrom(clubDay(range.fromAt));
        setTo(clubDay(range.toAt - 1));
      }
    }, [range?.fromAt, range?.toAt]);
    if (!data.supportsDateRange) return null;
    return /*#__PURE__*/React.createElement("details", {
      className: "st-panel",
      open: !!range
    }, /*#__PURE__*/React.createElement("summary", {
      style: {
        minHeight: 44,
        cursor: 'pointer',
        fontWeight: 750
      }
    }, "Report dates \xB7 View history"), /*#__PURE__*/React.createElement("p", {
      className: "st-muted"
    }, "The current cycle stays open until a manager closes it manually. Viewing history does not reset the cycle or change balances."), /*#__PURE__*/React.createElement("form", {
      className: "st-filters",
      "aria-label": "Report date range",
      onSubmit: e => {
        e.preventDefault();
        const fromAt = clubDayStart(from),
          toAt = clubDayStart(to, true);
        if (!Number.isFinite(fromAt) || !Number.isFinite(toAt) || fromAt >= toAt) {
          setError('Choose a valid start and end date. The end date must be on or after the start date.');
          return;
        }
        setError('');
        onRange({
          fromAt,
          toAt
        });
      }
    }, /*#__PURE__*/React.createElement("label", null, "From date", /*#__PURE__*/React.createElement("input", {
      type: "date",
      required: true,
      value: from,
      onChange: e => setFrom(e.target.value)
    })), /*#__PURE__*/React.createElement("label", null, "To date (inclusive)", /*#__PURE__*/React.createElement("input", {
      type: "date",
      required: true,
      value: to,
      onChange: e => setTo(e.target.value)
    })), /*#__PURE__*/React.createElement("button", {
      disabled: busy,
      className: "st-primary"
    }, "View date range")), error && /*#__PURE__*/React.createElement("p", {
      role: "alert",
      className: "st-error"
    }, error), /*#__PURE__*/React.createElement("p", {
      className: "st-muted"
    }, "All dates use club time (Asia/Jerusalem). Both selected dates are included. Historical reports use cash-outs and completed tournaments recorded within the selected dates. Chips shown are the current balance."), range && /*#__PURE__*/React.createElement("div", {
      className: "st-actions"
    }, /*#__PURE__*/React.createElement("strong", null, "Date range \xB7 Read only \xB7 ", rangeDates(range)), /*#__PURE__*/React.createElement("button", {
      disabled: busy,
      onClick: onCurrent
    }, "Back to current cycle")));
  }
  function previousCycle(data) {
    const current = (data.cycles || []).find(c => c.id === data.currentCycleId);
    return (data.cycles || []).filter(c => c.id !== data.currentCycleId && ['closed', 'locked'].includes(c.status) && (!current || c.number < current.number)).sort((a, b) => b.number - a.number)[0] || null;
  }
  function CyclePicker({
    data,
    cycleId,
    setCycleId
  }) {
    const previous = previousCycle(data),
      selected = cycleId || data.currentCycleId;
    return /*#__PURE__*/React.createElement("div", {
      className: "st-cycle-picker"
    }, /*#__PURE__*/React.createElement("div", {
      className: "st-tabs",
      "aria-label": "Cycle period"
    }, /*#__PURE__*/React.createElement("button", {
      type: "button",
      "aria-pressed": selected === data.currentCycleId,
      onClick: () => setCycleId('')
    }, "Current cycle"), /*#__PURE__*/React.createElement("button", {
      type: "button",
      disabled: !previous,
      "aria-pressed": !!previous && selected === previous.id,
      onClick: () => setCycleId(previous.id)
    }, "Previous cycle")), /*#__PURE__*/React.createElement("details", null, /*#__PURE__*/React.createElement("summary", null, "Older cycles"), /*#__PURE__*/React.createElement("label", null, "Cycle", /*#__PURE__*/React.createElement("select", {
      "aria-label": "Select cycle",
      value: selected,
      onChange: e => setCycleId(e.target.value)
    }, data.cycles.map(c => /*#__PURE__*/React.createElement("option", {
      key: c.id,
      value: c.id
    }, c.id === data.currentCycleId ? 'Current cycle' : c.id === previous?.id ? 'Previous cycle' : 'Cycle ' + c.number, " \xB7 ", date(c.startAt), " \xB7 ", status[c.status]))))));
  }
  const number = new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 2
  });
  const value = v => v == null ? '—' : typeof v === 'number' ? number.format(v) : String(v);
  function officeSheets(data, options) {
    const report = global.ClubculationWorkbook.buildReport(data, options);
    const accounts = data.legacy ? data.legacyReport.agents || [] : data.agents || [data.agent].filter(Boolean);
    const dues = new Map(accounts.map(a => [a.uid || a.agentId, a.toClub]));
    const sheets = report.sheets.filter(s => s.name !== 'By agent').map(sheet => {
      const agentSummary = sheet.name === 'Agents';
      const columns = sheet.columns.map((c, index) => ({
        ...c,
        index
      })).filter(c => !['id', 'tab'].includes(c.key));
      const idIndex = sheet.columns.findIndex(c => c.key === 'id');
      function cells(row, total = false) {
        const result = columns.map(c => row[c.index]);
        if (agentSummary) {
          const due = !total ? dues.get(row[idIndex]) : null;
          result.push(Number.isSafeInteger(due) ? due / 100 : null);
        }
        return result;
      }
      const visible = columns.map(({
        index,
        ...column
      }) => column);
      if (agentSummary) visible.push({
        key: 'toClub',
        label: 'Net due to club (+) / agent (−)',
        width: 31,
        money: true
      });
      return {
        ...sheet,
        columns: visible,
        rows: sheet.rows.map(row => cells(row)),
        totals: sheet.totals && cells(sheet.totals, true),
        notes: [sheet.notes[0], sheet.notes[1], options.clubName + ' · ' + sheet.notes[2], sheet.notes[3]]
      };
    });
    return {
      ...report,
      sheets
    };
  }
  function ReportTable({
    sheet
  }) {
    return /*#__PURE__*/React.createElement("table", {
      className: "cc-table"
    }, /*#__PURE__*/React.createElement("thead", null, /*#__PURE__*/React.createElement("tr", null, sheet.columns.map(c => /*#__PURE__*/React.createElement("th", {
      key: c.key,
      scope: "col"
    }, c.label)))), /*#__PURE__*/React.createElement("tbody", null, sheet.rows.map((row, i) => /*#__PURE__*/React.createElement("tr", {
      key: i
    }, row.map((v, j) => /*#__PURE__*/React.createElement("td", {
      key: j,
      dir: "auto",
      className: typeof v === 'number' ? 'cc-number' : undefined
    }, value(v)))))), sheet.totals && /*#__PURE__*/React.createElement("tfoot", null, /*#__PURE__*/React.createElement("tr", null, sheet.totals.map((v, j) => /*#__PURE__*/React.createElement("td", {
      key: j
    }, value(v))))));
  }
  function printReport(sheet) {
    // Only the selected, authorized rows enter the print document. Browser print
    // sees this document, including all pages, regardless of screen pagination.
    const page = document.createElement('iframe');
    page.className = 'cc-print-frame';
    page.title = 'CLUBCULATION print report';
    document.body.appendChild(page);
    const view = page.contentWindow,
      doc = page.contentDocument;
    const add = (parent, tag, text) => {
      const e = doc.createElement(tag);
      if (text != null) e.textContent = text;
      parent.appendChild(e);
      return e;
    };
    let fallback;
    const dispose = () => {
      clearTimeout(fallback);
      page.remove();
    };
    try {
      doc.title = 'POKERTEN · CLUBCULATION';
      doc.documentElement.lang = 'en';
      add(doc.head, 'style', '@page{size:landscape;margin:12mm}body{font:10pt system-ui,sans-serif;color:#172336}h1{font-size:18pt}p{margin:3pt 0}table{margin-top:9pt;width:100%;border-collapse:collapse;font-size:8pt}th,td{border-bottom:1px solid #bdc7d1;padding:4pt;text-align:start;overflow-wrap:anywhere}th{background:#eef1f4}thead{display:table-header-group}tr{break-inside:avoid}tfoot{display:table-row-group;font-weight:bold}');
      add(doc.body, 'h1', 'CLUBCULATION · POKERTEN');
      sheet.notes.forEach(note => add(doc.body, 'p', note));
      const table = add(doc.body, 'table'),
        head = add(add(table, 'thead'), 'tr');
      sheet.columns.forEach(c => add(head, 'th', c.label));
      const body = add(table, 'tbody');
      const row = (container, cells) => {
        const tr = add(container, 'tr');
        cells.forEach(v => add(tr, 'td', value(v)).dir = 'auto');
      };
      sheet.rows.forEach(cells => row(body, cells));
      if (sheet.totals) row(add(table, 'tfoot'), sheet.totals);
      view.addEventListener('afterprint', dispose, {
        once: true
      });
      fallback = setTimeout(dispose, 300000);
      view.focus();
      view.print();
    } catch (error) {
      dispose();
      throw error;
    }
  }
  function searchReport(sheet, term, column) {
    if (!term) return sheet;
    return {
      ...sheet,
      rows: sheet.rows.filter(row => String(row[column] ?? '').toLocaleLowerCase().includes(term)),
      totals: null,
      notes: [...sheet.notes.slice(0, 3), sheet.notes[3] + ' Filtered rows only.']
    };
  }
  function ReportView({
    data,
    clubId,
    clubName,
    userId
  }) {
    const [selection, setSelection] = useState('Players'),
      [query, setQuery] = useState(''),
      [page, setPage] = useState(0),
      [notice, setNotice] = useState('');
    const report = useMemo(() => officeSheets(data, {
      clubId,
      clubName,
      userId
    }), [data, clubId, clubName, userId]);
    const base = report.sheets.find(s => s.name === selection) || report.sheets.find(s => s.name === 'Players');
    const term = query.trim().toLocaleLowerCase();
    const searchCol = base.columns.findIndex(c => c.key === (base.name === 'Agents' ? 'agent' : 'name'));
    const sheet = useMemo(() => searchReport(base, term, searchCol), [base, term, searchCol]);
    const pages = Math.max(1, Math.ceil(sheet.rows.length / 25)),
      shownPage = Math.min(page, pages - 1);
    const preview = {
      ...sheet,
      rows: sheet.rows.slice(shownPage * 25, (shownPage + 1) * 25),
      totals: shownPage === pages - 1 ? sheet.totals : null
    };
    const select = s => {
      setSelection(s);
      setQuery('');
      setPage(0);
      setNotice('');
    };
    function output(kind) {
      setNotice('');
      try {
        if (kind === 'print') {
          printReport(sheet);
          return;
        }
        const excel = officeSheets(data, {
          clubId,
          clubName,
          userId,
          omitZeroResults: true
        });
        const selected = excel.sheets.find(s => s.name === base.name);
        const result = selected && searchReport(selected, term, searchCol);
        if (!result || !result.rows.length) {
          setNotice('No results to export.');
          return;
        }
        const name = report.filename.replace('pokerten-agents-', 'POKERTEN-CLUBCULATION-').replace('.xlsx', '-' + sheet.name.replace(/[^a-z0-9_-]/gi, '_') + '.xlsx');
        global.ClubculationWorkbook.downloadReport({
          filename: name,
          sheets: [result]
        });
      } catch {
        setNotice(kind === 'print' ? 'Printing could not open. Try your web browser.' : 'The Excel file could not be downloaded. Please try again.');
      }
    }
    return /*#__PURE__*/React.createElement("section", {
      className: "cc-panel",
      "aria-label": "Clubculation report"
    }, /*#__PURE__*/React.createElement("div", {
      className: "cc-tools"
    }, /*#__PURE__*/React.createElement("label", null, "Report", /*#__PURE__*/React.createElement("select", {
      value: base.name,
      onChange: e => select(e.target.value)
    }, report.sheets.map(s => /*#__PURE__*/React.createElement("option", {
      key: s.name,
      value: s.name
    }, s.name === 'Agents' ? 'Agent summary' : s.name === 'Players' ? 'Player totals' : s.notes[0].replace(/^POKERTEN — /, ''))))), /*#__PURE__*/React.createElement("label", null, base.name === 'Agents' ? 'Search agents' : 'Search players', /*#__PURE__*/React.createElement("input", {
      type: "search",
      value: query,
      onChange: e => {
        setQuery(e.target.value);
        setPage(0);
      }
    })), /*#__PURE__*/React.createElement("button", {
      type: "button",
      onClick: () => output('excel')
    }, "Export Excel"), /*#__PURE__*/React.createElement("button", {
      type: "button",
      onClick: () => output('print')
    }, "Print report")), global.__POKERTEN_NATIVE__ && /*#__PURE__*/React.createElement("a", {
      className: "cc-browser",
      href: "https://pokerten.com/backoffice.html",
      target: "_blank",
      rel: "noopener noreferrer"
    }, "Open in browser to print or save files"), notice && /*#__PURE__*/React.createElement("p", {
      role: "alert"
    }, notice), /*#__PURE__*/React.createElement("h2", null, base.notes[0].replace(/^POKERTEN — /, '')), /*#__PURE__*/React.createElement("p", {
      className: "cc-muted"
    }, base.notes[1], " \xB7 ", sheet.rows.length, " rows"), sheet.rows.length ? /*#__PURE__*/React.createElement("div", {
      className: "cc-scroll"
    }, /*#__PURE__*/React.createElement(ReportTable, {
      sheet: preview
    })) : /*#__PURE__*/React.createElement("p", {
      role: "status"
    }, "No matching records."), pages > 1 && /*#__PURE__*/React.createElement("div", {
      className: "cc-pager"
    }, /*#__PURE__*/React.createElement("button", {
      disabled: !shownPage,
      onClick: () => setPage(shownPage - 1)
    }, "Previous"), /*#__PURE__*/React.createElement("span", null, shownPage + 1, " / ", pages), /*#__PURE__*/React.createElement("button", {
      disabled: shownPage >= pages - 1,
      onClick: () => setPage(shownPage + 1)
    }, "Next")));
  }
  function Office({
    user,
    clubId,
    clubName,
    call,
    onBack
  }) {
    const [cycle, setCycle] = useState(''),
      [range, setRange] = useState(null),
      [attempt, setAttempt] = useState(0),
      [state, setState] = useState(null);
    const scope = JSON.stringify([clubId, user.uid, user.role, cycle, range, attempt]);
    const fresh = state?.scope === scope ? state : null;
    useEffect(() => {
      let alive = true,
        seq = 0;
      const load = async () => {
        const id = ++seq;
        try {
          const request = call('pkSettlementReport', {
            clubId,
            ...(range || (cycle ? {
              cycleId: cycle
            } : {}))
          });
          const d = await (global.PokerAuthUI?.withTimeout ? global.PokerAuthUI.withTimeout(request, 30000) : request);
          if (!alive || id !== seq) return;
          if (!['owner', 'agent'].includes(d.role)) {
            setState({
              scope,
              error: 'Club manager or agent access is required.'
            });
          } else if (range && (d.dateRange?.fromAt !== range.fromAt || d.dateRange?.toAt !== range.toAt || !d.readOnly)) {
            setState({
              scope,
              error: 'The selected period could not be verified.'
            });
          } else if (cycle && d.cycle?.id !== cycle) {
            setState({
              scope,
              error: 'The selected cycle could not be verified.'
            });
          } else {
            setState({
              scope,
              data: d
            });
          }
        } catch (e) {
          if (!alive || id !== seq) return;
          const code = String(e?.code || '').split('/').pop();
          const error = code === 'permission-denied' ? 'Club manager or agent access is required.' : code === 'unauthenticated' ? 'Sign in to view this club report.' : 'Unable to load this club report. Please try again.';
          setState({
            scope,
            error
          });
        }
      };
      const wake = () => {
        if (!document.hidden) load();
      };
      load();
      const timer = setInterval(wake, 60000);
      global.addEventListener('pk-club-changed', wake);
      document.addEventListener('visibilitychange', wake);
      return () => {
        alive = false;
        clearInterval(timer);
        global.removeEventListener('pk-club-changed', wake);
        document.removeEventListener('visibilitychange', wake);
      };
    }, [scope, call]);
    const d = fresh?.data,
      reset = () => {
        setCycle('');
        setRange(null);
      };
    return /*#__PURE__*/React.createElement("main", {
      className: "cc-office settlement-app",
      dir: "ltr"
    }, /*#__PURE__*/React.createElement("header", {
      className: "cc-head"
    }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("p", null, "POKERTEN \xB7 ", clubName || clubId), /*#__PURE__*/React.createElement("h1", null, "CLUBCULATION"), d && /*#__PURE__*/React.createElement("p", null, d.role === 'agent' ? 'Agent reports' : 'Club management reports')), /*#__PURE__*/React.createElement("button", {
      type: "button",
      onClick: onBack
    }, "Back to management")), fresh?.error ? /*#__PURE__*/React.createElement("div", {
      className: "cc-panel",
      role: "alert"
    }, fresh.error, " ", /*#__PURE__*/React.createElement("button", {
      onClick: () => setAttempt(n => n + 1)
    }, "Retry")) : !d ? /*#__PURE__*/React.createElement("p", {
      role: "status"
    }, "Loading your club report\u2026") : /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
      className: "cc-period"
    }, !range && d.cycles?.length > 0 && /*#__PURE__*/React.createElement(CyclePicker, {
      data: d,
      cycleId: cycle,
      setCycleId: setCycle
    }), /*#__PURE__*/React.createElement(ReportDates, {
      data: d,
      range: range,
      onRange: x => {
        setRange(x);
        setCycle('');
      },
      onCurrent: reset,
      busy: false
    })), d.needsPeriodStart || !d.legacy && !d.active ? /*#__PURE__*/React.createElement("p", {
      role: "status"
    }, "A confirmed reporting period is required. Select a previous cycle or date range.") : /*#__PURE__*/React.createElement(ReportView, {
      data: d,
      clubId: clubId,
      clubName: clubName || clubId,
      userId: user.uid
    })), (!d || fresh?.error) && (cycle || range) && /*#__PURE__*/React.createElement("button", {
      onClick: reset
    }, "Back to current cycle"));
  }
  global.PokerClubculation = {
    Office
  };
})(window);
