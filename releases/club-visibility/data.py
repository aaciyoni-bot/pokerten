"""Restrict club discovery in both RC498 mobile and browser clients."""
DIRECTORY = r"""  // Club visibility follows the signed-in player's own confirmed memberships.
  const directoryGod = isClubOversightUser(dbUser);
  React.useLayoutEffect(() => {
    const uid = dbUser?.uid;
    const fb = window.fb;
    setClubsList([]); setClubsReadyUid('');
    setMyMems([]); setMembershipsReadyUid('');
    if (!fbReady || !uid || fb.auth.currentUser?.uid !== uid) return;
    let live = true, stopAll;
    const current = () => live && fb.auth.currentUser?.uid === uid && isClubOversightUser(dbUser) === directoryGod;
    const watchers = new Map();
    const confirmed = snap => !snap.metadata?.fromCache && !snap.metadata?.hasPendingWrites;
    const publish = () => {
      if (!current()) return;
      const entries = Array.from(watchers.values());
      setClubsList(entries.map(e => e.club).filter(Boolean));
      setClubsReadyUid(entries.every(e => e.ready) ? uid : '');
    };
    const reconcile = memberships => {
      const ids = new Set(memberships.filter(m => m.status === 'approved' && !m.removedFromClub).map(m => m.clubId));
      for (const [id, entry] of watchers) {
        if (ids.has(id)) continue;
        watchers.delete(id);
        entry.stop();
      }
      for (const id of ids) {
        if (watchers.has(id)) continue;
        const entry = {club:null, ready:false};
        watchers.set(id, entry);
        const receive = doc => {
          if (!current() || watchers.get(id) !== entry || (doc && !confirmed(doc))) return;
          entry.club = doc && doc.id === id && doc.exists() ? {...doc.data(), id} : null;
          entry.ready = true;
          publish();
        };
        entry.stop = fb.onSnapshot(fb.doc(fb.db, 'clubs', id), {includeMetadataChanges:true}, receive, () => receive(null));
      }
      publish();
    };
    if (directoryGod) {
      // Only a verified server grant authorizes the oversight directory.
      stopAll = fb.onSnapshot(fb.collection(fb.db, 'clubs'), {includeMetadataChanges:true}, snap => {
        if (!current() || !confirmed(snap)) return;
        setClubsList(snap.docs.map(d => ({...d.data(), id:d.id})));
        setClubsReadyUid(uid);
      }, () => {
        if (current()) { setClubsList([]); setClubsReadyUid(uid); }
      });
    }
    const memQ = fb.query(fb.collection(fb.db, 'memberships'), fb.where('uid', '==', uid));
    const receiveMemberships = snap => {
      if (!current() || (snap && !confirmed(snap))) return;
      const mine = (snap?.docs || []).map(d => ({...d.data(), id:d.id})).filter(m =>
        m.uid === uid && typeof m.clubId === 'string' && m.clubId && !m.clubId.includes('/') &&
        m.id === uid + '_' + m.clubId);
      setMyMems(mine);
      setMembershipsReadyUid(uid);
      if (!directoryGod) reconcile(mine);
    };
    const stopMembers = fb.onSnapshot(memQ, {includeMetadataChanges:true}, receiveMemberships, () => receiveMemberships(null));
    return () => {
      live = false;
      stopMembers(); stopAll?.();
      for (const entry of watchers.values()) entry.stop();
      watchers.clear();
    };
  }, [fbReady, dbUser?.uid, directoryGod]);
"""

LOOKUP = r"""  const lookupSequence = React.useRef(0);
  React.useLayoutEffect(() => () => { lookupSequence.current++; }, [user.uid]);
  const doClubSearch = async (value = searchCode) => {
    const code = String(value).trim();
    const sequence = ++lookupSequence.current;
    setFoundClub(null);
    if (!/^[0-9]{6}$/.test(code)) return showToast("Enter a 6-digit club code", "error");
    const current = () => sequence === lookupSequence.current && window.fb.auth.currentUser?.uid === user.uid;
    if (!current()) return;
    const hit = availableClubs.find(c => {
      const member = memOf(c.id);
      return clubCode(c.id) === code && (god || (member?.status === 'approved' && !member.removedFromClub));
    });
    if (hit) {
      document.getElementById('clubCodeIn')?.blur();
      return onEnter(hit);
    }
    try {
      const result = await window.fb.fx('pkFindClubByCode', {code});
      if (!current()) return;
      const id = result?.clubId;
      if (typeof id !== 'string' || !id || id.includes('/') || clubCode(id) !== code) {
        return showToast("No club found with that code", "error");
      }
      document.getElementById('clubCodeIn')?.blur();
      setFoundClub({id, name:'Club ' + code, lookupCode:code, lookupUid:user.uid});
    } catch (_) {
      if (current()) showToast("Could not check this club code. Please try again.", "error");
    }
  };
"""

ENTRY = r"""      const mRef = window.fb.doc(window.fb.db, "memberships", `${dbUser.uid}_${club.id}`);
      const mSnap = await (window.fb.getDocFromServer || window.fb.getDoc)(mRef);
      if (window.fb.auth.currentUser?.uid !== dbUser.uid) return;
      const god = isClubOversightUser(dbUser);
      if (!god) {
        if (!mSnap.exists()) return showToast("Send a join request first", "error");
        const m = mSnap.data();
        if (mSnap.metadata?.fromCache || mSnap.metadata?.hasPendingWrites || m.uid !== dbUser.uid ||
            m.clubId !== club.id || m.status !== 'approved' || m.removedFromClub) {
          return showToast("An approved membership is required to enter this club", "info");
        }
      }
"""


WEB_RESULT = r"""desktopClubs && foundClub && foundClub.lookupUid === user.uid && foundClub.lookupCode === searchCode && (() => {
    const club = availableClubs.find(c => c.id === foundClub.id);
    const state = stateFor(foundClub.id), h = React.createElement;
    return h('section', {className:'pc-found', 'aria-label':'Club search result'},
      h('small', null, 'SEARCH RESULT'),
      h('strong', {dir:'ltr', style:{padding:'0 18px'}}, 'Club ' + foundClub.lookupCode),
      h('button', {type:'button', disabled:sending || !(state === 'join' || (state === 'member' && club)),
        onClick:() => state === 'member' ? onEnter(club) : requestJoin(foundClub)},
        {checking:'Checking membership…',member:'Enter Club',pending:'Pending Approval',blocked:'Access suspended',join:'Request to Join'}[state]))
  })(), """


def patch_data(s):
    def replace(old, new, n=1):
        nonlocal s
        if s.count(old) != n:
            raise ValueError('Unexpected RC498 anchor count for ' + old[:95])
        s = s.replace(old, new)

    start = s.index('    const unsubC = window.fb.onSnapshot(window.fb.collection(window.fb.db, "clubs"), snap => {')
    start = s.rindex('  useEffect(() => {\n', 0, start)
    end = s.index('  useEffect(() => {}, [fbReady, dbUser?.uid]);', start)
    web = 'const [confirmedMemberUid,confirmMemberUid]' in s
    directory, lookup = DIRECTORY, LOOKUP
    if web:
        directory = directory.replace("setMyMems([]); setMembershipsReadyUid('');",
            "setMyMems([]); setMembershipsReadyUid(''); confirmMemberUid('');")
        directory = directory.replace("      if (!current() || (snap && !confirmed(snap))) return;", """      if (!current()) return;
      confirmMemberUid(snap && confirmed(snap) ? uid : '');
      if (snap && !confirmed(snap)) return;""")
        lookup = lookup.replace("      return onEnter(hit);", """      if (desktopClubs) {
        return setFoundClub({id:hit.id, name:'Club ' + code, lookupCode:code, lookupUid:user.uid});
      }
      return onEnter(hit);""")
    replace(s[start:end], directory)

    start = s.index('  const doClubSearch = (value = searchCode) => {')
    end = s.index('  const [joinFor, setJoinFor]', start)
    replace(s[start:end], lookup)
    if web:
        start = s.index('desktopClubs&&foundClub&&availableClubs.some(')
        end = s.index('!desktopClubs && foundClub &&', start)
        replace(s[start:end], WEB_RESULT)
    replace("setJoinFor(null);setAgentCodeIn('');",
        "setJoinFor(null);setAgentCodeIn('');setAgentOpen(false);lookupSequence.current++;setSearchCode('');setFoundClub(null);")
    replace("""    React.createElement('strong',{dir:'auto'},clubDisplayName(c)),
    React.createElement('small',{dir:'ltr'},'ID '+clubCode(c.id)),action);""",
        """    React.createElement('strong',{dir:'ltr'},'Club ' + c.lookupCode),action);""")
    replace('      setSearchCode(v);', '      lookupSequence.current++;\n      setSearchCode(v);')
    replace('foundClub && availableClubs.some(c=>c.id===foundClub.id)', 
            'foundClub && foundClub.lookupUid === user.uid && foundClub.lookupCode === searchCode', 2)

    start = s.index('  const enterClub = async club => {')
    start = s.index('      const god = isGodUser(dbUser);', start)
    end = s.index('      setActiveClub(club);', start)
    replace(s[start:end], ENTRY)
    return s
