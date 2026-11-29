const { chromium } = require('playwright');
const fs = require('fs');
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''));
(async () => {
  const b = await chromium.launch();
  // a PDF employee list, as an office might have
  const pdfPage = await b.newPage()
  await pdfPage.setContent(`<h2>Staff list - Engineering</h2><table border=1 cellpadding=6><tr><th>S.No</th><th>Employee ID</th><th>Name</th></tr>
    <tr><td>1</td><td>ENDWEMP20160</td><td>Anil</td></tr><tr><td>2</td><td>ENDWEMP20161</td><td>Lakshmi Devi</td></tr><tr><td>3</td><td>ENDWEMP20162</td><td>Suresh</td></tr></table>`)
  await pdfPage.pdf({ path: process.argv[2] + '/employees.pdf' }); await pdfPage.close()

  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 2, timezoneId: 'Asia/Kolkata', permissions: ['geolocation'], geolocation: { latitude: 17.176139, longitude: 79.214361 } });
  await require('./mocks').prepare(ctx, process.argv[2])
  await ctx.route('**/native-photo/*.jpg', route => route.fulfill({ contentType: 'image/jpeg', body: fs.readFileSync(process.argv[2] + '/native.jpg') }));
  await ctx.addInitScript(() => {
    { const o = JSON.parse(localStorage.getItem('geostampPreferences') || '{}'); if (!o.template) { o.template = 'attendance'; localStorage.setItem('geostampPreferences', JSON.stringify(o)) } }
    if (!localStorage.getItem('geoziptagEmployees')) localStorage.setItem('geoziptagEmployees', JSON.stringify({ me: 'ENDWEMP20153', list: [] }))   // the app no longer has a built-in ID: the user adds their own
    window.__saved = []; window.__export = null
    window.AndroidHost = { hasLocationAccess: () => true, exportPhoto: (a, n, d) => __saved.push(d), cameraStop() {}, cameraFocus() {}, cameraLayout() {}, cameraSet() {},
      cameraStart: (facing) => setTimeout(() => window.onNativeCamera({ ok: true, facing, width: 3024, height: 4032, zoom: 1, zoomMin: 1, zoomMax: 10, cameras: 2 }), 30),
      cameraCapture: (id) => setTimeout(() => window.onNativePhoto(id, true), 30),
      exportText: (a, n, t) => { __export = { a, n, t } } }
  });
  let p = await ctx.newPage(); p.on('pageerror', e => console.log('PAGEERROR', e.message));
  await p.goto('http://localhost:8783/index.html'); await p.waitForTimeout(8000);
  const shoot = async () => { await p.click('#shutter'); await p.waitForTimeout(3500) }
  await shoot()
  fs.writeFileSync(process.argv[2] + '/att1.jpg', Buffer.from(await p.evaluate(() => __saved.at(-1)), 'base64'))
  await shoot()
  fs.writeFileSync(process.argv[2] + '/att2.jpg', Buffer.from(await p.evaluate(() => __saved.at(-1)), 'base64'))
  const reg = () => p.evaluate(() => JSON.parse(localStorage.getItem('geoziptagAttendance') || '[]'))
  let r = await reg()
  ok('my ID by default: first photo Log in, second Log out', r.length === 2 && r[0].id === 'ENDWEMP20153' && r[0].action === 'in' && r[1].action === 'out', JSON.stringify(r.map(x => x.id + ':' + x.action)))
  ok('register row has date, time and place', /^\d\d\/\d\d\/\d{4}$/.test(r[0].date) && /^\d\d:\d\d:\d\d$/.test(r[0].clock) && r[0].place.includes('Cheruvugattu'), JSON.stringify(r[0]).slice(0, 160))
  // import CSV + PDF
  await p.click('[data-open="settings"]'); await p.waitForTimeout(400)
  await p.click('[data-open="employeesSheet"]'); await p.waitForTimeout(400)
  await p.setInputFiles('#employeeFile', process.argv[2] + '/employees.csv'); await p.waitForTimeout(800)
  ok('CSV import finds the IDs and names', (await p.textContent('#hubEmpList')).includes('ENDWEMP20154') && (await p.textContent('#hubEmpList')).includes('Ravi Kumar') && (await p.textContent('#hubEmpList')).includes('Priya'), await p.textContent('#employeeStatus'))
  await p.setInputFiles('#employeeFile', process.argv[2] + '/employees.pdf'); await p.waitForTimeout(3000)
  const list = await p.textContent('#hubEmpList')
  ok('PDF import finds the IDs and names', list.includes('ENDWEMP20161') && list.includes('Lakshmi Devi') && list.includes('ENDWEMP20162') && list.includes('Suresh'), (await p.textContent('#employeeStatus')) + ' || ' + list.replace(/\n/g, ' / '))
  await p.waitForTimeout(300)
  ok('saved as it goes (6 IDs)', (await p.evaluate(() => JSON.parse(localStorage.getItem('geoziptagEmployees')).list.length)) >= 5, '')
  await p.click('#hubClose'); await p.waitForTimeout(300)
  // pick another ID on the wheel
  await p.click('#employeeButton'); await p.waitForTimeout(600)
  const items = await p.$$eval('#singleList .single-item .sid', els => els.map(e => e.textContent))
  ok('wheel lists every employee, with no "No ID" row', !items.includes('No ID') && items.includes('ENDWEMP20161'), items.join(' '))
  await p.screenshot({ path: process.argv[2] + '/wheel.png' })
  const index = items.indexOf('ENDWEMP20161')
  await p.evaluate((i) => document.querySelectorAll('#singleList .single-item')[i].click(), index); await p.waitForTimeout(600)
  ok('rolling to an ID selects it', (await p.getAttribute('#employeeButton', 'aria-label')) === 'Employee ENDWEMP20161')
  ok('suggests Log in for them', await p.evaluate(() => document.querySelector('#singleList [aria-selected=true] .sstat').textContent === 'Log in'))
  await p.click('#groupLog [data-glog=out]'); await p.waitForTimeout(1000)
  await p.keyboard.press('Escape'); await p.waitForTimeout(400)
  await shoot()
  fs.writeFileSync(process.argv[2] + '/att3.jpg', Buffer.from(await p.evaluate(() => __saved.at(-1)), 'base64'))
  r = await reg()
  ok('their photo recorded as Log out (my choice)', r.at(-1).id === 'ENDWEMP20161' && r.at(-1).name === 'Lakshmi Devi' && r.at(-1).action === 'out', JSON.stringify(r.at(-1)).slice(0, 120))
  await p.click('[data-template="satellite"]'); await p.waitForTimeout(500)
  await shoot()
  ok('Satellite style: a photo with no employee makes no register entry', (await reg()).length === 3)
  // export
  await p.click('[data-open="settings"]'); await p.waitForTimeout(300); await p.click('[data-open="registerSheet"]'); await p.waitForTimeout(700)
  await p.screenshot({ path: process.argv[2] + '/register.png' })
  await p.click('#exportRegister'); await p.waitForTimeout(300)
  const ex = await p.evaluate(() => __export)
  ok('Export hands a CSV to the share sheet', ex && /^GeoZipTag-attendance-\d{4}-\d\d-\d\d\.csv$/.test(ex.n) && ex.t.includes('Date,Time,Employee ID,Name,Section,Sub-section,Log,Shift,Status') && ex.t.split('\r\n').length === 5, ex && ex.t.split('\r\n')[1])
  await p.close()
  p = await ctx.newPage(); await p.goto('http://localhost:8783/index.html'); await p.waitForTimeout(2000)
  ok('after reopening: my ID is selected again, register kept', (await p.getAttribute('#employeeButton', 'aria-label')) === 'Employee ENDWEMP20153' && (await reg()).length === 3)
  await b.close();
})();
