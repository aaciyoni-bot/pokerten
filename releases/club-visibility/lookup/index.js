'use strict';
const {initializeApp} = require('firebase-admin/app');
const {getFirestore} = require('firebase-admin/firestore');
const {onCall,HttpsError} = require('firebase-functions/v2/https');
initializeApp();

// The historical 6-digit codes are derived from the document ID, not stored on
// the document. Only the archive flag and document ID are needed for this index.
function codeOf(id) {
  let hash=0;
  for (const ch of id) hash=(hash*31+ch.charCodeAt(0))>>>0;
  return String(100000+hash%900000);
}
let cached=null, expires=0, loading=null;
async function activeIndex(now) {
  if(cached && expires>now) return cached;
  if(!loading) {
    loading=getFirestore().collection('clubs').select('archived').get().then(snapshot=>{
      const index=new Map();
      for(const doc of snapshot.docs) {
        if(doc.get('archived')===true) continue;
        const code=codeOf(doc.id);
        // Never choose between two active clubs with the same legacy code.
        index.set(code,index.has(code)?null:doc.id);
      }
      cached=index;
      expires=now+10000;
      return index;
    }).finally(()=>{loading=null;});
  }
  return loading;
}

// Limit repeated guesses per authenticated user per warm instance.
const rate=new Map();
let clearAt=0;
exports.pkFindClubByCode=onCall({region:'us-central1',timeoutSeconds:15,maxInstances:3}, async request=>{
  const uid=request.auth?.uid;
  if(!uid) throw new HttpsError('unauthenticated','Sign in to look up a club.');
  const code=request.data?.code;
  if(typeof code!=='string'|| !/^[0-9]{6}$/.test(code) || Object.keys(request.data).length!==1)
    throw new HttpsError('invalid-argument','Enter a six-digit club code.');
  const now=Date.now();
  if(now>=clearAt){rate.clear();clearAt=now+60000;}
  const count=rate.get(uid)||0;
  if(count>=12) throw new HttpsError('resource-exhausted','Please wait before trying another club code.');
  rate.set(uid,count+1);
  const id=(await activeIndex(now)).get(code);
  if(!id) return {clubId:null};
  // Check for archival/deletion after the index was built. The existing join
  // service still enforces admission and approval. No names or balances here.
  const db=getFirestore();
  const [current]=await db.getAll(db.collection('clubs').doc(id),{fieldMask:['archived']});
  return {clubId:current.exists && current.get('archived')!==true ? id : null};
});
