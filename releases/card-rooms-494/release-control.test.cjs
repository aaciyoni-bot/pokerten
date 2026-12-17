const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm'), assert=require('node:assert/strict');
const el={disabled:false,contains:n=>n===el,getBoundingClientRect:()=>({left:1,top:3})};
const window={scrollX:0,scrollY:0}, document={hidden:false,elementFromPoint:()=>el};
const make=vm.runInNewContext(fs.readFileSync(path.join(__dirname,'release-control.js'),'utf8')+'\npt497Control',{window,document});
let actions=0;
const props=scope=>make(()=>actions++,scope);
const a=props('1'), b=props('2');
const p={currentTarget:el,button:0,pointerType:'touch',nativeEvent:{pointerType:'touch'},pointerId:11,clientX:66,clientY:77,isPrimary:true,detail:1,preventDefault(){},stopPropagation(){}};
function sequence(end,count,handlers=a) {
  a.onPointerDown(p);
  end();
  handlers.onPointerUp(p);
  handlers.onClick(p); // Chromium compatibility click
  handlers.onClick({...p,nativeEvent:{}}); // legacy MouseEvent click
  assert.equal(actions,count);
}
sequence(()=>{},1);
sequence(()=>a.onPointerMove({...p,clientX:79}),1);
sequence(()=>a.onPointerCancel(p),1);
sequence(()=>a.onLostPointerCapture(p),1);
sequence(()=>{},1,b); // board changed between press and release
sequence(()=>{el.disabled=true},1);
el.disabled=false;
sequence(()=>{document.hidden=true},1);
document.hidden=false;
sequence(()=>{window.scrollY++},1);
sequence(()=>{el.getBoundingClientRect=()=>({left:1,top:44})},1);
sequence(()=>{document.elementFromPoint=()=>null},1);
sequence(()=>{document.elementFromPoint=()=>({})},1);
document.elementFromPoint=()=>el;
sequence(()=>a.onPointerUp(p),2);
a.onClick({...p,detail:0,nativeEvent:{}});
assert.equal(actions,3);
a.onPointerDown({...p,pointerType:'mouse'});
a.onClick({...p,nativeEvent:{pointerType:'mouse'}});
assert.equal(actions,4);
console.log('OFC placement controls passed single activation, invalid release, cancellation and input fallback');
