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
