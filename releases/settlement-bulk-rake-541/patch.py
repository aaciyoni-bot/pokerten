from pathlib import Path
import hashlib, sys
base=Path(sys.argv[1]); dest=Path(sys.argv[2])
assert hashlib.sha256(base.read_bytes()).hexdigest() in {'456ac880ab018f00b312cab549722664d0733fdc44c549ccdff309084c6fe876','7f4a70cf4147cea78584996fa13cf6a579ad616789c79bde0f433e2a8bdfb74b'}, 'Unexpected settlement asset'
s=base.read_text()
def replace(a,b):
 global s
 assert s.count(a)==1,(a[:180],s.count(a))
 s=s.replace(a,b)
# Include actual raw rake independently from allocated share: the source data
# stays untouched, and missing values are never interpreted as zero.
replace("['originalResult', 'result', ...global.ClubculationWorkbook.gameColumns.map(c=>c.key), 'fiveOResult', 'cashRake',", "['originalResult', 'result', ...global.ClubculationWorkbook.gameColumns.map(c=>c.key), 'fiveOResult', 'rake', 'cashRake',")
replace("if(c.period&&!include(uid))continue;", "if(!include(uid))continue;")
replace("""  function extra(c,rows,split,selected){
    if(!c.owner||!c.book||selected)return null;
    const listed=new Set(rows.map(p=>p.id));
    return [...c.book.rows.values()].filter(p=>!listed.has(p.uid)).map(p=>h('tr',{key:'casino:'+p.uid},
      h('th',{scope:'row'},h('bdi',null,p.name)),h('td',{colSpan:global.ClubculationWorkbook.gameColumns.length+(split?5:3)},'—'),gameCells(c,p.uid),row(c,p.uid,true),h('td',null,c.period?fmt(p.netCents):'—'),h('td',null,'—')));
  }""", """  function extra(c,parts,split,picker){
    if(!c.owner||!c.book)return null;
    return parts.map(p=>h('tr',{key:'casino:'+p.id},
      h('th',{scope:'row'},picker(p.id,p.name),h('bdi',null,p.name)),h('td',{colSpan:global.ClubculationWorkbook.gameColumns.length+(split?5:3)},'—'),gameCells(c,p.id),row(c,p.id,true),h('td',null,c.period?fmt(c.book.rows.get(p.id).netCents):'—'),h('td',null,'—',h('small',null,'No poker rake record in this report'))));
  }""")
replace("  function agreementRate(agreement) {", """  // A separate, report-only namespace for players listed solely by Casino.
  // It cannot alter actual club membership, agent assignment, or ledger rows.
  const casinoReportAgent = 'casino-report-only';
  function casinoReportParts(casino, rows, excluded, selected, edits) {
    if(!casino.owner || !casino.book || selected) return {visible:[], excluded:[]};
    const listed=new Set([...rows,...excluded].map(p=>p.id));
    const parts=[...casino.book.rows.values()].filter(p=>!listed.has(p.uid)).map(p=>({
      id:p.uid,name:p.name,agentId:casinoReportAgent,
      record:edits.get(editKey(casinoReportAgent,p.uid))
    }));
    return {visible:parts.filter(p=>!p.record?.edit?.excluded),excluded:parts.filter(p=>p.record?.edit?.excluded)};
  }
  function exclusionEdit(part, excluded) {
    const old=part.record?.edit;
    return {cashBps:old?.cashBps??null,tournamentBps:old?.tournamentBps??null,discount:old?.discount??0,excluded};
  }
  function bulkParts(rows, extras, selected) {
    const parts=new Map();
    for(const row of rows) if(selected.has(row.id)) for(const p of row.parts||[]) parts.set(editKey(p.agentId,p.id),p);
    for(const p of extras) if(selected.has(p.id)) parts.set(editKey(p.agentId,p.id),p);
    return [...parts.values()];
  }
  function agreementRate(agreement) {""")
replace("""    async function saveRow(part, edit) {""", """    const extraParts=casinoReportParts(casino,rows,excluded,selected,edits);
    const editable=info?.canEdit===true&&!!info.period;
    const [picked,setPicked]=useState(new Set()),[bulkBusy,setBulkBusy]=useState(false),[bulkConfirm,setBulkConfirm]=useState(false),[bulkMessage,setBulkMessage]=useState('');
    const bulkLock=React.useRef(false);
    const eligible=new Set([...rows.filter(r=>r.parts?.length).map(r=>r.id),...extraParts.visible.map(p=>p.id)]);
    const selection=new Set([...picked].filter(id=>eligible.has(id)));
    const partList=bulkParts(rows,extraParts.visible,selection);
    function togglePick(id,checked) {
      if(!editable||bulkLock.current||!eligible.has(id))return;
      setBulkConfirm(false);
      setPicked(prev=>{const next=new Set(prev);if(checked)next.add(id);else next.delete(id);return next});
    }
    function picker(id,name) {
      return editable&&eligible.has(id)?React.createElement('input',{
        type:'checkbox',className:'cc-bulk-pick',checked:selection.has(id),disabled:bulkBusy||!!editing,
        'aria-label':'Select '+name+' for exclusion',onChange:e=>togglePick(id,e.target.checked)
      }):null;
    }
    async function excludePicked() {
      if(!editable||bulkLock.current||editing||!partList.length||!bulkConfirm)return;
      bulkLock.current=true;setBulkBusy(true);setBulkMessage('');setBulkConfirm(false);
      const failed=new Set();let success=0;
      try {
        for(const p of partList) {
          try {await saveRow(p,exclusionEdit(p,true),false);success++}
          catch {failed.add(p.id)}
        }
        setPicked(failed);
        setBulkMessage(failed.size?'Some rows could not be saved. '+success+' parts saved; '+failed.size+' players need review.':'Excluded '+selection.size+' players from this report. Restore them below.');
      } finally {
        bulkLock.current=false;setBulkBusy(false);
        global.dispatchEvent(new Event('pk-club-changed'));
      }
    }
    async function restoreCasino(p) {
      if(!editable||bulkLock.current||editing)return;
      bulkLock.current=true;setBulkBusy(true);setBulkMessage('');
      try {await saveRow(p,exclusionEdit(p,false),false);setBulkMessage('Player restored to this report.')}
      catch {setBulkMessage('Unable to restore this player. Refresh and retry.')}
      finally {bulkLock.current=false;setBulkBusy(false);global.dispatchEvent(new Event('pk-club-changed'))}
    }
    async function saveRow(part, edit, refresh=true) {
      if(!editable)throw Error('Only club managers may edit this report.');""")
# The sequence refreshes after the last request only.
replace("""        global.dispatchEvent(new Event('pk-club-changed'));
      } catch (e) {
        if (String(e?.code).endsWith('aborted')) global.dispatchEvent(new Event('pk-club-changed'));""", """        if(refresh)global.dispatchEvent(new Event('pk-club-changed'));
      } catch (e) {
        if (refresh&&String(e?.code).endsWith('aborted')) global.dispatchEvent(new Event('pk-club-changed'));""")
replace("""    const ignored=new Set(excluded.map(p=>p.id));
    const shown=new Set(rows.map(r=>r.id));
    let casinoNet=0;
    if(matched)for(const [uid,p] of casino.book.rows)if(shown.has(uid)||(!selected&&!ignored.has(uid)))casinoNet=addCents(casinoNet,p.netCents);""", """    const ignored=new Set([...excluded,...extraParts.excluded].map(p=>p.id));
    const shown=new Set(rows.map(r=>r.id));
    const includeCasino=uid=>shown.has(uid)||(!selected&&!ignored.has(uid));
    let casinoNet=0;
    if(casino.owner&&casino.book?.complete)for(const [uid,p] of casino.book.rows)if(includeCasino(uid))casinoNet=addCents(casinoNet,p.netCents);""")
replace("""      const overridden = row.parts?.filter(p => p.record?.edit?.[field] != null) || [];
      return overridden.map(p => (row.parts.length > 1 ? (agents.get(p.agentId) || p.agentId) + ' ' : '') + p.record.edit[field] / 100 + '%').join(', ');""", """      const parts=row.parts||[];
      const notes=parts.flatMap(p=>{
        const manual=p.record?.edit?.[field];
        if(manual!=null)return [(parts.length>1?(agents.get(p.agentId)||p.agentId)+' ':'')+manual/100+'%'];
        if(field==='cashBps'&&p.agentId==='club'&&data.role==='owner')return ['100% · Club'];
        return [];
      });
      if(field==='cashBps'&&data.role==='owner'&&parts.length) {
        if(row.rake===null)notes.push('Poker rake source incomplete');
        else if(row.rake!==row.cashRake)notes.push('Recorded cash rake '+summaryMoney(row.rake));
      }
      return [...new Set(notes)].join(' · ');""")
replace("""      value: agent,
      onChange: e => {
        setEditing(null);
        setAgent(e.target.value);""", """      value: agent,
      disabled: bulkBusy||!!editing,
      onChange: e => {
        setEditing(null);setPicked(new Set());setBulkConfirm(false);setBulkMessage('');
        setAgent(e.target.value);""")
replace("ready:hasActivity&&combinedTotal!==null&&!editing", "ready:hasActivity&&combinedTotal!==null&&!editing&&!bulkBusy")
replace("""    }, summaryDates(start, end))), /*#__PURE__*/React.createElement("div", {
      className: "cc-summary-scroll",""", """    }, summaryDates(start, end))), editable&&React.createElement('div',{className:'cc-bulk-actions'},
      React.createElement('button',{type:'button',disabled:bulkBusy||!!editing||!eligible.size,onClick:()=>{setBulkConfirm(false);setPicked(selection.size===eligible.size?new Set():new Set(eligible))}},selection.size===eligible.size&&eligible.size?'Clear selection':'Select all visible'),
      React.createElement('span',{'aria-live':'polite'},selection.size+' selected'),
      React.createElement('button',{type:'button',disabled:bulkBusy||!!editing||!selection.size,onClick:()=>{if(bulkConfirm)excludePicked();else setBulkConfirm(true)}},bulkBusy?'Saving…':bulkConfirm?'Confirm exclusion':'Exclude selected'),
      bulkConfirm&&React.createElement('button',{type:'button',onClick:()=>setBulkConfirm(false)},'Cancel'),
      bulkConfirm&&React.createElement('small',null,'Remove selected players from this period’s report and report totals only. Balances and history stay unchanged.'),
      bulkMessage&&React.createElement('small',{role:'status'},bulkMessage)),
    /*#__PURE__*/React.createElement("div", {
      className: "cc-summary-scroll",""")
replace("""      }, /*#__PURE__*/React.createElement("bdi", null, row.name), info?.canEdit && row.parts &&""", """      }, picker(row.id,row.name), /*#__PURE__*/React.createElement("bdi", null, row.name), editable && row.parts &&""")
replace("""        "aria-haspopup": "dialog",
        onClick: () => setEditing(row.parts)""", """        "aria-haspopup": "dialog",
        disabled: bulkBusy,
        onClick: () => {setBulkConfirm(false);setEditing(row.parts)}""")
replace("casinoBooks.extra(casino,matched?rows.concat(excluded):rows,split,selected)", "casinoBooks.extra(casino,extraParts.visible,split,picker)")
replace("casinoBooks.gameTotals(casino,selected,uid=>shown.has(uid)||(!selected&&!ignored.has(uid)))", "casinoBooks.gameTotals(casino,selected,includeCasino)")
replace("casinoBooks.fmt(casino.book.net):\"—\"), money(combinedNet)", "casinoBooks.fmt(casinoNet):\"—\"), money(combinedNet)")
replace("info?.canEdit && excluded.length > 0", "editable && (excluded.length+extraParts.excluded.length)>0")
replace('"Excluded players (", excluded.length, ")"','"Excluded rows (", excluded.length+extraParts.excluded.length, ")"')
replace("""      onClick: () => setEditing([p])
    }, /*#__PURE__*/React.createElement("bdi", null, p.name), " \\xB7 ", agents.get(p.agentId) || p.agentId, " \\xB7 Review"))), editing""", """      disabled:bulkBusy,
      onClick: () => setEditing([p])
    }, /*#__PURE__*/React.createElement("bdi", null, p.name), " \\xB7 ", agents.get(p.agentId) || p.agentId, " \\xB7 Review")),extraParts.excluded.map(p=>React.createElement('button',{key:editKey(p.agentId,p.id),type:'button',disabled:bulkBusy,onClick:()=>restoreCasino(p)},p.name+' · Restore to report'))), editing""")
replace("copy.querySelectorAll('button,details span')","copy.querySelectorAll('button,input,details span')")
replace("clone.querySelectorAll('button,details,small')","clone.querySelectorAll('button,input,details,small')")
# Style is injected through a scoped static React style; no other app style changes.
replace("    }, casinoBooks.controls(casino), data.canConfigureTournamentEntryShare", """    }, React.createElement('style',null,'.cc-bulk-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 0 12px;color:#174441}.cc-bulk-actions button{min-height:40px;padding:7px 12px;border-radius:8px;background:#e4f0ed;border:1px solid #8ca7a3;color:#174441;font-weight:700}.cc-bulk-actions button:disabled{opacity:.5}.cc-bulk-actions small{width:100%}.cc-bulk-pick{width:19px;height:19px;accent-color:#177870;margin-inline-end:8px;vertical-align:middle;cursor:pointer}.cc-bulk-pick:disabled{cursor:default}@media print{.cc-bulk-actions,.cc-bulk-pick{display:none!important}}'), casinoBooks.controls(casino), data.canConfigureTournamentEntryShare""")
replace("key: JSON.stringify([clubId, user.uid, d.cycle.id, d.cycle.startAt, d.dateRange?.toAt])", "key: JSON.stringify([clubId, user.uid, d.role, d.cycle.id, d.cycle.startAt, d.dateRange?.fromAt, d.dateRange?.toAt])")
dest.write_text(s)
