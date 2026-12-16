import base64,hashlib,re
art={}
def require(ok,msg):
    if not ok:raise ValueError(msg)
def replace(s,a,b):
    require(s.count(a)==1,'Unexpected source '+a[:45])
    return s.replace(a,b)
def patch(raw,native=False):
    s=raw.decode()
    source=re.search(r"className:'pt-club-wordmark',style:\{backgroundImage:'url\((data:image/webp;base64,([^)]+))\)'",s)
    require(source and hashlib.sha256(base64.b64decode(source[2])).hexdigest()=='89b57fff60ec11b7ef0545e12136bcaeb5c10f6d3886bc4795e8a34a16ad037f','Unexpected club brand')
    old="React.createElement('h1',{className:'pt478-wordmark'},React.createElement('img',{src:'assets/brand/login-wordmark-v336.webp',alt:'POKERTEN',width:1100,height:367,fetchPriority:'high'}))"
    new="React.createElement('h1',{className:'pt478-wordmark',style:{maxWidth:'calc(100% - 130px)'}},React.createElement('span',{role:'img','aria-label':'POKERTEN',className:'pt-club-wordmark',style:{display:'block',width:'100%',aspectRatio:'3',backgroundImage:'url("+source[1]+")',backgroundSize:'310% auto',backgroundPosition:'51% 56%',backgroundRepeat:'no-repeat',mixBlendMode:'screen',pointerEvents:'none'}}))"
    desk="""desktopClubs?React.createElement(React.Fragment,null,React.createElement("h1", {className:"blue-wordmark", 'aria-label':'POKERTEN'}, "POKER", React.createElement('span',null,'TEN'))"""
    s=replace(s,desk,desk.split(',React.createElement("h1"')[0]+","+new.replace("maxWidth:'calc(100% - 130px)'","margin:'0 auto',width:'min(220px,80%)'"))
    return replace(s,old,new).encode()
