"""Wire privileged character controls into regular private club poker in Web 521 / Android .57."""
from pathlib import Path

HERE = Path(__file__).resolve().parent
BINDINGS = r"""
function characterGame522(s={}) {
  if(s.spinMode||s.demoOnly)return null;
  if(s.isDealerChoice)return 'DC';
  const gt=s.baseGameType||'NLH';
  if(gt==='NLH'||gt==='Pineapple')return gt;
  const match=/^Omaha ?([4567])$/.exec(gt);
  return match?(s.omahaPotLimit===false&&match[1]!=='7'?'NLO':'PLO')+match[1]:null;
}
function useCharacterChoice522(user,settings,count,disabled,context,table=null){
  const clubId=CLUB_ID, game=characterGame522(settings);
  const canSelect=()=>clubId===CLUB_ID && pt516ManageSeats(user) && !!game &&
    Number.isInteger(count)&&count>0&&count<=9 &&
    (!table||(table.type==='poker' && (table.clubId||'main')===clubId &&
     table.authorityVersion===2 && settings.serverEngine===true &&
     !table.unionId&&!table.cardGameVersion&&!table.tournamentId&&!table.tournament&&
     !table.closeRequested&&!table.archived));
  const allowed=canSelect();
  const scope=allowed?JSON.stringify([user.uid,clubId,game,context,table?.docId||table?.id,count]):null;
  const [choice,choose]=React.useState(null);
  React.useLayoutEffect(()=>{choose(null)},[scope]);
  const selected=allowed&&choice?.scope===scope?choice.names:[];
  const occupied=Object.values(table?.players||{}).map(p=>p?.name||p?.username).filter(Boolean);
  const onSelect=names=>{
    if(disabled||!canSelect()||!Array.isArray(names)||names.length>count||new Set(names).size!==names.length||
       names.some(n=>typeof n!=='string'||!n))return;
    choose({scope,names:[...names]});
  };
  return {
    picker:allowed&&React.createElement(CharacterPicker522,{key:scope,user,clubId,game,count,selected,onSelect,disabled,occupied}),
    clear:()=>choose(null),
    payload(){
      if(!selected.length)return {};
      if(!canSelect()||selected.length>count||disabled)throw Error('Reopen the table and select the characters again.');
      return {characterNames:[...selected],characterGame:game};
    }
  };
}
"""

def patch(html: str) -> str:
    def once(old, new):
        nonlocal html
        if old==new or html.count(old)!=1:
            raise ValueError(f'Unexpected club character anchor ({html.count(old)} matches): {old[:80]!r}')
        html=html.replace(old,new,1)

    if 'function characterGame522(' in html or 'function CharacterPicker522(' in html:
        raise ValueError('Character selections are already installed')

    # Shared buy-in form for single-seat and bulk actions, including lobby fill.
    once('function BotBuyInDialog({settings,count,fill,onClose,onConfirm}){',
         """function BotBuyInDialog({settings,count,fill,onClose,onConfirm,user,table,disabled=false}){
  const choices522=useCharacterChoice522(user,settings,count,disabled,fill?'fill':'add',table);""")
    once('const valid=validBotEntry(value,settings)&&count>0;', 'const valid=!disabled&&validBotEntry(value,settings)&&count>0;')
    once("if(valid)onConfirm(Number(value));", "if(valid&&pt516ManageSeats(user))onConfirm(Number(value),choices522.payload());")
    once("h(BotBuyInField,{settings,value,onChange:setValue}),", "h(BotBuyInField,{settings,value,onChange:setValue,disabled}),\n      choices522.picker,")
    once("const fillFromLobby=async(t,amount,expectedSeats)=>{","const fillFromLobby=async(t,amount,expectedSeats,characters522={})=>{")
    once("op:'fillbots',amount,expectedSeats});", "op:'fillbots',amount,expectedSeats,...characters522});")
    once("BotBuyInDialog,{key:fillTableId,settings:", "BotBuyInDialog,{key:fillTableId,user,table:fillTable,disabled:!!fillingTables[fillTableId],settings:")
    once("onConfirm:amount=>fillFromLobby(fillTable,amount,(fillTable.settings?.maxPlayers||6)-Object.keys(fillTable.players||{}).length)",
         "onConfirm:(amount,selection)=>fillFromLobby(fillTable,amount,(fillTable.settings?.maxPlayers||6)-Object.keys(fillTable.players||{}).length,selection)")
    once("const handleAddBot = async (fill=false,amount,expectedSeats) => {","const handleAddBot = async (fill=false,amount,expectedSeats,characters522={}) => {")
    once("...(expectedSeats!==undefined?{expectedSeats}:{})});showToast(fill?", "...(expectedSeats!==undefined?{expectedSeats}:{}),...characters522});showToast(fill?")
    once("BotBuyInDialog,{settings:setts,fill:botEntry.fill,","BotBuyInDialog,{user,table:tableState,disabled:addingBots||!!tableError,settings:setts,fill:botEntry.fill,")
    once("onConfirm:amount=>handleAddBot(botEntry.fill,amount,botEntry.fill?(setts.maxPlayers||6)-Object.keys(players).length:undefined)",
         "onConfirm:(amount,selection)=>handleAddBot(botEntry.fill,amount,botEntry.fill?(setts.maxPlayers||6)-Object.keys(players).length:undefined,selection)")

    # Quick table creation, in both club settings and lobby tools.
    anchor='  const botCount = Number(seats) - Number(vacancies);'
    once(anchor,anchor+"""
  const choices522=useCharacterChoice522(user,tableMode(game),expanded?botCount:0,busy,'quick');""")
    once("}, ...(botDraft!==null?{botBuyIn:Number(botBuy)}:{}), botCount:vacancies",
         "}, ...choices522.payload(), ...(botDraft!==null?{botBuyIn:Number(botBuy)}:{}), botCount:vacancies")
    once("      setOpened(title + ' opened with '", "      choices522.clear();\n      setOpened(title + ' opened with '")
    anchor="      valid && React.createElement('p', {'aria-label':'Initial bot funding'"
    once(anchor,"      choices522.picker,\n"+anchor)
    anchor="React.createElement(BotLobbyControl, {user,clubSettings,tables,showToast}), React.createElement(QuickBotTableCreate, {user,clubSettings,showToast}),"
    once(anchor,anchor+"""
  pt516ManageSeats(user)&&React.createElement(CharacterPicker522,{key:JSON.stringify([CLUB_ID,user.uid]),user,clubId:CLUB_ID,game:'NLH',count:0,selected:[],onSelect:()=>{},disabled:false,manageOnly:true}),""")

    # Keep one-off choices outside draft settings, templates and the club's persisted favourites.
    anchor='  const s=pt516TableOptions(user,draft516);\n  const normalizeTable'
    once(anchor,"""  const s=pt516TableOptions(user,draft516);
  const maxSeats522=Math.min(Number(s.maxPlayers)||6,Math.floor(44/(s.isDealerChoice?6:(GAME_CARDS[String(s.baseGameType).replace(/^Omaha([4567])$/,'Omaha $1')]||2))));
  const count522=s.showcaseBots==='full'?maxSeats522:Math.min(maxSeats522,Number(s.showcaseBots)||0);
  const [creating522,setCreating522]=useState(false);
  const lock522=useRef(false);
  const choices522=useCharacterChoice522(user,s,count522,creating522,'create');
  const normalizeTable""")
    anchor="""const s=pt516TableOptions(user,draft516);
try{await pokerCommand('pkTableCreate',{manual:true,clubId:CLUB_ID,...(ownsMaster"""
    once(anchor,"""const s=pt516TableOptions(user,draft516);
if(lock522.current)return;
lock522.current=true;setCreating522(true);
try{await pokerCommand('pkTableCreate',{manual:true,clubId:CLUB_ID,...choices522.payload(),...(ownsMaster""")
    once("botCount:s.showcaseBots==='full'?'full':Number(s.showcaseBots)||0});onCreated();}catch(e){showToast(e.message||String(e),'error');}",
         "botCount:s.showcaseBots==='full'?'full':Number(s.showcaseBots)||0});choices522.clear();onCreated();}catch(e){showToast(e.message||String(e),'error');}finally{lock522.current=false;setCreating522(false);}")
    anchor="onChange:v=>upd('botBuyIn',v)}), React.createElement(Field,"
    once(anchor,"onChange:v=>upd('botBuyIn',v)}), choices522.picker, React.createElement(Field,")
    once("onClick: handleCreate,\n    disabled:!!s.showcaseBots", "onClick: handleCreate,\n    disabled:creating522||!!s.showcaseBots")

    # The seat-specific shortcut shares the existing live club-seat gate.
    once("botSitControl:sitSeat && React.createElement(ClubSeatPause,{",
         "botSitControl:sitSeat && React.createElement(React.Fragment,null,React.createElement(ClubSeatPause,{")
    anchor="""      tableId:tableDocId,viewerUid:user.uid,seat:sitSeat,disabled:lineupBusy||!!tableError,onChange:changeBotSit
    }),"""
    once(anchor,anchor[:-1]+""",React.createElement(FavoriteSeat522,{
      key:JSON.stringify([CLUB_ID,user.uid,tableDocId,characterGame522(setts),sitSeat.uid,sitSeat.seatIndex,sitSeat.seatStartedAt]),
      user,clubId:CLUB_ID,game:characterGame522(setts),tableId:tableDocId,seat:sitSeat
    })),""")
    marker='function BotBuyInDialog({settings,count,fill,onClose,onConfirm,user,table,disabled=false}){'
    components='\n'.join((HERE/file).read_text(encoding='utf-8') for file in ('Characters.js','FavoriteSeat.js'))
    once(marker,BINDINGS+'\n'+components+'\n'+marker)
    return html
