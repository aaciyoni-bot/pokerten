'use strict';

function applyPlayerName(html, version) {
  if (html.includes('assets/css/poker-player-name.css?v=')) return html;
  const field = '    "aria-label": "New display name",\n    maxLength: 20,';
  if (!html.includes(field) || !html.includes('if (nm.length < 2 || nm.length > 20)')) {
    throw Error('Player display name editor changed');
  }
  return html.replace(field, '    "aria-label": "New display name (up to 16 characters)",\n    maxLength: 16,')
    .replace('if (nm.length < 2 || nm.length > 20)', 'if (nm.length < 2 || nm.length > 16)')
    .replace('Name must be 2 to 20 characters', 'Name must be 2 to 16 characters')
    .replace('</head>', '<link rel="stylesheet" href="assets/css/poker-player-name.css?v='+version+'"></head>');
}
module.exports = {applyPlayerName};
