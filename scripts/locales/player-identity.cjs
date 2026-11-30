'use strict';

function applyPlayerIdentity(html, version) {
  if (html.includes('id="pt-player-identity-styles"')) return html;
  const replace = (before, after) => {
    if (html.split(before).length !== 2) throw Error('Player identity template changed near '+before.slice(0,55));
    html = html.replace(before, () => after);
  };
  const lobby = "    h('section',{className:'reference-club-card','aria-label':'Club overview'},";
  replace(lobby, `    h('button',{type:'button',className:'pt-lobby-player',onClick:onProfile,'aria-label':'Open your profile'},
      h('img',{src:avatarUrl(user),alt:'',width:32,height:32}),
      h('strong',{dir:'auto',title:user.username},user.username||'Player')),
`+lobby);
  const clubs = '}, "Hi ", user.username, " — pick a club"), React.createElement("button", {';
  replace(clubs, `}, React.createElement('span',{className:'pt-clubs-player'},
    React.createElement('img',{src:avatarUrl(user),alt:'',width:32,height:32}),
    React.createElement('strong',{dir:'auto',title:user.username},user.username||'Player'))),
  React.createElement("button", {`);
  const button = (member, copy) => `(${member}.playerId && React.createElement('button',{type:'button',className:'pt-copy-player-id','aria-label':'Copy player ID',
    onClick:${copy}},'Copy ID'))`;
  const pending = '}, u.isGuest ? \'👤 \' + (u.playerId || \'—\') : \'ID \' + (u.playerId || \'—\')), u.agentUid';
  replace(pending, "}, u.isGuest ? '👤 ' + (u.playerId || '—') : 'ID ' + (u.playerId || '—')), "+
    button('u',"()=>copyText(u.playerId,'Player ID copied')")+", u.agentUid");
  const fileName = "mem.username,' ',h('span',{className:'text-slate-500 text-xs font-bold'},mem.playerId||'')),";
  replace(fileName,fileName+'\n          '+button('mem',`async()=>{try{await navigator.clipboard.writeText(mem.playerId);showToast('Player ID copied','success');}catch{showToast(mem.playerId,'info');}}`)+',');
  replace('</head>','<link id="pt-player-identity-styles" rel="stylesheet" href="assets/css/poker-player-identity.css?v='+version+'"></head>');
  return html;
}
module.exports={applyPlayerIdentity};
