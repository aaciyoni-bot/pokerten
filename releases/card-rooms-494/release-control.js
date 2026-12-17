// A quick tap after dropping a card can end without a compatibility click.
// Keep pointer ownership on the DOM button across React renders.
const pt497Touches = new WeakMap();
function pt497Control(activate, scope) {
  function moved(t,e) {
    return Math.hypot(e.clientX-t.x,e.clientY-t.y)>9;
  }
  function cancel(e) {
    const t=pt497Touches.get(e.currentTarget);
    if(t && e.pointerId===t.id) t.valid=false;
  }
  return {
    onPointerDown(e) {
      const el=e.currentTarget;
      if(e.pointerType!=='touch') { pt497Touches.delete(el); return; }
      const box=el.getBoundingClientRect();
      pt497Touches.set(el,{id:e.pointerId,scope,x:e.clientX,y:e.clientY,
        left:box.left,top:box.top,scrollX:window.scrollX,scrollY:window.scrollY,
        valid:e.isPrimary && e.button===0 && !el.disabled});
    },
    onPointerMove(e) {
      const t=pt497Touches.get(e.currentTarget);
      if(t && e.pointerId===t.id && moved(t,e)) t.valid=false;
    },
    onPointerCancel:cancel,
    onLostPointerCapture:cancel,
    onPointerUp(e) {
      const el=e.currentTarget,t=pt497Touches.get(el);
      if(!t || !t.valid || e.pointerId!==t.id || e.pointerType!=='touch') return;
      t.valid=false;
      if(t.scope!==scope || el.disabled || document.hidden || moved(t,e) ||
         window.scrollX!==t.scrollX || window.scrollY!==t.scrollY) return;
      const box=el.getBoundingClientRect();
      if(Math.abs(box.left-t.left)>1 || Math.abs(box.top-t.top)>1 ||
         !el.contains(document.elementFromPoint(e.clientX,e.clientY))) return;
      e.preventDefault();
      activate();
    },
    onClick(e) {
      // Ignore compatibility clicks after either a completed or a cancelled touch.
      // Mouse and pen start a fresh pointer sequence. Keyboard clicks have detail 0.
      if(e.nativeEvent.pointerType==='touch' || (e.detail>0 && pt497Touches.has(e.currentTarget))) {
        e.preventDefault(); e.stopPropagation(); return;
      }
      activate();
    }
  };
}
