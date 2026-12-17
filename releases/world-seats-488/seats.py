from pathlib import Path
import json
def patch(p,web):
 f=p/'index.html'
 s=f.read_text()
 def replace(a,b):
  nonlocal s
  assert s.count(a)==1,a
  s=s.replace(a,b)
 if web:
  replace('name="app-version" content="487"','name="app-version" content="488"')
  replace('app-update.js?v=487','app-update.js?v=488')
  r=p/'assets/release.json'
  r.write_text(json.dumps({**json.loads(r.read_text()),'version':488},indent=2)+'\n')
 replace("   return h(React.Fragment,null,\n    h('span',{className:'w18-max'},h('small',null,'Seats'),","""   const showBreakdown=isGodUser(profile)&&Number.isInteger(t.bots)&&t.bots>=0&&t.bots<=n;
   return h(React.Fragment,null,
    h('span',{className:'w18-max'},h('small',null,'Seats'),""")
 replace("key:i,'data-used':i<n","key:i,'data-used':i<n,'data-auto':showBreakdown&&i<n&&i>=n-t.bots?true:undefined")
 replace("h('span',{className:'pt-state','data-state':label},h('i'),label)","""h('span',{className:'pt-state','data-state':label},
      showBreakdown&&h('span',{className:'pt-breakdown'},
       h('span',{'aria-label':(n-t.bots)+' human players'},h('i',{className:'fa-solid fa-user','aria-hidden':true}),n-t.bots),
       h('span',{'aria-label':t.bots+' computer players'},h('i',{className:'fa-solid fa-robot','aria-hidden':true}),t.bots)),
      h('i'),label)""")
 replace('</head>',"""<style>
#root .w13 .pt-state{font-size:2.8cqw;white-space:nowrap}
#root .w13 .pt-breakdown,#root .w13 .pt-breakdown span{display:flex;align-items:center;gap:.7cqw}
#root .w13 .pt-breakdown{gap:2cqw;margin-right:1cqw;color:#4aef67}
#root .w13 .pt-breakdown span+span{color:#ffdb55}
#root .w13 .pt-state .pt-breakdown i{background:none;width:auto;height:auto;box-shadow:none;font-size:3cqw}
#root .w13 .pt-lights i[data-auto=true]{background:linear-gradient(#fff8a9,#ffc434 55%,#da8f03);box-shadow:0 0 5px #efbf2388}
</style></head>""")
 f.write_text(s)
