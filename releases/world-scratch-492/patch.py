from pathlib import Path
HERE=Path(__file__).resolve().parent
def patch(s):
 def replace(a,b):
  nonlocal s
  assert s.count(a)==1,('Unexpected document marker',a)
  s=s.replace(a,b)
 # Replace only the scratch canvas and the scratch flow inside the existing gift modal.
 i=s.index('function WFoil(');j=s.index('function WorldGiftBox(',i)
 s=s[:i]+(HERE/'foil.js').read_text()+'\n'+s[j:]
 i=s.index('function WorldBoxBonus(');j=s.index('const worldDisclosure',i)
 pre,post=s[:i],s[j:];s=s[i:j]
 replace('const lock=React.useRef(false),timer=React.useRef(),alive=React.useRef(true),box=React.useRef(null);','const lock=React.useRef(false),timer=React.useRef(),alive=React.useRef(true),box=React.useRef(null),scratchReady=React.useRef(false),scratchRevealed=React.useRef(false);')
 replace("if(scratch){step('rub');return}","if(scratch){scratchReady.current=true;step(scratchRevealed.current?'done':'rub');return}")
 replace("const label=scratch?'START SCRATCHING':'OPEN GIFT';","const label='OPEN GIFT';")
 replace("rub?'Rub the silver strip to reveal':stage==='wait'?'Checking…':", "stage==='wait'?'Checking…':scratch&&(idle||rub)?'Rub the silver strip to reveal':")
 replace("if(e.key==='Tab'){e.preventDefault();const a=box.current.querySelectorAll('button:enabled');if(a.length)a[document.activeElement===a[0]?a.length-1:0].focus()}","if(e.key==='Tab'){e.preventDefault();const a=Array.from(box.current.querySelectorAll('button:enabled,canvas[tabindex=\"0\"]'));if(a.length){const k=a.indexOf(document.activeElement);a[k<0?(e.shiftKey?a.length-1:0):(k+(e.shiftKey?-1:1)+a.length)%a.length].focus()}}")
 replace("scratch&&(rub||done)&&h('div',{className:'wb-prize','aria-hidden':!done},wFormat(reward))","scratch&&(idle||rub||stage==='wait'||done)&&h('div',{className:'wb-prize','aria-hidden':!done},reward?wFormat(reward):'')")
 replace("rub&&h(WFoil,{reveal:()=>step('done')})","scratch&&!done&&!error&&h(WFoil,{start:run,reveal:()=>{scratchRevealed.current=true;if(scratchReady.current)step('done')}})")
 replace("h('button',{type:'button',className:'wb-action',disabled:busy,onClick:idle?run:rub?()=>step('done'):hide},done?'Done':error?'Close':rub?'Reveal all':label)","(!scratch||done||error)&&h('button',{type:'button',className:'wb-action',disabled:busy,onClick:idle?run:hide},done?'Done':error?'Close':label)")
 return (pre+s+post).replace('</head>','<style id="world-scratch492">.wb-panel.scratch canvas:focus-visible{outline:2px solid #ffd46a;outline-offset:-2px}.wb-panel.scratch:is([data-stage=idle],[data-stage=wait],[data-stage=rub]) .wb-status{top:79%;height:9%;font-size:5.4cqw;font-weight:650}</style></head>',1)
