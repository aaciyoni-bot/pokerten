// A client-side, per-account/per-table conversation window. Never erase the
// table's shared moderation history, and never infer authority from a profile.
const tableChatWindows = new Map();
function chatWindowKey(user,gameId,tableId) {
  return 'pk.chat.session.v1:'+JSON.stringify([user?.uid,gameId,tableId]);
}
function readChatWindow(key) {
  if(tableChatWindows.has(key))return tableChatWindows.get(key);
  try { const x=localStorage.getItem(key);return x===null?null:JSON.parse(x); } catch (_) { return null; }
}
function writeChatWindow(key,cutoff) {
  tableChatWindows.set(key,cutoff);
  try { if(cutoff===null)localStorage.removeItem(key);else localStorage.setItem(key,JSON.stringify(cutoff)); } catch (_) {}
}
function endTableChat(user,gameId,tableId) {
  if(user?.uid&&tableId)writeChatWindow(chatWindowKey(user,gameId,tableId),null);
}
function useChatHistoryOwner(user) {
  const identity=window.fb?.auth?.currentUser;
  const email=identity?.email?.toLowerCase() || '';
  const verified=isGodUser(user) && identity?.emailVerified===true;
  const [match,setMatch]=useState(null);
  useEffect(()=>{
    let active=true;
    if(!verified || !email || !globalThis.crypto?.subtle)return;
    crypto.subtle.digest('SHA-256',new TextEncoder().encode(email)).then(bytes=>{
      const hash=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
      if(active)setMatch(hash==='7a31302939ef54104ffa7347179d43cde1da08e1bd3ebbced2b17ac5738cef64'?email:null);
    }).catch(()=>{});
    return()=>{active=false;};
  },[email,verified]);
  return verified && !!email && match===email;
}
function startChatWindow(previous, seated, messages) {
  if(seated && previous!==null && Number.isFinite(previous))return previous;
  // The table's server-written messages provide a high water mark without
  // relying on a device whose wall clock may be inaccurate.
  return Math.max(0,...messages.map(m=>Number(m.at)||0));
}
function useChatHistoryWindow(table,user,gameId,tableId,enabled=true) {
  const key=chatWindowKey(user,gameId,tableId), owner=useChatHistoryOwner(user);
  const seated=!!table?.players?.[user?.uid];
  const available=enabled && !!table && typeof table.players==='object';
  const scope=useRef(null);
  if(scope.current?.key!==key)scope.current={key,ready:false,seated:false,cutoff:null};
  const current=scope.current;
  const [cutoff,setCutoff]=useState(null);
  React.useLayoutEffect(()=>{
    if(!available)return;
    if(!current.ready){
      current.cutoff=startChatWindow(readChatWindow(key),seated,table.chat||[]);
      current.ready=true;
    } else if(current.seated && !seated) {
      current.cutoff=startChatWindow(null,false,table.chat||[]);
    }
    current.seated=seated;
    writeChatWindow(key,current.cutoff);
    setCutoff({key,value:current.cutoff});
  },[key,available,seated]);
  return owner ? -Infinity : cutoff?.key===key && available ? cutoff.value : Infinity;
}
