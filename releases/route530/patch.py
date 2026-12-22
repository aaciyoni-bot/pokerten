def apply(s):
    def once(a,b):
        nonlocal s
        assert s.count(a)==1,(a[:120],s.count(a))
        s=s.replace(a,b,1)
    once('    <script src="assets/js/poker-viewer-access.js?v=529"></script>',
         '    <script src="assets/js/poker-viewer-access.js?v=529"></script>\n    <script src="assets/js/poker-tournament-route-530.js?v=530"></script>')
    # Keep the canonical active table and resume bookmark in agreement.
    once('onTransfer:table=>{setActiveTable(table);},','onTransfer:table=>{changeView(\'poker-table\',table);},')
    once("  const [tableError, setTableError] = useState('');",
         "  const [tableError, setTableError] = useState('');\n  const [sourceGone530,setSourceGone530]=useState(false);")
    once("  const transferTableId = !headless && !payout && assignedSeat && !assignedSeat.out && assignedSeat.tableId;\n  const transferRef = useRef(onTransfer);\n  transferRef.current = onTransfer;\n  useEffect(() => {\n    if (!transferTableId || transferTableId === tableDocId) return;\n    let active = true;\n    window.fb.getDoc(window.fb.doc(window.fb.db,'tables',transferTableId)).then(snap => {\n      if (active && snap.exists() && snap.data().players?.[user.uid]) transferRef.current?.({docId:snap.id,...snap.data()});\n    }).catch(() => {});\n    return () => { active = false; };\n  }, [transferTableId, tableDocId, user.uid]);",
         """  const transferTableId = !headless && !payout && assignedSeat && !assignedSeat.out && assignedSeat.tableId;
  const transferRef = useRef(onTransfer), finishRoute530=useRef(onLeave);
  transferRef.current = onTransfer;finishRoute530.current=onLeave;
  useEffect(() => {
    const torId=tableState?.tournamentId,clubId=tableState?.clubId||CLUB_ID;
    if(headless||!torId||(!sourceGone530&&(!transferTableId||transferTableId===tableDocId)))return;
    const fb=window.fb,uid=user.uid;
    return window.PokerTournamentRoute530.watch({
      read:()=>window.PokerTournamentRoute530.resolve({torId,clubId,uid,source:tableDocId,sourceGone:sourceGone530,
        readTournament:id=>fb.getDoc(fb.doc(fb.db,'tournamentViews',id)),
        readTable:id=>fb.getDoc(fb.doc(fb.db,'tables',id)),
        listTables:(id,cid)=>fb.getDocs(fb.query(fb.collection(fb.db,'tables'),fb.where('tournamentId','==',id),fb.where('authorityVersion','==',2),fb.where('clubId','==',cid)))}),
      deliver:result=>{if(result.kind==='finished')finishRoute530.current?.();else transferRef.current?.(result.table);}
    });
  },[headless,tableState?.tournamentId,tableState?.clubId,sourceGone530,transferTableId,tableDocId,user.uid,connectionRetry]);""")
    # A confirmed deletion is a completed server-side hand boundary. Do not
    # retain an animation from the obsolete table so it can block navigation.
    # Find the existing snapshot branch by its unique deleted-table handler,
    # rather than the old renderer line that was changed by recent layouts.
    marker="if(!tableRef.current?.tournamentId){showToast('The table closed','info');onLeave();}else setTableError('Moving to your tournament table…');"
    assert s.count(marker)==1
    end=s.index(marker)
    anchor="if (d.exists()) {"
    start=s.rfind(anchor,0,end)
    assert start>=0 and end-start<4000,(start,end,s[max(0,end-2000):end])
    s=s[:start]+s[start:].replace(anchor,anchor+"\n        if(!d.metadata?.fromCache)setSourceGone530(false);",1)
    once("if(!tableRef.current?.tournamentId){showToast('The table closed','info');onLeave();}else setTableError('Moving to your tournament table…');",
         "if(!tableRef.current?.tournamentId){showToast('The table closed','info');onLeave();}else{setSourceGone530(true);setWatchedPayout(null);setTableError('Moving to your tournament table…');}")
    return s
