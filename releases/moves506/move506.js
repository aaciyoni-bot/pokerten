// Own the press through release, even if a snapshot reuses the same button.
// A click synthesized after a cancelled or retargeted touch is never a move.
let ptPress506=null;
function ptReset506(){ptPress506=null}
for(const name of ['pointerdown','pointercancel','pagehide','scroll'])
 window.addEventListener(name,ptReset506,{capture:true,passive:true});
document.addEventListener('visibilitychange',ptReset506);
window.addEventListener('blur',ptReset506);
function ptMove506(activate,scope,style){
 const valid=(el,e,p)=>!!p&&p.el===el&&p.id===e.pointerId&&p.scope===scope&&
  !el.disabled&&!document.hidden&&el.isConnected&&el.contains(document.elementFromPoint(e.clientX,e.clientY));
 function cancel(e){if(ptPress506?.id===e.pointerId)ptReset506()}
 return {
  style:{touchAction:'none',...style},
  onPointerDown(e){
   const el=e.currentTarget;
   if(!e.isPrimary||e.button!==0||el.disabled||document.hidden)return;
   ptPress506={el,scope,id:e.pointerId};
   try{el.setPointerCapture(e.pointerId)}catch{}
  },
  onPointerMove(e){
   if(ptPress506?.id===e.pointerId&&!valid(e.currentTarget,e,ptPress506))cancel(e);
  },
  onPointerCancel:cancel,onLostPointerCapture:cancel,
  onPointerUp(e){
   const ok=valid(e.currentTarget,e,ptPress506);
   cancel(e);
   e.preventDefault();
   if(ok)activate();
  },
  onClick(e){
   // Keyboard, accessibility activation and browsers without Pointer Events.
   if(window.PointerEvent&&(e.detail>0||e.nativeEvent.pointerType==='touch')){
    e.preventDefault();e.stopPropagation();return;
   }
   if(!e.currentTarget.disabled&&!document.hidden)activate();
  }
 };
}

// Register before the app's window-level router. At the window target a later
// capture listener cannot reliably undo a route change on all WebViews.
let ptModalBack506=null;
window.addEventListener('popstate',e=>{
 const handle=ptModalBack506;
 if(!handle)return;
 ptModalBack506=null;
 e.stopImmediatePropagation();
 handle();
},true);
function ptPopViewer506(){
 const discard=()=>{};
 ptModalBack506=discard;
 setTimeout(()=>{if(ptModalBack506===discard)ptModalBack506=null},600);
 history.back();
}
