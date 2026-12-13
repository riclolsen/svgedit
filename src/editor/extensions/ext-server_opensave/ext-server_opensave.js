const name = 'server_opensave'

const loadExtensionTranslation = async function (svgEditor) {
  let translationModule
  const lang = svgEditor.configObj.pref('lang')
  try {
    translationModule = await import(/* @vite-ignore */ `./locale/${lang}.js`)
  } catch (_error) {
    console.warn(`Missing translation (${lang}) for ${name} - using 'en'`)
    try {
      translationModule = await import(/* @vite-ignore */ './locale/en.js')
    } catch (e) {
      // Fallback for no locale dir yet
      translationModule = { default: { name: 'Server I/O', open: 'Open from Server', save: 'Save to Server' } }
    }
  }
  svgEditor.i18next.addResourceBundle(lang, 'translation', translationModule.default, true, true)
}

export default {
  name,
  async init (_S) {
    const svgEditor = this
    await loadExtensionTranslation(svgEditor)
    const { svgCanvas } = svgEditor
    const { $id, $click } = svgCanvas

    // Default endpoints
    const serverUrl = svgEditor.configObj.pref('server_url') || ''
    const listPath = svgEditor.configObj.pref('server_list_path') || '/Invoke/auth/listDisplays'
    const openPath = svgEditor.configObj.pref('server_open_path') || '/Invoke/auth/openDisplay'
    const savePath = svgEditor.configObj.pref('server_save_path') || '/Invoke/auth/saveDisplay'

    let currentFilename = ''

    const showMessage = (msg, isError = false) => {
      const status = document.createElement('div')
      status.style.cssText = `
            position: fixed;
            bottom: 20px;
            left: 50%;
            transform: translateX(-50%);
            background: ${isError ? '#ef4444' : '#10b981'};
            color: white;
            padding: 10px 20px;
            border-radius: 8px;
            z-index: 10000;
            box-shadow: 0 4px 12px rgba(0,0,0,0.1);
            font-family: sans-serif;
            transition: opacity 0.5s;
        `
      status.textContent = msg
      document.body.appendChild(status)
      setTimeout(() => {
        status.style.opacity = '0'
        setTimeout(() => status.remove(), 500)
      }, 3000)
    }

    const clickServerOpen = () => {
      if ($id('server_picker')) return
      const dialog = document.createElement('dialog')
      dialog.id = 'server_picker'
      dialog.setAttribute('aria-labelledby', 'server_picker_title')
      dialog.innerHTML = `
        <header>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h18v7H3zM3 13h18v7H3zM6 7.5h2M6 16.5h2"/></svg>
          <h2 id="server_picker_title">Open from Server</h2>
          <button id="close_list" aria-label="Close" title="Close (Esc)">×</button>
        </header>
        <div class="picker-tools">
          <input autofocus type="search" aria-label="Search displays" placeholder="Search displays…" autocomplete="off">
          <button class="sort" aria-label="Sort descending">A–Z ↓</button>
          <button class="refresh" title="Refresh list" aria-label="Refresh list">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10a8 8 0 1 0 0 5M20 4v6h-6"/></svg>
          </button>
        </div>
        <div id="file_list_container" aria-label="Server displays" role="group"></div>
        <footer><span role="status"></span><span>↑ ↓ Navigate · Enter Open</span></footer>`
      const search = dialog.querySelector('input')
      const list = dialog.querySelector('#file_list_container')
      const status = dialog.querySelector('[role=status]')
      const sort = dialog.querySelector('.sort')
      const refresh = dialog.querySelector('.refresh')
      const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
      let files = []
      let descending = false

      const render = () => {
        const query = search.value.trim().toLocaleLowerCase()
        const matches = files.filter(file => file.toLocaleLowerCase().includes(query))
        matches.sort(collator.compare)
        if (descending) matches.reverse()
        list.replaceChildren()
        list.scrollTop = 0
        status.textContent = matches.length + ' of ' + files.length + ' displays'
        if (!matches.length) {
          list.textContent = files.length ? 'No matching displays. Try another search.' : 'No displays on this server.'
        }
        for (const file of matches) {
          const row = document.createElement('button')
          row.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h9l5 5v13H5zM14 3v6h5M8 16l3-4 2 3 2-2 2 3"/></svg><span></span>'
          row.querySelector('span').textContent = file
          if (file === currentFilename) row.setAttribute('aria-current', 'true')
          row.onclick = () => {
            dialog.close()
            loadServerFile(file)
          }
          list.append(row)
        }
      }

      const controller = new AbortController()
      const reload = async () => {
        refresh.disabled = sort.disabled = true
        search.readOnly = true
        list.textContent = status.textContent = 'Loading displays…'
        try {
          const res = await fetch(serverUrl + listPath, { signal: controller.signal })
          if (!res.ok) throw new Error('Failed to fetch file list')
          files = await res.json()
          render()
          search.readOnly = sort.disabled = false
        } catch (err) {
          if (controller.signal.aborted) return
          list.textContent = 'Could not load displays. Use Refresh to try again.'
          status.textContent = 'Connection failed'
          console.error(err)
        } finally {
          refresh.disabled = false
        }
      }
      search.oninput = render
      refresh.onclick = reload
      sort.onclick = () => {
        descending = !descending
        sort.textContent = descending ? 'Z–A ↑' : 'A–Z ↓'
        sort.setAttribute('aria-label', descending ? 'Sort ascending' : 'Sort descending')
        render()
      }
      dialog.onkeydown = e => {
        e.stopPropagation()
        const row = e.target.closest('#file_list_container button')
        if (!row && e.target !== search) return
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault()
          if (e.key === 'ArrowDown') (row ? row.nextElementSibling : list.firstElementChild)?.focus()
          else (row ? row.previousElementSibling || search : list.lastElementChild)?.focus()
        } else if (e.key === 'Enter' && !row && !e.isComposing) {
          e.preventDefault()
          list.firstElementChild?.click()
        }
      }
      dialog.querySelector('#close_list').onclick = () => dialog.close()
      dialog.onclick = e => { if (e.target === dialog) dialog.close() }
      dialog.onclose = () => {
        controller.abort()
        dialog.remove()
      }
      document.body.append(dialog)
      dialog.showModal()
      reload()
    }

    const loadServerFile = async (filename) => {
      try {
        const res = await fetch(`${serverUrl}${openPath}?file=${encodeURIComponent(filename)}`)
        if (!res.ok) throw new Error('Failed to load file')
        const svgContent = await res.text()
        await svgEditor.loadSvgString(svgContent)
        svgEditor.updateCanvas()
        currentFilename = filename
        svgEditor.topPanel.updateTitle(filename)
        showMessage(`Loaded ${filename}`)
      } catch (err) {
        console.error(err)
        showMessage(`Error loading file: ${err.message}`, true)
      }
    }

    const clickServerSave = async () => {
      if (!currentFilename) {
        const name = prompt('Enter filename to save:', 'document.svg')
        if (!name) return
        currentFilename = name
      }

      try {
        const svg = '<?xml version="1.0"?>\n' + svgCanvas.svgCanvasToString()
        const formData = new FormData()
        formData.append('file', currentFilename)
        formData.append('content', svg)

        const res = await fetch(`${serverUrl}${savePath}`, {
          method: 'POST',
          body: formData
        })

        if (!res.ok) throw new Error('Failed to save file')

        svgEditor.topPanel.updateTitle(currentFilename)
        showMessage(`Saved ${currentFilename}`)
      } catch (err) {
        console.error(err)
        showMessage(`Error saving file: ${err.message}`, true)
      }
    }

    return {
      name: 'Server I/O',
      callback () {
        // Add to main menu
        const openBtnTemplate = '<se-menu-item id="tool_server_open" label="Open from Server" src="open.svg"></se-menu-item>'
        const saveBtnTemplate = '<se-menu-item id="tool_server_save" label="Save to Server" src="saveImg.svg"></se-menu-item>'

        // Get main button group
        const mainBtn = $id('main_button')
        if (mainBtn) {
          svgCanvas.insertChildAtIndex(mainBtn, openBtnTemplate, 5)
          svgCanvas.insertChildAtIndex(mainBtn, saveBtnTemplate, 6)

          $click($id('tool_server_open'), clickServerOpen)
          $click($id('tool_server_save'), clickServerSave)
        }
      }
    }
  }
}
