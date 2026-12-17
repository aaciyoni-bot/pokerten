// Touch devices can omit the click directly after a card drag. Commit on
// release inside the same enabled control. A small movement within it is a tap.
function pt497Control(activate,scope){
 const inside=(el,e)=>el.contains(document.elementFromPoint(e.clientX,e.clientY));
 const valid=(el,s,e)=>s?.active&&s.id===e.pointerId&&s.scope===scope&&
  !el.disabled&&!document.hidden&&s.x===window.scrollX&&s.y===window.scrollY&&inside(el,e);
 function cancel(e){
  const s=pt497Touches.get(e.currentTarget);
  if(s&&s.id===e.pointerId)s.active=false;
 }
 return {
  style:{touchAction:'none',transform:'none'},
  onPointerDown(e){
   const el=e.currentTarget;
   if(e.pointerType!=='touch'){pt497Touches.delete(el);return}
   const s={scope,id:e.pointerId,x:window.scrollX,y:window.scrollY,active:e.isPrimary&&e.button===0&&!el.disabled};
   pt497Touches.set(el,s);
   if(s.active)try{el.setPointerCapture(e.pointerId)}catch{}
  },
  onPointerCancel:cancel,onLostPointerCapture:cancel,
  onPointerMove(e){
   const el=e.currentTarget,s=pt497Touches.get(el);
   if(s&&s.id===e.pointerId&&!valid(el,s,e))s.active=false;
  },
  onPointerUp(e){
   const el=e.currentTarget,s=pt497Touches.get(el);
   if(e.pointerType!=='touch'||!s||e.pointerId!==s.id)return;
   const ok=valid(el,s,e);
   s.active=false;
   e.preventDefault();
   if(ok)activate();
  },
  onClick(e){
   // Native click after pointerup (including cancelled touches) is not a
   // second action. Mouse, pen, keyboard and assistive activation still work.
   if(pt497Touches.has(e.currentTarget)&&(e.detail>0||e.nativeEvent.pointerType==='touch')){
    e.preventDefault();e.stopPropagation();return;
   }
   if(!e.currentTarget.disabled&&!document.hidden)activate();
  }
 };
}
