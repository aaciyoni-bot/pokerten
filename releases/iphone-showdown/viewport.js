  React.useLayoutEffect(() => {
    if (!tableElement) return;
    const room = tableElement.closest('.poker-room');
    const update = () => positionPokerCommunity(tableElement);
    let frame = 0;
    const schedule = () => {
      update();
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; update(); });
    };
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;
    observer?.observe(tableElement);
    for (const node of room.querySelectorAll('.poker-action-dock,.poker-table-tools')) observer?.observe(node);
    window.visualViewport?.addEventListener('resize', schedule);
    window.addEventListener('pageshow', schedule);
    document.addEventListener('visibilitychange', schedule);
    window.addEventListener('resize', schedule);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('resize', schedule);
      window.visualViewport?.removeEventListener('resize', schedule);
      window.removeEventListener('pageshow', schedule);
      document.removeEventListener('visibilitychange', schedule);
    };
  }, [tableElement]);
