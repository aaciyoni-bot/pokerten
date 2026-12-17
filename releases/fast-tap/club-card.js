      const game=t.type==='durak'?'Durak':t.type==='ofc'?'Chinese Poker':s.spinMode?(s.tableName||'Spin & Cash'):displayTableName(s,pokerLobbyGame(t));
      const sb=Number(s.blinds??s.smallBlind??s.sb);
      const bb=Number(s.bigBlind??s.bb??(2*sb));
      const cash=t.type!=='durak'&&t.type!=='ofc'&&!s.spinMode&&!t.tournamentId;
      const title=cash&&sb>0&&bb>0&&Number.isFinite(sb+bb)&&!game.includes('/')?
        game+' · '+formatShort(sb)+'/'+formatShort(bb):game;
      const me=(t.players||{})[user.uid]||{};
      return React.createElement(SeatReturnCard,{
       key:'bk'+(t.docId||t.id),id:t.docId||t.id,title,stack:me.stack,away:me.sitOut,tournament:!!t.tournamentId,
       open:()=>{if(t.type==='durak')onJoinDurak(t);else if(t.type==='ofc')onJoinOfc(t);else onJoinPoker(t)},
       leave:t.tournamentId?null:()=>leaveFromLobby(t)
      });
