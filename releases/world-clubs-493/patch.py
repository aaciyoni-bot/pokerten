from pathlib import Path
def patch(s):
    start="menu&&h('div',{className:'x-dropdown'},h(WorldTerms),ready&&(()=>{"
    end="  })())),\n  h('section',{className:'x-card'},"
    assert s.count(start)==s.count(end)==1,'expected club rows in menu'
    i=s.index(start); j=s.index(end,i)
    rows=s[i+len("menu&&h('div',{className:'x-dropdown'},h(WorldTerms),"):j]+ "  })()"
    assert "m.uid===uid&&m.status==='approved'&&!m.removedFromClub" in rows
    assert "approved.get(c.id).balance" in rows and "onClick:()=>onEnter(c)" in rows
    s=s[:i]+"menu&&h('div',{className:'x-dropdown'},h(WorldTerms))),\n  h('section',{className:'x-card'},"+s[j+len(end):]
    marker="h('strong',null,wallet?wFormat(wallet.balance+(wallet.casinoFraction||0)):'—')))),buttons,"
    assert s.count(marker)==1
    s=s.replace(marker,marker.replace(")))),buttons,", ")),\n  "+rows+")),buttons,"))
    assert s.count("className:'ww-money ww-blue'")==1
    css=Path(__file__).with_name('clubs.css').read_text()
    if '</head>' in s:
        assert s.count('</head>')==1
        s=s.replace('</head>','<style id="world-clubs493">'+css+'</style>\n</head>')
    return s
