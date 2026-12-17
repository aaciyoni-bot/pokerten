"""Changes common to the web and native 498 clients."""
from data import patch_data

def patch(s):
    s = patch_data(s)
    def change(a,b,n=1):
        nonlocal s
        assert s.count(a)==n, (s.count(a),a[:110])
        s=s.replace(a,b)
    # Gate the source array before rendering either picker, totals or count queries.
    a=s.index('  const god = isGodUser(user);\n  const memOf = cid =>')
    b=s.index('\n',s.index('  const memOf = cid =>',a))
    change(s[a:b],"""  const god = isClubOversightUser(user);
  const memOf = cid => directoryReady && myMems.find(m => m.uid === user.uid && !m.removedFromClub && m.clubId === cid);""")
    change('  const availableClubs = clubs.filter(c => !isArchived(c));',"""  const eligibleClubs = directoryReady ? clubs.filter(c => god || memOf(c.id)?.status === 'approved') : [];
  const availableClubs = eligibleClubs.filter(c => !isArchived(c));""")
    change('  const archivedClubs = clubs.filter(c => isArchived(c) && canArchiveClub(c));',
           '  const archivedClubs = eligibleClubs.filter(c => isArchived(c) && canArchiveClub(c));')
    a=s.index('  const pendingClubs = availableClubs.filter(')
    b=s.index('  const [searchCode, setSearchCode]',a)
    change(s[a:b],"""  const totalApproved = myClubs.reduce((sum,c) => {
    const m=memOf(c.id);
    return sum+(m?.status==='approved'?(Number(m.balance)||0):0);
  },0);
""")
    change("myMems.filter(m=>m.status==='approved').reduce((sum,m)=>sum+(Number(m.balance)||0),0)",'totalApproved',2)
    change('[...myClubs,...pendingClubs,null]','[...myClubs,null]')
    change(",...pendingClubs.map(c=>({c,kind:'pending'}))",'')
    a=s.index('React.createElement(window.PokerUnions.Discovery,')
    a=s.rindex('  })(), ',0,a)+len('  })(), ')
    b=s.index('archiveFor && React.createElement(ClubArchiveDialog,',a)
    assert b-a<300
    change(s[a:b],'')
    assert all(k not in s for k in ('pendingClubs','otherClubs','PokerUnions.Discovery'))
    if 'key:dbUser.uid,\n    myMems: myMems,' not in s:
        change('    clubs: clubsList,\n    myMems: myMems,','    clubs: clubsList,\n    key:dbUser.uid,\n    myMems: myMems,')
    # A confirmed removal also terminates an open club view. Never bounce a
    # legitimate user on the initial, possibly empty, local cache snapshot.
    a=s.index('    const unsub = window.fb.onSnapshot(window.fb.doc(window.fb.db, "memberships", `${dbUser.uid}_${activeClub.id}`), d => {')
    b=s.index('  const enterClub = async club => {',a)
    change(s[a:b],"""    const updateActive = d => {
      if(!watching || window.fb.auth.currentUser?.uid!==dbUser.uid ||
         d?.metadata?.fromCache || d?.metadata?.hasPendingWrites)return;
      const m=d?.exists()?d.data():null;
      if (!m || m.uid!==dbUser.uid || m.clubId!==activeClub.id || m.status!=='approved' || m.removedFromClub) {
        setActiveMem(null);
        if (!isClubOversightUser(dbUser)) {
          setActiveClubState(null);
          if (!['clubs','world','auth'].includes(viewRef.current)) changeView('clubs');
        }
        return;
      }
      setActiveMem({...m,id:d.id});
    };
    const unsub=window.fb.onSnapshot(window.fb.doc(window.fb.db,"memberships",`${dbUser.uid}_${activeClub.id}`),
      {includeMetadataChanges:true}, updateActive, () => updateActive(null));
    return () => {watching=false;unsub();};
  }, [fbReady, dbUser?.uid, activeClub?.id, signedInOversight]);
""")
    change('    clubName: activeClub?.name,', "    clubName: 'Club',")
    change('poker-unions.js?v=437','poker-unions.js?v=499')
    change('poker-union-tables.js?v=460','poker-union-tables.js?v=499')
    return s

def patch_union(s):
    a=s.index('  function Discovery(')
    b=s.index('  function Roster(',a)
    s=s[:a]+s[b:]
    s=s.replace('Hub,Badge,Discovery,Counts','Hub,Badge,Discovery:()=>null,Counts')
    gate='    if(!knownOwner && !club.unionBadge && !union && !permissions.manageUnion)return null;'
    assert s.count(gate)==1 and 'Discover clubs' not in s
    return s.replace(gate,"""    if(!(knownOwner || permissions.clubOwner || permissions.manageUnion ||
         permissions.masterOwner || permissions.viewClubReports))return null;""")

def patch_tables(s):
    label="(t.hostClubName||t.clubName||'Union Master')"
    assert s.count(label)==1
    return s.replace(label,"'Union Master'")
