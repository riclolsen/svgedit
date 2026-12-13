import { test, expect } from './fixtures.js'
import { setSvgSource, visitAndApproveStorage } from './helpers.js'

test.describe('Text tools', () => {
  test.beforeEach(async ({ page }) => {
    await visitAndApproveStorage(page)
  })

  test('creates and styles text', async ({ page }) => {
    await setSvgSource(page, `<svg width="640" height="480" xmlns="http://www.w3.org/2000/svg">
      <g class="layer">
        <title>Layer 1</title>
        <text id="svg_1" x="200" y="200">AB</text>
      </g>
    </svg>`)

    const firstText = page.locator('#svg_1')
    await expect(firstText).toBeVisible()

    await firstText.click()
    await page.locator('#tool_clone').click()
    await expect(page.locator('#svg_2')).toBeVisible()

    await firstText.click()
    await page.locator('#tool_bold').click()
    await page.locator('#tool_italic').click()
  })
})

test('aligns single and multiple text objects around their existing anchors', async ({ page }) => {
  await visitAndApproveStorage(page)
  await setSvgSource(page, `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="300">
    <text id="first" x="160" y="80" font-size="24">First</text>
    <text id="second" x="160" y="160" font-size="24" text-anchor="middle"><tspan>Second</tspan></text>
  </svg>`)
  const first = page.locator('#first')
  const second = page.locator('#second')
  const controls = page.locator('#tool_text_anchor')
  await first.click()
  await expect(controls.getByRole('button', { name: 'Align text left' })).toHaveAttribute('aria-pressed', 'true')
  await controls.getByRole('button', { name: 'Align text right' }).click()
  await expect(first).toHaveAttribute('text-anchor', 'end')
  await expect(first).toHaveAttribute('x', '160')
  await expect(controls.locator('[aria-pressed=true]')).toHaveAttribute('value', 'end')
  await second.click({ modifiers: ['Shift'] })
  await expect(controls.locator('[aria-pressed=true]')).toHaveCount(0)
  await controls.getByRole('button', { name: 'Center text' }).click()
  await expect(first).toHaveAttribute('text-anchor', 'middle')
  await expect(second).toHaveAttribute('text-anchor', 'middle')
  await expect(controls.locator('[aria-pressed=true]')).toHaveAttribute('value', 'middle')
  await page.locator('#tool_undo').click()
  await expect(first).toHaveAttribute('text-anchor', 'end')
  await expect(second.locator('tspan')).toHaveText('Second')
})
