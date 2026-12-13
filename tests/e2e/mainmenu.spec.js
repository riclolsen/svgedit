import { test, expect } from './fixtures.js'
import { visitAndApproveStorage } from './helpers.js'

test.describe('Main menu logic', () => {
  test('saves properties, preferences and export settings', async ({ page }) => {
    await page.addInitScript(() => {
      window.__svgEditorReadyResolved = false
      window.__svgEditorReady = new Promise((resolve) => {
        document.addEventListener('svgedit:ready', (e) => {
          window.__svgEditor = e.detail
          window.__svgEditorReadyResolved = true
          resolve()
        }, { once: true })
      })
    })

    await page.goto('/index.html')
    await page.waitForFunction(() => window.__svgEditorReadyResolved === true)

    const result = await page.evaluate(() => {
      const MainMenu = window.__svgEditor.mainMenu.constructor
      window.seAlert = () => {}
      const prefsStore = {}
      const svgCanvas = {
        setDocumentTitle: (title) => { window.__title = title },
        setResolution: (w, h) => { window.__resolution = [w, h]; return true },
        getResolution: () => ({ w: 640, h: 480 }),
        getDocumentTitle: () => 'Existing',
        setConfig: (cfg) => { window.__setConfig = cfg },
        exportPDF: () => { window.__pdf = true },
        rasterExport: () => { window.__raster = true }
      }

      const editor = {
        configObj: {
          pref: (key, val) => {
            if (val !== undefined) prefsStore[key] = val
            return prefsStore[key]
          },
          curConfig: {
            baseUnit: 'px',
            gridSnapping: false,
            snappingStep: 10,
            gridColor: '#fff',
            showRulers: false,
            canvasName: 'test'
          },
          curPrefs: { bkgd_color: '#fff' },
          preferences: false
        },
        setBackground: (color, url) => { window.__bg = { color, url } },
        rulers: { updateRulers: () => { window.__rulers = true } },
        svgCanvas,
        updateCanvas: () => { window.__updated = true },
        i18next: { t: (key) => key },
        docprops: false,
        exportWindowCt: 0,
        customExportPDF: false,
        customExportImage: false,
        exportWindowName: ''
      }

      const holder = document.getElementById('menu-test-root') || (() => {
        const div = document.createElement('div')
        div.id = 'menu-test-root'
        document.body.append(div)
        return div
      })()
      holder.innerHTML =
        '<div id="se-img-prop"></div><div id="se-edit-prefs"></div>'
      const menu = new MainMenu(editor)
      menu.showDocProperties()
      menu.hideDocProperties()
      const savedDocProps = menu.saveDocProperties({
        detail: { title: 'New', w: 100, h: 200, save: 'content' }
      })

      menu.showPreferences()
      menu.savePreferences({
        detail: {
          lang: 'en',
          bgcolor: '#000',
          bgurl: 'url',
          gridsnappingon: true,
          gridsnappingstep: 5,
          gridcolor: '#ccc',
          showrulers: true,
          baseunit: 'cm'
        }
      })
      menu.hidePreferences()
      menu.clickExport({ detail: { trigger: 'ok', imgType: 'PNG', quality: 80 } })
      window.seAlert?.('alert text')
      window.seConfirm?.('question?', ['Yes', 'No'])
      window.sePrompt?.('prompt me', 'defaults')
      window.seSelect?.('pick', ['a', 'b'])

      return {
        docDialogState: document.getElementById('se-img-prop').getAttribute('dialog'),
        docSavePref: prefsStore.img_save,
        resolution: window.__resolution,
        updated: window.__updated,
        prefsDialogState: document.getElementById('se-edit-prefs').getAttribute('dialog'),
        gridColor: editor.configObj.curConfig.gridColor,
        rulersUpdated: window.__rulers === true,
        rasterCalled: window.__raster === true,
        savedDocProps
      }
    })

    expect(result.docDialogState).toBe('close')
    expect(result.docSavePref).toBe('content')
    expect(result.resolution).toEqual([100, 200])
    expect(result.updated).toBe(true)
    expect(result.prefsDialogState).toBe('close')
    expect(result.gridColor).toBe('#ccc')
    expect(result.rulersUpdated).toBe(true)
    expect(result.rasterCalled).toBe(true)
    expect(result.savedDocProps).toBe(true)
  })
})

test('header opens and saves a server display', async ({ page }) => {
  await page.route('**/Invoke/auth/listDisplays', route => route.fulfill({ json: ['station.svg'] }))
  await page.route('**/Invoke/auth/openDisplay?file=station.svg', route => route.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect id="station" width="20" height="20"/></svg>'
  }))
  await page.route('**/Invoke/auth/saveDisplay', route => route.fulfill({ status: 200 }))
  await visitAndApproveStorage(page)
  await expect(page.locator('#tool_editor_homepage')).toHaveCount(0)
  const header = page.locator('#studio_bar')
  await header.getByRole('button', { name: 'Open from Server' }).click()
  await page.locator('#file_list_container').getByText('station.svg').click()
  await expect(page.locator('#title_panel')).toContainText('station.svg')
  const saved = page.waitForRequest('**/Invoke/auth/saveDisplay', { timeout: 5000 })
  await header.getByRole('button', { name: 'Save to Server' }).click()
  const request = await saved
  expect(request.method()).toBe('POST')
  expect(request.postData()).toContain('station.svg')
  expect(request.postData()).toContain('id="station"')
})

test('server picker retries, sorts, filters and supports keyboard navigation', async ({ page }) => {
  let requests = 0
  await page.route('**/Invoke/auth/listDisplays', route => {
    requests++
    if (requests === 1) return route.fulfill({ status: 503 })
    return route.fulfill({ json: requests === 2 ? [] : ['unit10.svg', 'unit2.svg', 'pump.svg'] })
  })
  await visitAndApproveStorage(page)
  await page.setViewportSize({ width: 375, height: 667 })
  await page.locator('#studio_bar [data-command="tool_server_open"]').click()
  const picker = page.locator('#server_picker')
  const list = picker.locator('#file_list_container')
  const refresh = picker.getByRole('button', { name: 'Refresh list' })
  await expect(list).toContainText('Could not load')
  await refresh.click()
  await expect(list).toContainText('No displays')
  await refresh.click()
  const rows = list.getByRole('button')
  await expect(rows).toHaveText(['pump.svg', 'unit2.svg', 'unit10.svg'])
  await picker.getByRole('button', { name: 'Sort descending' }).click()
  await expect(rows.first()).toHaveText('unit10.svg')
  const search = picker.getByRole('searchbox')
  await search.fill('missing')
  await expect(list).toContainText('No matching')
  await search.fill('UNIT')
  await expect(rows).toHaveCount(2)
  await search.press('ArrowDown')
  await expect(rows.first()).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(rows.last()).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(picker).toHaveCount(0)
})
