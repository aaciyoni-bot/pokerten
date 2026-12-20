"""Show the existing owner-only casino ledger by game in Player Summary."""

DISPLAY = r"""  // The subtotal remains the only casino amount included in the combined net.
  const gameKeys=Object.keys(games);
  function headings(c){
    if(!c.owner)return null;
    return gameKeys.map(game=>h('th',{key:game,scope:'col',className:'cc-casino-game'},
      games[game],h('small',null,c.period?'Period':'All time')));
  }
  function gameCell(game,value){
    return h('td',{key:game,className:'cc-casino-game'},h('bdi',{dir:'ltr'},value));
  }
  function gameCells(c,uid){
    if(!c.owner)return null;
    const p=c.book?.rows.get(uid);
    return gameKeys.map(game=>{
      const item=p?.games.find(g=>g.game===game);
      return gameCell(game,item?fmt(item.netCents):p||c.book?.complete?'—':'…');
    });
  }
  function gameTotals(c,selected,include){
    if(!c.owner)return null;
    const ready=c.book?.complete&&(c.period||!selected);
    const totals=new Map(gameKeys.map(game=>[game,0]));
    if(ready)for(const [uid,p] of c.book.rows){
      if(c.period&&!include(uid))continue;
      for(const g of p.games)totals.set(g.game,addCents(totals.get(g.game),g.netCents));
    }
    return gameKeys.map(game=>gameCell(game,ready&&totals.get(game)!==null?fmt(totals.get(game)):'—'));
  }
"""


def apply(source: str) -> str:
    def replace(old, new):
        nonlocal source
        if source.count(old) != 1:
            raise ValueError('Unexpected casino summary source near ' + old[:45])
        source = source.replace(old, new)

    hook = '  function extra(c,rows,split,selected){'
    replace(hook, DISPLAY + hook)
    replace("h('td',{colSpan:split?7:4},'—'),row(c,p.uid,true)",
            "h('td',{colSpan:global.ClubculationWorkbook.gameColumns.length+(split?5:3)},'—'),gameCells(c,p.uid),row(c,p.uid,true)")
    replace('return {use,usePeriod,controls,row,extra,enrich,fullWorkbook,mergePage,fmt};',
            'return {use,usePeriod,controls,row,extra,enrich,fullWorkbook,mergePage,fmt,headings,gameCells,gameTotals};')
    replace('casino.owner && React.createElement("th",{scope:"col"},"CASINO",',
            'casinoBooks.headings(casino), casino.owner && React.createElement("th",{scope:"col",className:"cc-casino-cell"},"CASINO",')
    cell = 'casinoBooks.row(casino, row.id, true)'
    replace(cell, 'casinoBooks.gameCells(casino, row.id), ' + cell)
    replace('casino.owner && React.createElement("td",null,matched?summaryMoney(casinoNet)',
            'casinoBooks.gameTotals(casino,selected,uid=>shown.has(uid)||(!selected&&!ignored.has(uid))), '
            'casino.owner && React.createElement("td",{className:"cc-casino-cell"},matched?summaryMoney(casinoNet)')
    return source
