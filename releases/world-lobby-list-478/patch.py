import base64,hashlib,re
art={}
def require(ok,msg):
    if not ok:raise ValueError(msg)
def replace(s,a,b):
    require(s.count(a)==1,'Unexpected source '+a[:45])
    return s.replace(a,b)
from pathlib import Path
def read(n):return (Path(__file__).parent/n).read_text()
def patch(raw,native=False):
    s=replace(raw.decode(),'</head>','<style id="world18">'+read('list.css')+'</style></head>')
    i=s.index('function WorldGiftBurst(');j=s.index('\n}',s.index('function WorldPlay(',i))
    part=s[i:j]
    def edit(a,b):
        nonlocal part
        part=replace(part,a,b)
    edit("p.automated?p.alias+' · BOT'","p.automated?p.alias")
    edit("preview?'Demo ':'+'","preview?'Preview ':'+'")
    edit("h('span',null,'DEMO')","h('span',null,'Practice')")
    edit("localStorage.getItem('pt-world-mode')==='list')return 'list'}catch{}return 'carousel'","localStorage.getItem('pt-world-mode')==='carousel')return 'carousel'}catch{}return 'list'")
    edit("function WorldRewards477(","""const worldDisclosure='Tables may include computer-controlled players to ensure games are always available.';
 const worldTerms='POKERTEN WORLD may include computer-controlled players to maintain active tables and provide uninterrupted gameplay. All WORLD chips are virtual and have no monetary value.';
 function WorldTerms(){
  return wH('details',{className:'w18-terms'},wH('summary',null,'WORLD Terms'),wH('p',null,worldTerms))
 }
function WorldRewards477(""")
    edit("layout===k?'  ✓':'')),ready&&","layout===k?'  ✓':'')),h(WorldTerms),ready&&")
    edit("menu&&h('div',{className:'ww-menu'},btn('Back to lobby'","menu&&h('div',{className:'ww-menu w18-menu'},h('p',null,worldDisclosure),h(WorldTerms),btn('Back to lobby'")
    edit("h(WCoin,{size:24})))))","h(WCoin,{size:24}))),h('p',{className:'w18-notice',id:'world-table-notice'},worldDisclosure)))")
    edit("className:'wc-cta',disabled:busy||!!state.seat","className:'wc-cta','aria-describedby':'world-table-notice',disabled:busy||!!state.seat")
    edit("h('footer',{className:'ww-footer'}","h(WorldTerms),h('footer',{className:'ww-footer'}")
    edit("className:'xt-actions'},h('button'","className:'xt-actions'},h('p',{className:'w18-notice'},worldDisclosure),h('button'")
    edit("const rows=[...pools.values()].sort((a,b)=>a.sb-b.sb||a.game.localeCompare(b.game));","""const order=['NLH','PLO6','PLO7','PLO4','PLO5'];
  const rows=[...pools.values()].sort((a,b)=>a.sb-b.sb||order.indexOf(a.game)-order.indexOf(b.game));""")
    edit("className:'x-row','aria-expanded'","className:'x-row','data-kind':t.game,'aria-expanded'")
    edit("h('small',null,t.game==='NLH'?'No limit':'Pot limit'),","""h('span',{className:'w18-max'},h('small',null,'Max players'),fmt(t.capacity)),
    h('span',{className:'w18-limit'},t.game==='NLH'?'No limit':'Pot limit'),""")
    edit("h('span',{className:'x-chevron'},'›')","h('span',{className:'x-chevron','aria-hidden':true},'›')")
    edit("className:'ww-money ww-gold'},h(WCoin)","className:'ww-money ww-gold'},layout==='list'?h('span',{className:'w18-coin','aria-hidden':true},'W'):h(WCoin)")
    return (s[:i]+part+s[j:]).encode()
if __name__=='__main__':
    import package
    package.zip_patch(Path('prev.zip').read_bytes(),'p')
    Path('web').write_bytes(patch(Path('before').read_bytes()))
