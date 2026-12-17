from pathlib import Path
import sys

base=Path(__file__).resolve().parent
def src(name):
    return (base/name).read_text(encoding='utf8')
def patch(html):
    a=html.index('function pt497Control(')
    b=html.index('// Only the visual marker.',a)
    assert html.count('function pt497Control(')==1
    html=html[:a]+src('touch.js')+'\n'+html[b:]
    start=html.index('function WorldCardRoom491(')
    stop=html.index('/* Read-only shared WORLD tables v1 */',start)
    s=html[start:stop]
    def change(a,b):
        nonlocal s
        assert s.count(a)==1,a
        s=s.replace(a,b,1)
    change(' React.useEffect(()=>{choose(null);setPlaces({})},[seatId,t.handId,t.version]);',""" const dealKey=durak?null:ofcDeal505(t,seatId);
 const draftKey=dealKey||JSON.stringify([seatId,t.handId,t.version]);
 React.useLayoutEffect(()=>{choose(null);setPlaces({})},[uid,draftKey]);""")
    change('const editorKey=JSON.stringify([seatId,t.handId,t.version,turn]);','const editorKey=dealKey||JSON.stringify([seatId,t.handId,t.version,turn]);')
    change(' const editable=id=>',src('editor.js')+' const editable=id=>')
    change('  setPlaces(Object.fromEntries(next));choose(null);','  setIntent(null);setPlaces(Object.fromEntries(next));choose(null);')
    change(' const statusText=notice||',' const statusText=(!durak&&ofcStatus())||notice||')
    change("button('RESET',()=>{setPlaces({});choose(null)}","button('RESET',()=>{setIntent(null);setPlaces({});choose(null)}")
    change("button('CONFIRM '+count+'/'+t.need,()=>action('place',{placements}),!!drag||count!==t.need,true,true)","button(submitting?'CONFIRMING…':'CONFIRM '+count+'/'+t.need,confirmOFC,!!drag||!complete||expired||paused,true,true)")
    html=html[:start]+src('confirm.js')+s+html[stop:]
    start=html.index(' async function send(',html.index('function WorldPlay('))
    stop=html.index(' const [chosen,chooseGame]',start)
    s=html[start:stop]
    change('   let r;\n   try{',"""   let r;
   if(op==='table'&&extra.action==='place'&&state.table?.game==='OFC'){
    r=await submitOFC505(state.table,extra,
     ()=>seq===sequence.current&&window.fb.auth.currentUser?.uid===uid,
     ()=>Date.now()+offset.current);
   }else try{""")
    return html[:start]+s+html[stop:]
if __name__=='__main__':
    f=Path(sys.argv[1])
    f.write_bytes(patch(f.read_bytes().decode('utf8')).encode('utf8'))
