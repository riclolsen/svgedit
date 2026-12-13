import { test, expect } from './fixtures.js'
import { setSvgSource, visitAndApproveStorage } from './helpers.js'

test('SCADA edits persist across SVG export and reload', async ({ page }) => {
  await visitAndApproveStorage(page)
  await expect(page.locator('#tool_scada')).toBeVisible()
  await expect(page.locator('#tool_code_editor')).toBeVisible()
  await setSvgSource(page, `<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="640" height="480">
    <g id="process" inkscape:groupmode="layer" inkscape:label="Process">
      <text id="reading" x="100" y="100" font-size="24" inkscape:label='{&quot;attr&quot;:&quot;get&quot;,&quot;tag&quot;:&quot;PUMP.STATUS&quot;}'>d^%5.1f</text>
    </g>
  </svg>`)
  await page.locator('#reading').click()
  await page.locator('#tool_scada').click()
  const panel = page.locator('#scada_panel')
  await expect(panel).toBeVisible()
  const tag = panel.locator('input[type="text"]').first()
  await expect(tag).toHaveValue('PUMP.STATUS')
  await tag.fill('PUMP.NEW_STATUS')
  await tag.press('Tab')
  const saved = await page.evaluate(() => window.svgEditor.svgCanvas.svgCanvasToString())
  expect(saved).toContain('PUMP.NEW_STATUS')
  await panel.locator('#scada_close').click()
  await setSvgSource(page, saved)
  await page.locator('#reading').click()
  await page.locator('#tool_scada').click()
  await expect(panel.locator('input[type="text"]').first()).toHaveValue('PUMP.NEW_STATUS')
  await expect(page.locator('#process')).toHaveAttribute('inkscape:label', 'Process')
  await panel.locator('#scada_close').click()
  await expect(panel).toBeHidden()
})

test('inserts tag widgets, updates bindings and undoes field edits', async ({ page }) => {
  await visitAndApproveStorage(page)
  for (const kind of ['value', 'state', 'bar', 'lamp']) {
    await page.locator(`[data-kind="${kind}"]`).click()
    await page.locator('#widget_tag').fill('PUMP.' + kind)
    await page.locator('#widget_form .primary').click()
    await expect(page.locator('#binding_results')).toContainText('PUMP.' + kind)
  }
  await expect(page.locator('#binding_count')).toHaveText('4')
  const data = await page.evaluate(() => {
    const canvas = window.svgEditor.svgCanvas
    const background = document.querySelector('#canvasBackground').getBoundingClientRect()
    return Array.from(canvas.getSvgContent().querySelectorAll('[*|label]')).filter(el => !canvas.isLayer(el)).map(el => {
      const r = el.getBoundingClientRect()
      return {
        type: el.localName,
        binding: JSON.parse(el.getAttributeNS('http://www.inkscape.org/namespaces/inkscape', 'label')),
        onPage: r.top >= background.top && r.bottom <= background.bottom && r.left >= background.left && r.right <= background.right
      }
    })
  })
  expect(data.map(d => d.type)).toEqual(['text', 'text', 'rect', 'circle'])
  expect(data.every(d => d.onPage)).toBe(true)
  expect(data[3].binding.list.map(rule => rule.data)).toEqual(['1', '2', 'f'])
  await page.locator('#binding_browser input').fill('pump.bar')
  await expect(page.locator('.binding-item')).toHaveCount(1)
  await page.locator('.binding-item').click()
  const field = page.locator('#animation-0-tag')
  await expect(field).toHaveValue('PUMP.bar')
  await field.fill('PUMP.NEW')
  await field.press('Tab')
  await expect(page.locator('.binding-item')).toHaveCount(0)
  await page.locator('#tool_undo').click()
  await expect(page.locator('.binding-item')).toHaveCount(1)
  await page.locator('#tool_redo').click()
  await expect(page.locator('.binding-item')).toHaveCount(0)
  const saved = await page.evaluate(() => window.svgEditor.svgCanvas.getSvgString())
  await setSvgSource(page, saved)
  await page.locator('#binding_browser input').fill('')
  await expect(page.locator('#binding_results')).toContainText('PUMP.NEW')
  await expect(page.locator('#binding_count')).toHaveText('4')
})

test('finds bindings in nested layers and respects locks', async ({ page }) => {
  await visitAndApproveStorage(page)
  await page.evaluate(() => window.svgEditor.loadSvgString(`<svg xmlns="http://www.w3.org/2000/svg"
    xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="640" height="480">
    <g inkscape:groupmode="layer" inkscape:label="Plant">
      <g inkscape:groupmode="layer" inkscape:label="Meters" id="nested">
        <g id="station"><text id="reading" x="80" y="90" inkscape:label='{"attr":"get","tag":"FLOW"}'>%5.1f</text></g>
      </g>
    </g>
    <g inkscape:groupmode="layer" inkscape:label="Front"/>
  </svg>`))
  await expect(page.locator('#binding_count')).toHaveText('1')
  await page.locator('.binding-item').click()
  await expect(page.locator('#studio_layer')).toHaveText('Meters')
  await expect(page.locator('#animation-0-tag')).toHaveValue('FLOW')
  await page.locator('#sidepanel_handle').click()
  await page.getByRole('button', { name: 'Lock layer Meters', exact: true }).click()
  await page.locator('#tool_scada').click()
  await page.locator('[data-kind="value"]').click()
  await page.locator('#widget_tag').fill('LOCKED')
  await page.locator('#widget_form .primary').click()
  await expect(page.locator('#binding_notice')).toContainText('unlocked')
  await expect(page.locator('#nested text')).toHaveCount(1)
})

test('browses tags on a narrow screen and edits a readout format without losing its tspan', async ({ page }) => {
  await page.setViewportSize({ width: 720, height: 840 })
  await page.route('**/Invoke/', route => route.fulfill({
    json: { ServiceId: 100000002, Body: { ResponseHeader: { ServiceResult: 0 }, Results: [{ Value: { Body: 'Plant', Count: 1 } }] } }
  }))
  await page.route('**/Invoke/auth/listTags', route => route.fulfill({
    json: { countTotal: 1, tags: [{ tag: 'PLANT.TEMP', group1: 'Plant', type: 'analog' }] }
  }))
  await visitAndApproveStorage(page)
  await expect(page.locator('#studio_snap')).toBeChecked()
  await page.locator('#studio_toggle').click()
  await page.locator('[data-kind=value]').click()
  await page.locator('#widget_form .scada-tag-browse').click()
  await page.locator('.scada-tag-modal .q').fill('TEMP')
  await page.locator('.scada-tag-modal td.tag').dblclick()
  await expect(page.locator('#widget_tag')).toHaveValue('PLANT.TEMP')
  await page.locator('#widget_form .primary').click()
  const format = page.getByLabel('Display format')
  await format.fill('%4.2f')
  await format.press('Tab')
  await expect(page.locator('#svgcontent text tspan')).toHaveText('%4.2f')
  await page.locator('#studio_toggle').click()
  await page.locator('#tool_undo').click()
  await expect(page.locator('#svgcontent text tspan')).toHaveText('%5.1f')
  await page.locator('#tool_undo').click()
  await expect(page.locator('#svgcontent text')).toHaveCount(0)
})
