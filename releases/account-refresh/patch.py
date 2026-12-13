"""Patch the verified POKERTEN v461 HTML only. Usage: python patch.py INPUT OUTPUT"""
import argparse
import hashlib
from pathlib import Path

BASE_SHA256 = "cab350ce4184ffc049bad0a30b3b329ff748952339f96e5d41affce514ad1f55"

# Each view retains its own response/role checks, cleanup and error handling.
# A tab becoming visible is not by itself a reason to read the ledger again.
WATCHER = """function watchAccountChanges(load) {
  let live=true, pending=true, running=false;
  const flush=async()=>{
    if(!live||!pending||running||document.hidden)return;
    pending=false;running=true;
    try{await load();}finally{running=false;if(pending)queueMicrotask(flush);}
  };
  const invalidate=()=>{pending=true;queueMicrotask(flush);};
  window.addEventListener('pk-club-changed',invalidate);
  window.addEventListener('online',invalidate);
  document.addEventListener('visibilitychange',flush);
  queueMicrotask(flush);
  return ()=>{
    live=false;
    window.removeEventListener('pk-club-changed',invalidate);
    window.removeEventListener('online',invalidate);
    document.removeEventListener('visibilitychange',flush);
  };
}
"""

def patch(html: str) -> str:
    if hashlib.sha256(html.encode()).hexdigest() != BASE_SHA256:
        raise ValueError("Expected exact v461 index.html, refusing to patch a different build")

    def replace(old, new, count=1):
        nonlocal html
        if html.count(old) != count:
            raise ValueError(f"Unexpected occurrences of {old[:68]!r}")
        html = html.replace(old, new)

    own = "function OwnBalanceNumbers({user,compact=false}) {\n"
    replace(own, WATCHER + own + "  const [retry,setRetry]=useState(0);\n")
    replace("""load();const timer=setInterval(load,30000);window.addEventListener('pk-club-changed',load);
    return()=>{stopped=true;clearInterval(timer);window.removeEventListener('pk-club-changed',load);};""",
            """const stop=watchAccountChanges(load);
    return()=>{stopped=true;stop();};""", 3)

    # Avoid reusing an in-flight answer for an old wallet amount after a transfer.
    replace("accountingOnly:true},scope);if(!stopped)setLoaded(",
            "accountingOnly:true},scope+':'+user.balance);if(!stopped)setLoaded(")
    replace("accountingOnly:true,wallet:true},scope));",
            "accountingOnly:true,wallet:true},scope+':'+user.balance+':'+user.bonusOpen+':'+user.bonusTotal));")
    replace("},[scope,retry,user.balance]);", "},[scope,retry,user.balance,user.bonusOpen,user.bonusTotal]);")

    # Compact lobby contents are already inside a button that opens Wallet.
    # Don't nest another interactive element inside it.
    replace("""  },[scope,user.balance]);
  return React.createElement(AccountNumbers,{value:loaded?.scope===scope?loaded.value:null,""",
            """  },[scope,user.balance,retry]);
  const numbers=React.createElement(AccountNumbers,{value:loaded?.scope===scope?loaded.value:null,""")
    replace("""needsPeriodStart:loaded?.scope===scope&&loaded.needsPeriodStart===true});""",
            """needsPeriodStart:loaded?.scope===scope&&loaded.needsPeriodStart===true});
  return compact?numbers:React.createElement(React.Fragment,null,numbers,
    React.createElement('button',{type:'button',className:'btn-outline rounded-xl px-3 py-2 mt-2 text-sm',disabled:loading,onClick:()=>setRetry(n=>n+1)},'Refresh balance'));""")
    replace("""'Your chips in this club'),""",
            """'Your chips in this club'),
      !state.error&&h('button',{type:'button',className:'btn-outline rounded-xl px-3 py-2 mt-2 text-sm',disabled:state.loading,onClick:()=>setRetry(n=>n+1)},'Refresh balance'),""")
    # The dedicated Cashier component already has an onRefresh counter button.
    manage_heading = '"Players, top-ups, approvals and terms")), '
    replace(manage_heading, manage_heading +
            """React.createElement('button',{type:'button',className:'btn-outline rounded-xl px-3 py-2 text-sm',disabled:accountingLoading,onClick:()=>setAccountingAttempt(n=>n+1)},accountingLoading?'Refreshing…':'Refresh totals'), """)
    replace("""new Date(currentAccounting.start).toLocaleString('en-GB',{timeZone:'Asia/Jerusalem'}),' to now'""",
            """new Date(currentAccounting.start).toLocaleString('en-GB',{timeZone:'Asia/Jerusalem'}),Number.isFinite(currentAccounting.asOf)?' to '+new Date(currentAccounting.asOf).toLocaleString('en-GB',{timeZone:'Asia/Jerusalem'}):''""")
    return html

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    result = patch(args.source.read_bytes().decode())
    args.destination.write_bytes(result.encode())
