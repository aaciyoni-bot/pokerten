"""Keep both OFC countdowns and the WORLD portrait ring in sync with the serving engine."""

def apply(s: str) -> str:
    def swap(before, after):
        nonlocal s
        if s.count(before) != 1:
            raise ValueError('Unexpected card clock: ' + before[:55])
        s = s.replace(before, after, 1)

    # Leave the original WORLD absolute deadline in charge of the numeric clock.
    # Only the duration of the ring was fixed to 25 seconds.
    swap(" const remaining=Math.max(0,Math.ceil((Number(t.deadline||now)-now)/1000));",
         """ const turnSpanMs=t.game==='OFC'&&Number.isFinite(t.turnDurationMs)&&t.turnDurationMs>=60000?t.turnDurationMs:25000;
 const remaining=Math.max(0,Math.ceil((Number(t.deadline||now)-now)/1000));""")
    swap("'--turn-arc':Math.min(360,remaining*14.4)+'deg'",
         "'--turn-arc':Math.min(360,remaining*360000/turnSpanMs)+'deg'")

    # Older club deployments still enforce the original 45 seconds. Only announce
    # the additional time for a turn confirmed by the public server snapshot.
    swap("""  return{table,godView,error,busy,run,timeLeft:Math.max(0,(publicState?.type==='durak'?30:45)-Math.floor((clock-(publicState?.turnStartedAt||clock))/1000))};""",
         """  const elapsed=clock-(publicState?.turnStartedAt||clock);
  const extended=publicState?.type==='ofc'&&publicState.status==='playing'&&
    publicState.players?.[publicState.turnUid]?.flC>0&&
    Number.isFinite(publicState.turnDurationMs)&&publicState.turnDurationMs>=60000;
  const timeLeft=extended?Math.ceil((publicState.turnDurationMs-Math.max(0,elapsed))/1000):
    (publicState?.type==='durak'?30:45)-Math.floor(elapsed/1000);
  return{table,godView,error,busy,run,timeLeft:Math.max(0,timeLeft)};""")
    return s
