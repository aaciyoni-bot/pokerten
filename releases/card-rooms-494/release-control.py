from pathlib import Path

def patch_controls(s):
    def change(before,after):
        nonlocal s
        assert s.count(before)==1,(before,s.count(before))
        s=s.replace(before,after)

    helper=Path(__file__).with_name('release-control.js').read_text()
    change('function WorldCardRoom491(',helper+'\nfunction WorldCardRoom491(')
    change("type:'button',onClick:fn,disabled:busy||disabled},label);",
           "type:'button',...(placement?pt497Control(fn,editorKey+JSON.stringify(placements)):{onClick:fn}),disabled:busy||disabled},label);")
    change('const button=(label,fn,disabled=false,primary=false)=>',
           'const button=(label,fn,disabled=false,primary=false,placement=false)=>')
    change("!!drag||!count&&!selected),button('CONFIRM '","!!drag||!count&&!selected,false,true),button('CONFIRM '")
    change("!!drag||count!==t.need,true)","!!drag||count!==t.need,true,true)")
    scope='JSON.stringify([T.id,T.handN,T.street,T.turnUid,T.seq,stage])'
    change("onClick: () => doConfirm(user.uid, stage),",
           "...pt497Control(() => doConfirm(user.uid, stage),"+scope+"),")
    change("""disabled: !stagedCount || !!drag,
      onClick: () => {
        setStage({});
        setSelCard(null);
        setErrMsg('');
      },""",
           """disabled: !stagedCount || !!drag,
      ...pt497Control(() => {
        setStage({});
        setSelCard(null);
        setErrMsg('');
      },"""+scope+"),")
    return s
