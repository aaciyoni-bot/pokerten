// Mounted only by a visible desktop PokerTable. Browser pinch zoom can pan the
// visual viewport without firing a window resize or changing CSS vw / dvh.
function DesktopPokerTools({variant, stakes, chat}) {
  React.useLayoutEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    // The table menu is portalled to body. Both surfaces need the same bounds.
    const style = document.documentElement.style;
    const props = ['--pt-desk-x', '--pt-desk-y', '--pt-desk-width', '--pt-desk-height'];
    const clear = () => props.forEach(key => style.removeProperty(key));
    function fit() {
      if (!viewport.width || !viewport.height) return;
      if (viewport.scale === 1 && !viewport.offsetLeft && !viewport.offsetTop) {
        clear();
        return;
      }
      [viewport.offsetLeft, viewport.offsetTop, viewport.width, viewport.height].forEach((value,i) => {
        const px = value + 'px';
        if (style.getPropertyValue(props[i]) !== px) style.setProperty(props[i], px);
      });
    }
    fit();
    viewport.addEventListener('resize', fit);
    viewport.addEventListener('scroll', fit);
    window.addEventListener('pageshow', fit);
    return () => {
      viewport.removeEventListener('resize', fit);
      viewport.removeEventListener('scroll', fit);
      window.removeEventListener('pageshow', fit);
      clear();
    };
  }, []);

  const h = React.createElement;
  return h(React.Fragment, null,
    h('img', {className:'desktop-poker-brand', src:'assets/brand/login-wordmark-v336.webp',
      width:1100, height:367, alt:'POKERTEN', draggable:false}),
    h('div', {className:'desktop-poker-end'},
      stakes && h('span', {className:'desktop-poker-stakes', title:variant+' · '+stakes},
        h('strong', null, variant), ' · ', stakes),
      h('button', {type:'button', className:'desktop-poker-chat', title:'Table chat',
        'aria-label':'Table chat', 'aria-haspopup':'dialog', 'aria-expanded':chat.chatOpen,
        onClick:() => chat.setChatOpen(!chat.chatOpen)},
        h('i', {className:'fa-solid fa-comment-dots', 'aria-hidden':true}), 'Chat')));
}
