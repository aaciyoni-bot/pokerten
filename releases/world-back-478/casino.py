from patch import read,art,replace,require
import hashlib
def generate(get):
    js=get('casino/world13.js')
    html=get('casino/world13.html')
    require(hashlib.sha256(js).hexdigest()=='84dd2726f258fec5513c757b15a4d6039a29d25e46bcd6fba76d76e4ae32105d','Unexpected casino script')
    require(hashlib.sha256(html).hexdigest()=='d0a28dd3233ac60543f9baaa05c2c580527de2a3733c02be0e9244cf70eea1a2','Unexpected casino page')
    art['casino/world14.html']=replace(html.decode(),'world13.js','world14.js').encode()
    art['casino/world14.js']=replace(js.decode(),"function returnToLobby(){","""window.ptWorldBack=()=>{
 if(openedGuide){closeGuide();return false}
 if(drawer||enlarged){drawer='';enlarged=null;render();return false}
 if(!enabled||!host())return false;
 return returnToLobby()===true
};
function returnToLobby(){""").replace('stopCues();host()?.back()','stopCues();host()?.back();return true').encode()
