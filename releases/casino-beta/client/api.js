import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {getAuth,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {getFunctions,httpsCallable} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js';
const app=initializeApp({apiKey:'PLACEHOLDER_FIREBASE_WEB_API_KEY',authDomain:'pokerten.firebaseapp.com',projectId:'pokerten',storageBucket:'pokerten.firebasestorage.app',messagingSenderId:'861274065626',appId:'1:861274065626:web:512b8383ea1fae7a8c73e3'});
const auth=getAuth(app),fx=getFunctions(app,'us-central1');
export const currentUser=()=>new Promise(resolve=>{const unsub=onAuthStateChanged(auth,user=>{unsub();resolve(user)})});
export function call(name,data){return httpsCallable(fx,name,{timeout:20000})(data).then(r=>r.data)}
export const clubId=new URL(location.href).searchParams.get('club')||'';
