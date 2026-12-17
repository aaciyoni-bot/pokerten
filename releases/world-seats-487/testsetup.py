from pathlib import Path
with open('mock.js','a') as f:f.write("""
Object.assign(demoWorld.tables[0],{count:4,phase:'flop'})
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
 console.log('Seats and sort OK',w)
 }
"""
for name in ['responsive.cjs','web.cjs']:
 f=Path(name)
 f.write_text(f.read_text().replace(' const menu=p.locator',test+' const menu=p.locator'))
