import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {getAuth,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {getFunctions,httpsCallable} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js';
const app=initializeApp({apiKey:'PLACEHOLDER_FIREBASE_WEB_API_KEY',authDomain:'pokerten.firebaseapp.com',projectId:'pokerten',storageBucket:'pokerten.firebasestorage.app',messagingSenderId:'861274065626',appId:'1:861274065626:web:512b8383ea1fae7a8c73e3'});
const auth=getAuth(app),fx=getFunctions(app,'us-central1');
// Bind this page to one identity, even if another tab switches A → B → A.
let initialUid,invalid=false;
function invalidate(){
 if(invalid)return;
 invalid=true;
 document.body.hidden=true;
 // Leave empty roots for existing error handlers until navigation completes.
 for(const root of document.querySelectorAll('#casino-lobby,#shared-app,#shared-toast'))root.replaceChildren();
 location.replace('../');
}
const ready=new Promise(resolve=>{
 onAuthStateChanged(auth,user=>{
  const uid=user?.uid||null;
  if(initialUid===undefined){initialUid=uid;resolve()}
  else if(initialUid&&initialUid!==uid)invalidate()
 });
});
function activeUser(){
 if(!initialUid||invalid)return null;
 if(auth.currentUser?.uid!==initialUid){invalidate();return null}
 return auth.currentUser
}
export async function currentUser(){await ready;return activeUser()}
function requireUser(){
 if(!activeUser())throw Object.assign(new Error('Sign in again.'),{code:'functions/unauthenticated'})
}
export async function call(name,data){
 requireUser();
 try{return (await httpsCallable(fx,name,{timeout:20000})(data)).data}
 finally{requireUser()} // Suppress stale replies, including errors, after account changes.
}
export const clubId=new URL(location.href).searchParams.get('club')||'';
