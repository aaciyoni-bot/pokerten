const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm'),dir=process.argv[2]
const source=fs.readFileSync(dir+'/index.html','utf8')
new vm.Script(source.slice(source.indexOf('const pokerCommand='),source.indexOf('const root = ReactDOM.createRoot')))
const block=source.slice(source.indexOf('const EMOJI_AV_BG ='),source.indexOf('// The server\'s per-UID awards'))
const {avatarUrl,AVATAR_STYLES,EMOJI_SETS}=vm.runInNewContext(block+';({avatarUrl,AVATAR_STYLES,EMOJI_SETS})')
let all=new Set()
for (const {id} of AVATAR_STYLES) {
 const keys=EMOJI_SETS[id];console.log(id,keys.length)
 for(const k of keys){
  if(id==='av3d')continue
  const url=avatarUrl({uid:'test',avatarSeed:k,photo:''})
  assert.equal(url,avatarUrl(k));assert(fs.statSync(dir+'/'+url).size>900);all.add(url)
 }
}
assert.equal(all.size,128)
assert.equal(avatarUrl({avatarSeed:'av3d::designer'}),'assets/avatars/av-designer.webp')
assert.equal(avatarUrl({avatarSeed:'av3d::designer',photo:'upload'}),'upload')
if(process.argv[3]){
 const prev=fs.readFileSync(process.argv[3],'utf8')
 const old=vm.runInNewContext(prev.slice(prev.indexOf('const EMOJI_AV_BG ='),prev.indexOf('// The server\'s per-UID awards'))+';avatarUrl')
 for(let i=0;i<1000;i++)assert.equal(avatarUrl({uid:'p'+i}),old({uid:'p'+i}))
}
