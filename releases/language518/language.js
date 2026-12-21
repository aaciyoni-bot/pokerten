/* Translate interface literals at render time. Never traverse user content or the DOM. */
window.ptL518 = (() => {
  'use strict';
  const messages = __PT_MESSAGES__;
  const names = {en:'English',es:'Español',he:'עברית',ru:'Русский',ar:'العربية',fr:'Français'};
  const codes = Object.keys(names);
  const key = 'pkUiLanguage';
  let code = 'en';
  try {
    const saved = localStorage.getItem(key);
    if (codes.includes(saved)) code = saved;
  } catch {}
  const subscribers = new Set();
  function sync(){
    document.documentElement.lang = code;
    document.documentElement.dataset.ptDirection = code==='he'||code==='ar' ? 'rtl':'ltr';
  }
  sync();
  function choose(value){
    if(!codes.includes(value)||code===value) return;
    code=value;
    sync();
    try {localStorage.setItem(key,code)} catch {}
    for(const listener of subscribers) listener();
  }
  function subscribe(fn){subscribers.add(fn);return ()=>subscribers.delete(fn)}
  const current = () => code;
  function useLanguage(){return React.useSyncExternalStore(subscribe,current)}
  function t(text){
    if(code==='en'||typeof text!=='string') return text;
    const k=text.trim();
    if(!k || !Object.hasOwn(messages,k)) return text;
    const i=text.indexOf(k);
    return text.slice(0,i)+messages[k][codes.indexOf(code)-1]+text.slice(i+k.length);
  }
  function Picker({where}){
    const lang=useLanguage(), h=React.createElement;
    const compact=where==='world'||where==='clubs';
    return h('label',{className:'pt-lang pt-lang-'+where,dir:'ltr',title:t('Language')},
      h('svg',{width:18,height:18,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.7,'aria-hidden':true},
       h('circle',{cx:12,cy:12,r:10}), h('ellipse',{cx:12,cy:12,rx:4.3,ry:10}),h('path',{d:'M2 12h20M4 6.5Q12 10 20 6.5M4 17.5Q12 14 20 17.5'})),
      h('span',{'aria-hidden':true,dir:'auto'},compact?lang.toUpperCase():names[lang]),
      !compact&&h('svg',{width:12,height:12,viewBox:'0 0 12 12','aria-hidden':true},h('path',{d:'M1 4L6 9L11 4',stroke:'currentColor',strokeWidth:1.7,fill:'none'})),
      h('select',{className:'pt-lang-select','aria-label':t('Language'),value:lang,onChange:e=>choose(e.currentTarget.value)},
       codes.map(k=>h('option',{value:k,key:k,lang:k,dir:'auto'},names[k]))));
  }
  return Object.freeze({Picker,t,useLanguage,current});
})();
