"""Run with python -B test_patch.py /path/to/original-v461-index.html, no network or files written."""
import hashlib
from pathlib import Path
import subprocess
import sys
from patch import WATCHER, patch

source = Path(sys.argv[1]).read_bytes().decode()
html = patch(source)
assert html.count("const stop=watchAccountChanges(load);") == 3
assert html.count("setInterval(load,30000)") == 0
assert html.count("accountingOnly:true") == source.count("accountingOnly:true") == 3
assert html.count("Refresh balance") == 2
assert "Refresh totals" in html
assert "onRefresh:()=>{setDirectoryAttempt(n=>n+1);setAccountingAttempt(n=>n+1);}" in html
assert "return compact?numbers:" in html
assert "setInterval(load,15000)" in html
assert "setInterval(load,60000)" in html
for bad in (source + " ", html):
    try:
        patch(bad)
    except ValueError:
        pass
    else:
        raise AssertionError("Allowed a non-v461 source")
main = html.split('<script>\n\nconst pokerCommand=', 1)[1].split('</script>', 1)[0]
subprocess.run(["node", "--check"], input="const pokerCommand=" + main, text=True, check=True)
tests = r"""
const assert=require('node:assert/strict');
const window=new EventTarget(), document=new EventTarget();
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const change=()=>window.dispatchEvent(new Event('pk-club-changed'));
const visible=flag=>{document.hidden=!flag;document.dispatchEvent(new Event('visibilitychange'));};
(async()=>{
  let calls=0, release;
  visible(false);
  const stop=watchAccountChanges(()=>{calls++;return new Promise(r=>{release=r});});
  change(); change(); await settle(); assert.equal(calls,0);
  visible(true); await settle(); assert.equal(calls,1);
  change();change();await settle();assert.equal(calls,1);
  release();await settle();assert.equal(calls,2);
  release();await settle();
  visible(false);visible(true);await settle();assert.equal(calls,2);
  visible(false);change();change();await settle();assert.equal(calls,2);
  visible(true);await settle();assert.equal(calls,3);
  change(); stop(); release(); await settle();
  change();visible(true);window.dispatchEvent(new Event('online'));await settle();assert.equal(calls,3);
  const stopAgain=watchAccountChanges(()=>calls++);
  stopAgain();await settle();assert.equal(calls,3);
  const stopThird=watchAccountChanges(()=>calls++);
  await settle();assert.equal(calls,4);
  window.dispatchEvent(new Event('online'));await settle();assert.equal(calls,5);
  stopThird();
})().catch(e=>{console.error(e);process.exitCode=1;});
"""
subprocess.run(["node"], input=WATCHER + tests, text=True, check=True)
print("v461 SHA guard, inline JS syntax, accounting triggers, visibility, concurrency and cleanup passed:", hashlib.sha256(html.encode()).hexdigest())
