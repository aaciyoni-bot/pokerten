def patch_peek(s):
    # An opt-in cannot follow the viewer to another table, sign-in, or grant.
    # The existing server-side membership and identity checks remain mandatory.
    def one(old,new):
        nonlocal s
        assert s.count(old)==1,(old,s.count(old))
        s=s.replace(old,new)
    one('function useCardGame(tableDocId,user,showToast,onLeave,wantPeek=false){',"""function useCardPeekChoice495(tableDocId,user){
  const [choice,setChoice]=useState(null);
  const grant=isGodUser(user)?window.fb.viewerGrant:null;
  const scope=grant?JSON.stringify([tableDocId,user.uid,grant.email,grant.generation]):null;
  const enabled=!!scope && choice===scope;
  React.useLayoutEffect(()=>{if(choice && !enabled)setChoice(null);},[choice,enabled]);
  return [enabled,on=>setChoice(on?scope:null)];
}
function useCardGame(tableDocId,user,showToast,onLeave,wantPeek=false){""")
    one('const [godViewRequested,setGodView]=useState(false),[resHide,setResHide]=useState(false),[bluffMode,setBluffMode]=useState(false);',
        'const [godViewRequested,setGodView]=useCardPeekChoice495(tableDocId,user),[resHide,setResHide]=useState(false),[bluffMode,setBluffMode]=useState(false);')
    one('const [godViewRequested,setGodView] = useState(false);\n  React.useLayoutEffect(() => setGodView(false),[tableDocId,user.uid]);',
        'const [godViewRequested,setGodView] = useCardPeekChoice495(tableDocId,user);')
    one('className: "mb-2 mx-auto w-full max-w-md bg-purple-950/85 border border-purple-500/50 rounded-2xl p-2.5 backdrop-blur shadow-xl animate-fade-in"',
        'className: "pt495-next mx-auto", role: "group", "aria-label": "Your upcoming cards"')
    one('"GOD · your upcoming cards (", godFutureOfc.length, ")"','"Next"')
    css = '''
/* Keep the private forecast clear of the active deal tray and controls. */
#root .ofc-room .pt495-next{display:flex;align-items:center;justify-content:center;flex:none;border:1px solid #b897ff88;background:#081d36e8;border-radius:8px;padding:2px 4px;gap:5px;max-width:100%}
#root .ofc-room .pt495-next>div:first-child{margin:0;color:#d9c5ff}
#root .ofc-room .pt495-next i{display:none}
#root .ofc-room .pt495-next>div:last-child{flex-wrap:nowrap;gap:2px;overflow:auto;justify-content:flex-start}
#root .ofc-room .pt495-next .ofc-card{width:min(5.9vw,3.35dvh,32px)!important;height:min(8.26vw,4.69dvh,45px)!important;flex-shrink:0}
#root .ofc-room .pt495-next .ofc-card:nth-child(3n+4){margin-inline-start:3px}
#root .ofc-room[data-god-view=true] .ofc-playfield{gap:3px;padding-block:4px}
#root .ofc-room[data-god-view=true] .ofc-opponent [data-public-row]>*{width:min(6.7vw,3.1dvh,34px)!important;height:min(9.38vw,4.34dvh,48px)!important}
#root .ofc-room[data-god-view=true] .ofc-opponent>div:last-child{margin-top:2px;padding-top:1px}
#root .ofc-room[data-god-view=true] .ofc-own-board .ofc-hero-board{--slot:min(11.7vw,5.1dvh,60px)}
'''
    end=s.index('</style>',s.index('<style id="world-games491">'))
    return s[:end]+css+s[end:]
