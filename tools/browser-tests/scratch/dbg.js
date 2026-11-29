const s=require('fs').readFileSync('shifts.js','utf8').split("  // Monday 30 Nov 2026")[0]
require('fs').writeFileSync('dbg2.js', s+`
  await select('DAY'); await at(2026,10,30,9,25)
  console.log('tmpl', await p.evaluate(()=>localStorage.getItem('geostampPreferences')), await p.evaluate(()=>document.getElementById('employeeButton')?.textContent))
  await p.click('#shutter'); await sleep(3500)
  console.log(await p.evaluate(()=>localStorage.getItem('geoziptagAttendance')), errors)
  await p.screenshot({path:'dbg.png'}); await b.close() })()`)
