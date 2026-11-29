'use strict';

const logo = 'assets/brand/pokerten-launch-wordmark.png';
const signature = '<img src="' + logo + '" width="666" height="185" alt="POKERTEN" fetchpriority="high"><p>BY Orizis Technology</p>';
const style = `<style id="pokerten-launch-style">
.pokerten-launch {position:fixed;inset:0;z-index:1;display:grid;place-items:center;background:#020815;color:#e5edfa;direction:ltr;text-align:center}
.pokerten-launch .launch-brand {width:min(69vw,390px);display:grid;justify-items:center}
.pokerten-launch .launch-brand img {display:block;width:100%;height:auto}
.pokerten-launch .launch-brand p {margin:4px 0 0;color:#dbe5f2;font:500 14px/1.45 system-ui,sans-serif;letter-spacing:1px}
.pokerten-launch .launch-notice {position:absolute;inset:auto 20px max(24px,env(safe-area-inset-bottom));margin:0;color:#acbcd0;font:14px/1.5 system-ui,sans-serif}
</style>`;

function applyLaunch(html) {
  if (html.includes('id="pokerten-launch-style"')) return html;
  function once(before, after) {
    if (html.split(before).length !== 2) throw Error('Launch template changed: '+before.slice(0,45));
    html = html.replace(before, () => after);
  }
  const intro = html.match(/<!-- ═══ ORIZIS INTRO [\s\S]*?<!-- ═══ \/ORIZIS INTRO ═══ -->/);
  if (!intro) throw Error('Missing original launch sequence');
  once(intro[0], '');
  once('</head>', '<link rel="preload" as="image" href="'+logo+'">'+style+'</head>');
  once('<div id="root" class="h-full w-full"></div>', '<div id="root" class="h-full w-full"><main class="pokerten-launch" aria-label="Opening POKERTEN"><div class="launch-brand">'+signature+'</div></main></div>');
  const component = `function PokerLaunchBrand({notice}){
    return React.createElement('main',{className:'pokerten-launch','aria-label':'Opening POKERTEN'},
      React.createElement('div',{className:'launch-brand',dangerouslySetInnerHTML:{__html:${JSON.stringify(signature)}}}),
      notice && React.createElement('p',{className:'launch-notice',role:'status'},notice));
  }`;
  once('function PokerLaunch(){', component+'\nfunction PokerLaunch(){');
  const pending = html.match(/return React\.createElement\('main',\{dir:'ltr',className:'blue-launch'\}[^\n]+/);
  if (!pending) throw Error('Missing connection view');
  once(pending[0], "return React.createElement(PokerLaunchBrand,{notice:message});");
  once("useState('Connecting to the game…')","useState('')");
  const spinner = html.match(/if \(!fbReady\) return React\.createElement\("div", \{[^}]+\}, React\.createElement\("i", \{[^}]+\}\)\);/);
  if (!spinner) throw Error('Missing app initialization view');
  once(spinner[0], 'if (!fbReady) return React.createElement(PokerLaunchBrand,{});');
  const signInIcon = html.match(/^[ \t]*h\('img', \{className:'login-icon', [^\n]+\n/m);
  if (!signInIcon) throw Error('Missing legacy sign-in icon');
  once(signInIcon[0],'');
  return html;
}

module.exports={applyLaunch};
