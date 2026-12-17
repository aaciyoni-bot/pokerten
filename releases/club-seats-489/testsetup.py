from pathlib import Path
with open('mock.js','a') as f:f.write("""
Object.assign(demoWorld.tables[0],{count:4,bots:1,phase:'flop'})
Object.assign(demoWorld.tables[2],{count:2,phase:'idle'})
""")
test="""
 if(page==='world'){
 const list=p.locator('.x-row'),first=list.first()
 if(await first.locator('.pt-lights i').count()!==6||await first.locator('[data-used=true]').count()!==4||!(await first.innerText()).includes('4/6')||await first.locator('.pt-state').innerText()!=='LIVE')throw Error('4/6 live')
 if(await list.nth(2).locator('.pt-lights i').count()!==5||await list.nth(2).locator('.pt-state').innerText()!=='Waiting')throw Error('five seats')
 if(await list.nth(1).locator('[data-used=true]').count())throw Error('empty')
 if(await list.evaluateAll(rows=>rows.some(row=>row.querySelector('.pt-lights').getBoundingClientRect().right>=row.querySelector('.x-range').getBoundingClientRect().left)))throw Error('overlap')
 await p.locator('.pt-sort select').selectOption('high')
 if(!(await first.innerText()).includes('25/50'))throw Error('sort')
 await p.locator('.pt-sort select').selectOption('default')
 const star=p.locator('.pt-star').nth(1);await star.click();await p.locator('.pt-sort select').selectOption('star');if(await p.locator('.pt-star').first().getAttribute('aria-pressed')!=='true')throw Error('star');await p.locator('.pt-sort select').selectOption('default')
 if(await p.locator('.pt-breakdown,[data-auto=true]').count())throw Error('breakdown leaked')
 await p.evaluate(()=>{let a=window.fb.auth.currentUser;a.email='demo@test.invalid';a.emailVerified=true;window.fb.viewerGrant={uid:a.uid,email:a.email,god:true,expiresAt:Date.now()+60000}})
 await p.locator('.pt-sort select').selectOption('low')
 await first.locator('.pt-breakdown').waitFor()
 if(await first.locator('[data-auto=true]').count()!==1||await first.locator('[aria-label="3 human players"]').count()!==1||await list.nth(1).locator('.pt-breakdown').count())throw Error('incorrect split')
 if(await first.evaluate(el=>el.querySelector('b').getBoundingClientRect().right>el.querySelector('.pt-breakdown').getBoundingClientRect().left))throw Error('icon overlap')
 await p.evaluate(()=>window.fb.viewerGrant.expiresAt=0)
 await p.locator('.pt-sort select').selectOption('default')
 if(await p.locator('.pt-breakdown,[data-auto=true]').count())throw Error('expired permission')
 console.log('Seat split and grant tests OK',w)
 }
"""
for name in ['responsive.cjs','web.cjs']:
 f=Path(name)
 f.write_text(f.read_text().replace(' const menu=p.locator',test+' const menu=p.locator'))
f=Path('review.js')
f.write_text(f.read_text().replace('const clubs=[',"""tables[0].players.departed={uid:'departed',left:true};
tables.push({...tables[0],docId:'spin1',id:'spin1',players:{},settings:{...tables[0].settings,spinMode:true,maxPlayers:3}})
const clubs=["""))
for name in ['responsive.cjs','web.cjs']:
 f=Path(name)
 f.write_text(f.read_text().replace(" const menu=p.locator", """
 if(page==='lobby'){
 const checkSeats=async()=>{
  await p.locator('.c489').first().waitFor()
  const data=await p.locator('.tbl-row:has(.c489)').evaluateAll(rows=>rows.map(row=>{
   const rect=s=>row.querySelector(s).getBoundingClientRect(),seat=rect('.c489'),buy=rect('.tbl-buyin'),star=rect('.c489-star'),main=rect('.tbl-main')
   return [row.dataset.lobbyGame,row.querySelector('.c489 b').innerText,row.querySelectorAll('[data-seat=used]').length,row.querySelectorAll('[data-seat]').length,seat.right<=buy.left+1&&main.right<=star.left+1&&star.width>=30&&buy.width>0&&seat.height>0]
  }))
  console.log('CLUB SEATS',w,JSON.stringify(data))
  if(data.some(([g,n,u,c,ok])=>!ok||n!==u+'/'+c)||await p.locator('.tbl-god-occupancy,[data-seat=auto],.x-rewards').count())throw Error('club indicators')
 }
 await checkSeats()
 if(await p.locator('.c489 b').first().innerText()!=='4/6'||await p.locator('.tbl-spin .c489 b').innerText()!=='0/3')throw Error('occupancy')
 const stars=p.locator('.c489-star')
 await stars.nth(1).click()
 await p.locator('select[aria-label="Sort tables"]').selectOption('stars')
 if(await stars.first().getAttribute('aria-pressed')!=='true')throw Error('club favorite sort')
 await p.reload()
 await p.locator('.c489-star[aria-pressed=true]').waitFor()
 for(const key of ['DURAK','OFC','lobby']){
  await p.locator('[data-category='+key+']').click()
  await p.locator('[data-category='+key+'][aria-pressed=true]').waitFor()
  await checkSeats()
 }
 }
 const menu=p.locator"""))
