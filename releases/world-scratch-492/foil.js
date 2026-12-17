function WFoil({start,reveal}){
 const ref=React.useRef(null),last=React.useRef(null),started=React.useRef(false),finished=React.useRef(false);
 React.useLayoutEffect(()=>{
  const c=ref.current,g=c.getContext('2d',{willReadFrequently:true}),img=new Image();
  g.fillStyle='#b9b8b7';g.save();g.translate(410,282);g.rotate(-.168);g.fillRect(-221,-60,442,120);g.restore();
  img.onload=()=>{if(!c.dataset.touched)g.drawImage(img,37,455,790,518,0,0,790,518)};
  img.src=bonusImage(86);if(img.complete&&img.naturalWidth)img.onload();
  return()=>{img.onload=null}
 },[]);
 function point(e){const b=ref.current.getBoundingClientRect();return {x:(e.clientX-b.left)*790/b.width,y:(e.clientY-b.top)*518/b.height}}
 function begin(){if(!started.current){started.current=true;start()}}
 function finish(){if(!finished.current){finished.current=true;reveal()}}
 function rub(e){
  const c=ref.current;if(finished.current||!c.hasPointerCapture(e.pointerId))return;
  const g=c.getContext('2d'),{x,y}=point(e);
  c.dataset.touched='yes';g.save();
  g.translate(410,282);g.rotate(-.168);g.beginPath();g.rect(-222,-62,444,124);g.clip();g.setTransform(1,0,0,1,0,0);
  g.globalCompositeOperation='destination-out';g.lineWidth=67;g.lineCap='round';
  g.beginPath();g.moveTo(last.current?.x??x,last.current?.y??y);g.lineTo(x+.2,y+.2);g.stroke();g.restore();last.current={x,y};
  const data=g.getImageData(0,0,790,518).data;let count=0,cleared=0;
  for(let i=210;i<610;i+=8)for(let k=-43;k<=43;k+=8){
   const j=Math.round(282-(i-410)*.17+k);count++;if(data[(j*790+i)*4+3]<80)cleared++;
  }
  if(cleared/count>.48)finish()
 }
 return wH('canvas',{ref,width:790,height:518,role:'button',tabIndex:0,'aria-label':'Scratch the silver strip, or press Enter to reveal',onPointerDown:e=>{
  if(finished.current||!e.isPrimary||e.button!==0)return;
  const {x,y}=point(e);
  if(x<170||x>650||Math.abs(y-(282-(x-410)*.168))>76)return;
  e.preventDefault();begin();last.current=null;e.currentTarget.setPointerCapture(e.pointerId);rub(e)
 },onPointerMove:rub,onLostPointerCapture:()=>last.current=null,onKeyDown:e=>{
  if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();begin();finish()}
 }})
}
