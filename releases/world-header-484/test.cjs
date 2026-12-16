const {chromium}=require('playwright-core'),fs=require('fs'),assert=require('node:assert/strict');
const html=fs.readFileSync('web-index.html','utf8');
const head=html.split('</head>')[0].replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
const lobby='<div class="ww-root w13" data-layout="list"><main class="ww-home club-lobby scrollable-content aurora-bg"><div class="x-shell relative z-10"><header class="x-head"><div class="x-bar">POKERTEN</div><div class="x-card"><div class="x-user"><div><strong>Player</strong></div><button class="ww-my-clubs">MY CLUBS</button></div><div class="ww-balances"><div class="ww-gold"><strong>19,450</strong></div></div></div><div class="x-rewards"><button>Daily gift</button><button>Daily spin</button><button>Scratch &amp; Win</button></div></header><div class="x-nav"><button class="x-tab">Cash games</button><button class="x-tab">Tournaments</button><button class="x-casino"></button></div><section class="x-list"><div class="x-filter">'+['All','NLH','PLO6','PLO7','PLO4','PLO5','Pineapple','OFC','Durak'].map(t=>'<button>'+t+'</button>').join('')+'</div>'+Array(10).fill('<article><button class="x-row"><b>NLH 2/4</b><span class="x-range">100 – 400</span></button></article>').join('')+'</section></div></main></div>';
const table='<div class="poker-room h-full w-full flex flex-col bg-slate-950 font-sans overflow-hidden select-none relative is-spectating" data-desktop-client="true" data-table-finish="true" style="position:relative;height:100vh"><div class="poker-action-dock"><div class="poker-action-meta flex items-center gap-2"><div role="status" class="flex-1 text-center text-slate-400 font-bold text-xs truncate poker-showdown-summary"><span class="poker-action-recap">Player · Fold</span><br>Player wins +1<br>Won by fold</div></div></div></div>';
(async()=>{
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome'}),page=await b.newPage();
let body;
await page.route('**/*',route=>{
 const url=new URL(route.request().url()),key=url.pathname.slice(1);
 if(!key)return route.fulfill({contentType:'text/html',body:head+'</head><body class="poker-theme" style="margin:0"><div id="root"><div class="pt-theme">'+body+'</div></div></body></html>'});
 if(url.host==='example.test'&&key.endsWith('.css')&&fs.existsSync(key))return route.fulfill({path:key});
 return route.abort();
});
for(const [width,height,mobile] of [[390,844,true],[412,915,true],[1024,768,true],[900,680],[1024,768],[1366,625],[1536,730],[1920,946],[2560,1440]]){
 await page.setViewportSize({width,height});
 for(body of [lobby,table]){
 await page.goto('https://example.test/');
 const metrics=await page.evaluate(desktop=>{
 document.documentElement.classList.toggle('pt-desktop',desktop);
 const rect=s=>document.querySelector(s)?.getBoundingClientRect().toJSON();
 const geo=()=>[rect('.x-shell'),rect('article'),rect('[role=status]')];
 if(!desktop){let before=geo();document.querySelector('#pt-wide484').remove();return JSON.stringify(before)===JSON.stringify(geo())}
 if(rect('article')){
 const items=Array.from(document.querySelectorAll('article'),e=>e.getBoundingClientRect());
 const [logo,account,bonus,nav,filters]=['.x-bar','.x-card','.x-rewards','.x-nav','.x-filter'].map(rect);
 return [items.filter(a=>a.top===items[0].top).length,items[0].width,logo.right<=account.left&&account.right<=bonus.left,Math.max(logo.bottom,account.bottom,bonus.bottom)<=nav.top&&nav.bottom<=filters.top,Math.max(...Array.from(document.querySelectorAll('.x-filter button,.x-row,.x-head,.x-nav'),e=>e.getBoundingClientRect().right))]
 }
 return [rect('[role=status]').bottom,rect('.poker-action-dock').bottom,rect('[role=status]').top];
 },!mobile);
 console.log(width,height,mobile?'mobile':'desktop',JSON.stringify(metrics));
 if(mobile)assert(metrics);
 else if(body===lobby){
 const [columns,col,row,order,edge]=metrics;assert(columns===3&&row&&order&&col>260&&edge<=width+1)
 }else assert(metrics[0]<=height-6&&metrics[1]<=height-6&&metrics[2]>height*.6)
 }}
await b.close()
})().catch(e=>{console.error(e);process.exit(1)})
