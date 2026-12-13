import { test, expect } from './fixtures.js'
import { setSvgSource, visitAndApproveStorage } from './helpers.js'
import { readFile } from 'node:fs/promises'
import { join, basename } from 'node:path'

test.beforeEach(async ({ page }) => {
  await visitAndApproveStorage(page)
  await setSvgSource(page, `<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="500" height="300">
    <text id="sensor" x="50" y="60" font-size="22" inkscape:label='{"attr":"get","tag":"DRAFT.TEMP"}'><tspan>%5.1f</tspan></text>
    <rect id="meter" x="170" y="60" width="140" height="140" fill="#0891b2" inkscape:label='{"attr":"set","tag":"#arc","src":"DRAFT.TEMP","prompt":"0,100,75","type":"Data","align":"Right"}'/>
    <g id="passive" inkscape:label='{"attr":"set","tag":"#exec_on_update","src":"thisobj.dataset.ran=$V(\\&quot;DRAFT.TEMP\\&quot;)"}'/>
    <rect id="toggle" x="10" y="120" width="40" height="40" inkscape:label='{"attr":"script","list":[{"evt":"mouseup","param":"window.ShowHideTranslate(\\&quot;meterLabel\\&quot;,0,0);thisobj.style.fill=\\&quot;red\\&quot;;"}]}'/>
    <text id="meterLabel" x="100" y="180">Details</text>
    <g id="isolated" inkscape:label='{"attr":"set","tag":"#exec_once","src":"thisobj.dataset.access=[typeof fetch,typeof XMLHttpRequest,typeof WebSocket,typeof parent,typeof WebSAGE.executeCommand].join();"}'/>
  </svg>`)
  await page.locator('#sensor').click()
  await page.keyboard.press('ArrowRight')
})

test('preview takes a detached snapshot and keeps the selected draft', async ({ page }) => {
  await page.route(url => url.pathname === '/', route => route.fulfill({ contentType: 'text/html', body: '<body></body>' }))
  await page.locator('#studio_preview').click()
  const frame = page.locator('#studio_live_preview iframe')
  await expect(frame).toHaveAttribute('src', '/#/svg-preview?embed=1')
  const snapshot = await frame.evaluate(el => {
    const sensor = el.svgPreviewSnapshot.querySelector('#sensor')
    const original = document.getElementById('sensor')
    const same = sensor.isEqualNode(original)
    sensor.textContent = '99'
    return same
  })
  expect(snapshot).toBe(true)
  await page.keyboard.press('Escape')
  await expect(frame).toHaveCount(0)
  await expect(page.locator('#sensor')).toHaveText('%5.1f')
  expect(await page.evaluate(() => window.svgEditor.svgCanvas.getSelectedElements()[0].id)).toBe('sensor')
})

test('AdminUI animates unsaved tags using only point reads', async ({ page }) => {
  await serveViewer(page)
  const calls = []
  await page.route('**/Invoke/**', async route => {
    if (route.request().method() !== 'POST') return route.fallback()
    const request = route.request().postDataJSON()
    calls.push(request.Body.NodesToRead?.map(node => node.NodeId.Id))
    await route.fulfill({
      json: {
        ServiceId: 632,
        Body: {
          ResponseHeader: { RequestHandle: request.Body.RequestHeader.RequestHandle, ServiceResult: 0 },
          Results: [{ NodeId: { IdType: 1, Id: 'DRAFT.TEMP' }, _Properties: { _id: 123 }, Value: { Type: 11, Quality: 0, Body: calls.length === 1 ? 23.5 : 42.5 } }]
        }
      }
    })
  })
  await page.locator('#studio_preview').click()
  const sensor = page.frameLocator('#studio_live_preview iframe').locator('#sensor')
  await expect(sensor).toContainText('23.5')
  await expect(sensor).toContainText('42.5')
  const preview = page.frameLocator('#studio_live_preview iframe')
  await expect(preview.locator('#arc_meter')).toContainText('42.5')
  await expect(preview.locator('#passive')).toBeAttached()
  await expect(preview.locator('#passive')).toHaveAttribute('data-ran', '42.5')
  await expect(preview.locator('#isolated')).toHaveAttribute('data-access', 'undefined,undefined,undefined,undefined,undefined')
  await preview.locator('#toggle').click()
  await expect(preview.locator('#meterLabel')).toBeHidden()
  await expect(preview.locator('#toggle')).toHaveCSS('fill', 'rgb(255, 0, 0)')
  await page.getByText('Back to editor').click()
  await expect(page.locator('#studio_live_preview')).toHaveCount(0)
  // Wait beyond the configured three-second refresh interval.
  await page.waitForTimeout(3300)
  await expect(page.locator('#sensor')).toHaveText('%5.1f')
  expect(calls).toEqual([['DRAFT.TEMP'], ['DRAFT.TEMP']])
})

async function serveViewer (page) {
  const dist = process.env.ADMINUI_DIST
  test.skip(!dist, 'Set ADMINUI_DIST to the built JSON-SCADA AdminUI directory')
  await page.route(url => url.pathname === '/', route => route.fulfill({ path: join(dist, 'index.html') }))
  await page.route('**/assets/*', route => route.fulfill({ path: join(dist, 'assets', basename(route.request().url())) }))
  await page.route('**/Invoke/test/user', route => route.fulfill({ json: { ok: true } }))
  await page.route('**/conf/config_viewers.js', route => route.fulfill({ contentType: 'text/javascript', body: '' }))
}

test('KAW2 preview resolves breaker and measurement models against their own clone tags', async ({ page }) => {
  await serveViewer(page)
  const svg = await readFile(join(process.env.ADMINUI_DIST, '../../../svg/kaw2.svg'), 'utf8')
  await page.evaluate(source => window.svgEditor.svgCanvas.setSvgString(source), svg)
  let reads = 0
  const requested = new Set()
  await page.route('**/Invoke/', async route => {
    const { Body, ServiceId } = route.request().postDataJSON()
    if (ServiceId !== 629) return route.fulfill({ json: {} })
    const ids = Body.NodesToRead.map(node => node.NodeId.Id)
    ids.forEach(id => requested.add(id))
    reads++
    const results = [6952, 38552].filter(id => ids.includes(id)).map(id => ({
      NodeId: { IdType: 1, Id: 'KAW2.' + id },
      _Properties: { _id: id, type: id === 6952 ? 'analog' : 'digital' },
      Value: id === 6952
        ? { Type: 11, Quality: 0, Body: reads === 1 ? 23.5 : 42.5 }
        : { Type: 1, Quality: 0, Body: reads > 1 }
    }))
    await route.fulfill({
      json: {
        ServiceId: 632,
        Body: {
          ResponseHeader: { RequestHandle: Body.RequestHeader.RequestHandle, ServiceResult: 0 },
          Results: results
        }
      }
    })
  })
  await page.locator('#studio_preview').click()
  const preview = page.frameLocator('#studio_live_preview iframe')
  const mw = preview.locator('#text6026-0-76-1-0')
  const breaker = preview.locator('#rect10140-7')
  await expect(mw).toContainText('23.5')
  expect(requested.has(6952)).toBe(true)
  expect(requested.has(38552)).toBe(true)
  const fill = await breaker.evaluate(el => getComputedStyle(el).fill)
  await expect(mw).toContainText('42.5')
  await expect(breaker).not.toHaveCSS('fill', fill)
  const detail = preview.locator('#gDetalhe230')
  const initial = await detail.evaluate(el => getComputedStyle(el).display)
  await preview.locator('#g3798').dispatchEvent('mouseup')
  await expect(detail).not.toHaveCSS('display', initial)
  await preview.locator('body').press('Escape')
  await expect(page.locator('#studio_live_preview')).toHaveCount(0)
})
