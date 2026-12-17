from pathlib import Path
HERE=Path(__file__).resolve().parent
def patch(s):
    a=s.index('function WorldCardRoom491(')
    b=s.index('\nfunction WorldPlay(',a)
    assert s[a:b].count('function WorldCardRoom491(')==1
    s=s[:a]+(HERE/'cards.js').read_text().strip()+'\n'+s[b:]
    start=s.index('<style id="world-games491">')
    end=s.index('</style>',start)+len('</style>')
    return s[:start]+'<style id="world-games491">'+(HERE/'cards.css').read_text()+'</style>'+s[end:]
