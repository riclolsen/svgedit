import { test, expect } from './fixtures.js'
import { setSvgSource, visitAndApproveStorage } from './helpers.js'

test.describe('Shapes and images', () => {
  test.beforeEach(async ({ page }) => {
    await visitAndApproveStorage(page)
  })

  test('renders a shape and image', async ({ page }) => {
    await setSvgSource(page, `<svg width="640" height="480" xmlns="http://www.w3.org/2000/svg">
      <g class="layer">
        <title>Layer 1</title>
        <rect id="svg_1" x="50" y="50" width="80" height="80" fill="#00ff00" />
        <image id="svg_2" href="./images/logo.svg" x="150" y="150" width="80" height="80" />
      </g>
    </svg>`)
    await expect(page.locator('#svg_1')).toHaveAttribute('width', /.+/)
    await expect(page.locator('#svg_2')).toHaveAttribute('href', './images/logo.svg')
    await page.locator('#svg_2').click()
  })
})

test('shape library previews and drawing', async ({ page }) => {
  await visitAndApproveStorage(page)
  const library = page.locator('#tool_shapelib')
  await library.locator('.menu-button').click()
  const heart = library.locator('[data-shape="heart"]')
  await expect(heart.locator('img')).toHaveJSProperty('naturalWidth', 24)
  await expect(library.locator('.image-lib')).toHaveCSS('background-color', 'rgb(24, 34, 46)')
  await heart.click()
  const canvas = await page.locator('#svgcontent').boundingBox()
  await page.mouse.move(canvas.x + 60, canvas.y + 60)
  await page.mouse.down()
  await page.mouse.move(canvas.x + 160, canvas.y + 160, { steps: 5 })
  await page.mouse.up()
  const shape = page.locator('#svgcontent path').last()
  await expect(shape).toBeVisible()
  expect((await shape.boundingBox()).width).toBeGreaterThan(50)
})

test('selected shape tools retain visible outlines', async ({ page }) => {
  await visitAndApproveStorage(page)
  for (const [group, tool] of [['rect', 'square'], ['ellipse', 'ellipse'], ['polygon', 'polygon']]) {
    const button = page.locator('#tools_' + group)
    await button.locator('.handle').click()
    await page.locator('#tool_' + tool).click()
    const icon = button.locator('.pressed .button-icon')
    await expect(icon).toBeVisible()
    await expect.poll(() => icon.evaluate(img => img.naturalWidth)).toBeGreaterThan(0)
    await expect(icon).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  }
})

test('Clone beside Duplicate creates linked uses for single and multiple selections', async ({ page }) => {
  await visitAndApproveStorage(page)
  await setSvgSource(page, '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect id="one" x="20" y="20" width="50" height="50"/><circle id="two" cx="160" cy="80" r="30"/></svg>')
  await page.locator('#one').click()
  await page.locator('#tool_clone + #tool_create_clone').click()
  const clones = page.locator('#svgcontent use')
  await expect(clones).toHaveCount(1)
  expect(await clones.evaluate(el => el.href.baseVal)).toBe('#one')
  await page.locator('#tool_undo').click()
  await expect(clones).toHaveCount(0)
  await page.locator('#one').click()
  await page.locator('#two').click({ modifiers: ['Shift'] })
  await page.locator('#tool_clone_multi + #tool_create_clone_multi').click()
  expect(await clones.evaluateAll(nodes => nodes.map(el => el.href.baseVal))).toEqual(['#one', '#two'])
  await page.locator('#tool_undo').click()
  await expect(clones).toHaveCount(0)
})
