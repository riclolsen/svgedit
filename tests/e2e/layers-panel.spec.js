import { test, expect } from './fixtures.js'
import { visitAndApproveStorage, setSvgSource } from './helpers.js'

const layerNames = async (page) => {
  return page.$$eval('#layerlist tbody tr.layer td.layername', (nodes) =>
    nodes.map((n) => n.textContent.trim())
  )
}

const toggleVisibilityFor = async (page, name) => {
  const row = page.locator('#layerlist tbody tr.layer', {
    has: page.locator('td.layername', { hasText: name })
  })
  await row.locator('td.layervis').click()
}

test.describe('Layers panel', () => {
  test.beforeEach(async ({ page }) => {
    await visitAndApproveStorage(page)
    const panelHandle = page.locator('div#sidepanel_handle').first()
    await panelHandle.waitFor({ state: 'visible' })
    await panelHandle.click()
    await page.waitForSelector('#layer_new', { state: 'visible' })
  })

  test('creates, renames, toggles and deletes layers', async ({ page }) => {
    const initialNames = await layerNames(page)
    expect(initialNames.length).toBeGreaterThan(0)

    page.once('dialog', (dialog) => dialog.accept('Layer 2'))
    await page.click('#layer_new')
    await expect.poll(() => layerNames(page)).toContain('Layer 2')

    await page.locator('#layerlist td.layername', { hasText: 'Layer 2' }).click()
    page.once('dialog', (dialog) => dialog.accept('Renamed Layer'))
    await page.click('#layer_rename')
    await expect.poll(() => layerNames(page)).toContain('Renamed Layer')

    await toggleVisibilityFor(page, 'Renamed Layer')
    const visibilityClass = await page.$eval(
      '#layerlist tbody tr.layer td.layername:has-text("Renamed Layer")',
      (node) => node.parentElement?.querySelector('td.layervis')?.className || ''
    )
    expect(visibilityClass).toContain('layerinvis')

    const panelHandle = page.locator('div#sidepanel_handle').first()
    await panelHandle.click()
    await panelHandle.click()

    await page.locator('#layerlist td.layername', { hasText: 'Renamed Layer' }).click()
    await page.click('#layer_delete')
    await expect.poll(() => layerNames(page)).not.toContain('Renamed Layer')
  })

  test('preserves literal layer names through selection, rename and SVG round trips', async ({ page }) => {
    const createdName = 'A & B'
    const renamedName = '<quoted "layer"> & 日本語'

    page.once('dialog', (dialog) => dialog.accept(createdName))
    await page.click('#layer_new')
    const created = page.locator('#layerlist td.layername').filter({ hasText: createdName })
    await expect(created).toHaveText(createdName)
    page.once('dialog', (dialog) => dialog.accept('Other layer'))
    await page.click('#layer_new')
    await created.click()
    await expect.poll(() => page.evaluate(() =>
      window.svgEditor.svgCanvas.getCurrentDrawing().getCurrentLayerName()
    )).toBe(createdName)

    page.once('dialog', (dialog) => dialog.accept(renamedName))
    await page.click('#layer_rename')
    await expect.poll(() => layerNames(page)).toContain(renamedName)
    await page.locator('#layerlist td.layername').filter({ hasText: renamedName }).click()
    await expect.poll(() => page.evaluate(() =>
      window.svgEditor.svgCanvas.getCurrentDrawing().getCurrentLayerName()
    )).toBe(renamedName)

    const documentTitles = () => page.evaluate(() =>
      [...window.svgEditor.svgCanvas.getSvgContent().querySelectorAll('title')]
        .map(title => title.textContent)
    )
    const inkscapeLabels = () => page.evaluate(() =>
      [...window.svgEditor.svgCanvas.getSvgContent().querySelectorAll('title')]
        .map(title => title.parentElement.getAttributeNS('http://www.inkscape.org/namespaces/inkscape', 'label'))
    )
    await expect.poll(inkscapeLabels).toContain(renamedName)
    await page.locator('#tool_undo').click()
    await expect.poll(documentTitles).toContain(createdName)
    await expect.poll(documentTitles).not.toContain(renamedName)
    await expect.poll(inkscapeLabels).toContain(createdName)
    await page.locator('#tool_redo').click()
    await expect.poll(documentTitles).toContain(renamedName)
    await expect.poll(inkscapeLabels).toContain(renamedName)

    const source = await page.evaluate(() => window.svgEditor.svgCanvas.getSvgString())
    await setSvgSource(page, source)
    await expect.poll(() => layerNames(page)).toContain(renamedName)
    await expect.poll(inkscapeLabels).toContain(renamedName)
    await page.locator('#layerlist td.layername').filter({ hasText: renamedName }).click()
    await expect.poll(() => page.evaluate(() =>
      window.svgEditor.svgCanvas.getCurrentDrawing().getCurrentLayerName()
    )).toBe(renamedName)
  })

  test('keeps nested Inkscape layers, locks and current layer through save and reopen', async ({ page }) => {
    await setSvgSource(page, `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="150"
      xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"
      xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd">
      <sodipodi:namedview inkscape:current-layer="child"/>
      <rect id="background" width="200" height="150"/>
      <g inkscape:groupmode="layer" inkscape:label="Parent" id="parent" opacity="0.7">
        <g inkscape:groupmode="layer" inkscape:label="Process" id="child">
          <rect id="pump" width="30" height="20"><title>Pump</title></rect>
        </g>
      </g>
      <g inkscape:groupmode="layer" inkscape:label="Process" id="front" sodipodi:insensitive="true"><title>Old</title></g>
    </svg>`)
    const active = () => page.evaluate(() => window.svgEditor.svgCanvas.getCurrentDrawing().getCurrentLayer().id)
    await expect.poll(layerNames.bind(null, page)).toEqual(['Process (2)', 'Parent', 'Process', 'Layer 1'])
    await expect.poll(active).toBe('child')
    await page.getByRole('button', { name: 'Lock layer Parent', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Locked by parent layer Process' })).toBeDisabled()
    await expect.poll(() => page.evaluate(() => {
      const canvas = window.svgEditor.svgCanvas
      canvas.selectAllInCurrentLayer()
      return canvas.getSelectedElements().filter(Boolean).length
    })).toBe(0)
    await page.locator('#tool_undo').click()
    await expect.poll(() => page.evaluate(() => window.svgEditor.svgCanvas.getCurrentDrawing().isLayerLocked())).toBe(false)
    await page.getByText('Process (2)', { exact: true }).first().click()
    await expect.poll(active).toBe('front')
    await page.locator('#layerlist td.layername').filter({ hasText: /^Parent$/ }).click()
    await expect.poll(active).toBe('parent')
    const source = await page.evaluate(() => window.svgEditor.svgCanvas.getSvgString())
    expect(source).toContain('sodipodi:namedview')
    expect(source).toContain('inkscape:current-layer="parent"')
    await setSvgSource(page, source)
    await expect.poll(active).toBe('parent')
    await expect(page.locator('#svgcontent #parent')).toHaveAttribute('opacity', '0.7')
    await expect(page.locator('#svgcontent #parent > #child #pump title')).toHaveText('Pump')
    await expect(page.locator('#svgcontent #front')).toHaveAttribute('sodipodi:insensitive', 'true')
    await expect(page.locator('#svgcontent #front')).toHaveAttribute('inkscape:label', 'Process')
  })
})
