import { bindingDefinition, scadaDefinitions } from './scadaDefinitions.js'
import { parseXSAC, serializeXSAC } from './xsacParser.js'
import { getTextAlignment, setGetAlignment } from './textAlignment.js'
import { makeTagField } from './tagBrowser.js'

export class ScadaUI {
  constructor (editor) {
    this.editor = editor
    this.container = null
    this.currentElem = null
    this.animations = []
  }

  init () {
    const div = document.createElement('div')
    div.id = 'scada_panel'
    div.innerHTML = `
      <div id="scada_header" title="Drag to detach">
        <div><h3>Animations</h3><small id="scada_element_id"></small></div>
        <button id="scada_dock" title="Dock inspector" aria-label="Dock inspector">↙</button>
        <button id="scada_close" title="Close animations" aria-label="Close animations">×</button>
      </div>
      <div id="scada_content"></div>`
    const dock = document.getElementById('binding_editor') || document.body
    dock.append(div)
    this.container = div
    div.querySelector('#scada_close').onclick = () => this.hide()
    div.querySelector('#scada_dock').onclick = () => {
      div.classList.remove('floating')
      div.removeAttribute('style')
      dock.append(div)
      this.updateFromSelection()
    }
    this.makeDraggable(div, div.querySelector('#scada_header'))
    window.addEventListener('resize', () => this.keepInView())
  }

  /**
   * Moves the panel by dragging its header. Once moved, the panel is placed
   * by left/top (fixed to the window) and stays where it was left when it is
   * hidden and shown again.
   */
  makeDraggable (panel, handle) {
    let drag = null
    handle.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button')) return
      const r = panel.getBoundingClientRect()
      drag = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top }
      handle.setPointerCapture(e.pointerId)
      e.preventDefault()
    })
    handle.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return
      this.moveTo(e.clientX - drag.dx, e.clientY - drag.dy)
    })
    const end = (e) => {
      if (!drag || e.pointerId !== drag.id) return
      drag = null
      handle.releasePointerCapture(e.pointerId)
    }
    handle.addEventListener('pointerup', end)
    handle.addEventListener('pointercancel', end)
  }

  // keeps the header reachable: at least 40px of the panel inside the window
  moveTo (x, y) {
    const panel = this.container
    const w = panel.offsetWidth
    const minVisible = 40
    x = Math.min(Math.max(x, minVisible - w), window.innerWidth - minVisible)
    y = Math.min(Math.max(y, 0), window.innerHeight - minVisible)
    panel.classList.add('floating')
    panel.style.right = 'auto'
    panel.style.left = `${x}px`
    panel.style.top = `${y}px`
  }

  keepInView () {
    const panel = this.container
    if (!panel || panel.style.display === 'none' || panel.style.right !== 'auto') return
    this.moveTo(panel.offsetLeft, panel.offsetTop)
  }

  show () {
    if (!this.container) this.init()
    this.container.style.display = 'block'
    this.keepInView()
    this.dismissed = null
    this.updateFromSelection()
  }

  hide () {
    this.dismissed = this.currentElem
    if (this.container) this.container.style.display = 'none'
  }

  updateFromSelection () {
    if (!this.container) return

    const selected = this.editor.svgCanvas.getSelectedElements()
    if (!selected || selected.length !== 1 || !selected[0]) {
      this.currentElem = null
      this.renderEmpty()
      return
    }

    if (this.dismissed === selected[0]) return
    this.dismissed = null
    this.currentElem = selected[0]
    this.container.style.display = 'block'
    const label = this.currentElem.getAttributeNS('http://www.inkscape.org/namespaces/inkscape', 'label') ||
      this.currentElem.getAttribute('inkscape:label') || ''
    this.animations = label.trimStart().startsWith('{') ? parseXSAC(label) : []
    if (label && (!this.animations.length || this.animations.some(item => typeof item?.attr !== 'string'))) {
      this.container.querySelector('#scada_element_id').textContent = this.currentElem.id
      this.container.querySelector('#scada_content').textContent = 'This object already has a non-animation label. Edit its SVG source to preserve it before adding animations.'
      return
    }
    this.syncTextAlignment()
    this.renderForm()
  }

  syncTextAlignment () {
    if (this.currentElem?.localName !== 'text') return
    const align = getTextAlignment(this.currentElem)
    this.animations.forEach((action, index) => {
      if (action?.attr !== 'get') return
      action.align = align
      const field = this.container.querySelector('#animation-' + index + '-align')
      if (field) field.value = align
    })
  }

  renderEmpty () {
    this.dismissed = null
    this.container.style.display = 'none'
    this.container.querySelector('#scada_content').replaceChildren()
  }

  renderForm () {
    const idSpan = this.container.querySelector('#scada_element_id')
    if (idSpan) {
      const tagName = this.currentElem ? this.currentElem.tagName.toLowerCase() : ''
      idSpan.textContent = this.currentElem ? `ID: ${this.currentElem.id} (${tagName})` : ''
    }
    const content = this.container.querySelector('#scada_content')
    content.innerHTML = ''

    this.animations.forEach((anim, index) => {
      const wrapper = document.createElement('div')
      wrapper.className = 'animation-card'
      const def = bindingDefinition(anim)
      const title = document.createElement('div')
      title.className = 'animation-title'
      title.innerHTML = `<b></b><button class="remove-btn" aria-label="Remove animation" data-index="${index}">×</button>`
      title.firstChild.textContent = def?.label || anim.attr.toUpperCase()
      wrapper.appendChild(title)

      if (def) {
        def.fields.forEach(field => {
          const row = document.createElement('div')
          row.style.marginTop = '4px'
          const label = document.createElement('label')
          const labelStr = field.label || (field.name ? field.name.charAt(0).toUpperCase() + field.name.slice(1) : 'Unknown')
          label.textContent = labelStr
          label.style.fontSize = '0.8em'
          label.style.whiteSpace = 'nowrap'

          if (field.type === 'checkbox') {
            row.style.display = 'flex'
            row.style.alignItems = 'center'
            row.style.flexDirection = 'row'
            row.style.gap = '8px'
            label.style.display = 'inline-block'
            label.style.margin = '0'
            label.style.cursor = 'pointer'
          } else {
            label.style.display = 'block'
          }

          let input
          if (field.type === 'select') {
            input = document.createElement('select')
            field.options.forEach(opt => {
              const o = document.createElement('option')
              const isObj = typeof opt === 'object' && opt !== null
              o.value = isObj ? opt.value : opt
              o.textContent = isObj ? opt.label : opt
              input.appendChild(o)
            })
          } else if (field.type === 'list') {
            input = document.createElement('div')
            input.className = 'rule-list'
            input.style.padding = '5px'
            input.style.marginTop = '5px'

            const renderItems = () => {
              input.innerHTML = ''
              const items = anim[field.name] || []
              items.forEach((item, idx) => {
                const itemRow = document.createElement('div')
                itemRow.style.display = 'flex'
                itemRow.style.marginBottom = '4px'
                itemRow.className = 'rule-row'
                itemRow.style.paddingBottom = '4px'

                // Prepare temporary object for editing
                let tempObj = {}
                if (field.itemType === 'string') {
                  tempObj[field.itemFields[0].name] = item
                } else if (typeof item === 'string' && field.separator) {
                  if (field.separator === '=') {
                    const eqIdx = item.indexOf('=')
                    if (eqIdx !== -1) {
                      tempObj[field.itemFields[0].name] = item.substring(0, eqIdx)
                      tempObj[field.itemFields[1].name] = item.substring(eqIdx + 1)
                    } else {
                      tempObj[field.itemFields[0].name] = item
                      tempObj[field.itemFields[1].name] = ''
                    }
                  } else {
                    const parts = item.split(field.separator)
                    field.itemFields.forEach((f, i) => { tempObj[f.name] = parts[i] || '' })
                  }
                } else {
                  tempObj = item
                }

                field.itemFields.forEach(ifield => {
                  const iWrapper = document.createElement('div')
                  iWrapper.style.marginRight = '5px'
                  iWrapper.style.flex = '1'
                  iWrapper.style.minWidth = '0' // Allow shrinking

                  let iInput
                  if (ifield.type === 'select') {
                    iInput = document.createElement('select')
                    iInput.style.width = '100%'
                    iInput.style.boxSizing = 'border-box'
                    if (ifield.options) {
                      ifield.options.forEach(opt => {
                        const o = document.createElement('option')
                        const isObj = typeof opt === 'object' && opt !== null
                        o.value = isObj ? opt.value : opt
                        o.textContent = isObj ? opt.label : opt
                        iInput.appendChild(o)
                      })
                    }
                    iInput.value = tempObj[ifield.name] || ifield.default || (ifield.options ? ifield.options[0] : '')
                  } else if (ifield.type === 'textarea') {
                    iInput = document.createElement('textarea')
                    iInput.style.width = '100%'
                    iInput.style.minHeight = '40px'
                    iInput.style.fontFamily = 'monospace'
                    iInput.value = tempObj[ifield.name] || ''
                  } else if (ifield.type === 'color') {
                    iInput = document.createElement('div')
                    iInput.style.display = 'flex'
                    iInput.style.gap = '2px'
                    iInput.style.width = '100%'

                    const txt = document.createElement('input')
                    txt.type = 'text'
                    txt.value = tempObj[ifield.name] || ''
                    txt.style.flex = '1'
                    txt.style.minWidth = '0'
                    txt.style.boxSizing = 'border-box'
                    // Override global CSS that forces width: 100%
                    txt.style.setProperty('width', 'auto', 'important')

                    const pickerWrapper = document.createElement('div')
                    pickerWrapper.style.position = 'relative'
                    pickerWrapper.style.width = '24px'
                    pickerWrapper.style.height = '24px'
                    pickerWrapper.style.flexShrink = '0'
                    pickerWrapper.style.display = 'flex'
                    pickerWrapper.style.alignItems = 'center'
                    pickerWrapper.style.justifyContent = 'center'

                    const picker = document.createElement('input')
                    picker.type = 'color'
                    picker.style.position = 'absolute'
                    picker.style.top = '0'
                    picker.style.left = '0'
                    picker.style.width = '100%'
                    picker.style.height = '100%'
                    picker.style.opacity = '0'
                    picker.style.cursor = 'pointer'
                    picker.style.setProperty('padding', '0', 'important')
                    picker.style.setProperty('width', '100%', 'important')
                    picker.style.setProperty('border', 'none', 'important')

                    const paletteIcon = document.createElement('div')
                    paletteIcon.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r=".5"/><circle cx="17.5" cy="10.5" r=".5"/><circle cx="8.5" cy="7.5" r=".5"/><circle cx="6.5" cy="12.5" r=".5"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.92 0 1.76-.74 1.76-1.67 0-.44-.19-.85-.49-1.16-.3-.3-.48-.72-.48-1.17 0-.93.75-1.68 1.68-1.68h2.06c4.68 0 8.47-3.79 8.47-8.47C25 5.99 19.17 2 12 2z"/></svg>'
                    paletteIcon.style.color = 'var(--muted)'
                    paletteIcon.style.pointerEvents = 'none'

                    pickerWrapper.appendChild(paletteIcon)
                    pickerWrapper.appendChild(picker)

                    // A trailing pipe means fill only. A leading pipe means stroke only.
                    const initial = txt.value.split('|').find(Boolean)
                    if (/^#[0-9a-f]{6}$/i.test(initial)) picker.value = initial
                    picker.onchange = () => {
                      const [fill, stroke] = txt.value.split('|')
                      if (stroke === undefined) txt.value = picker.value
                      else if (stroke) txt.value = fill + '|' + picker.value
                      else txt.value = picker.value + '|'
                      txt.dispatchEvent(new Event('change'))
                    }

                    txt.onchange = (e) => {
                      tempObj[ifield.name] = e.target.value
                      // Update picker if valid hex
                      if (e.target.value.match(/^#[0-9A-Fa-f]{6}$/)) {
                        picker.value = e.target.value
                      }
                      // Save Logic (duplicated from default input change)
                      if (field.separator) {
                        let str = ''
                        if (field.separator === '=') {
                          str = `${tempObj[field.itemFields[0].name]}=${tempObj[field.itemFields[1].name]}`
                        } else {
                          str = field.itemFields.map(f => tempObj[f.name]).join(field.separator)
                        }
                        items[idx] = str
                      }
                      this.save()
                    }

                    iInput.appendChild(txt)
                    iInput.appendChild(pickerWrapper)

                    txt.placeholder = ifield.label || ''
                    txt.title = ifield.label || ''
                  } else {
                    iInput = document.createElement('input')
                    iInput.type = 'text'
                    iInput.value = tempObj[ifield.name] || ''
                    iInput.style.width = '100%'
                    iInput.style.boxSizing = 'border-box'
                  }

                  if (ifield.type !== 'color') {
                    iInput.placeholder = ifield.label || ''
                    iInput.title = ifield.label || ''
                    iInput.onchange = (e) => {
                      let val = e.target.value
                      if (ifield.type === 'select') {
                        const opt = ifield.options.find(o =>
                          (typeof o === 'object' ? String(o.value) : String(o)) === val
                        )
                        if (opt && typeof opt === 'object') {
                          val = opt.value
                        }
                      }
                      tempObj[ifield.name] = val

                      if (field.itemType === 'string') {
                        items[idx] = e.target.value
                      } else if (field.separator) {
                        // Reconstruct string
                        let str = ''
                        if (field.separator === '=') {
                          str = `${tempObj[field.itemFields[0].name]}=${tempObj[field.itemFields[1].name]}`
                        } else {
                          str = field.itemFields.map(f => tempObj[f.name]).join(field.separator)
                        }
                        items[idx] = str
                      }
                      this.save()
                    }
                  }
                  iWrapper.appendChild(ifield.type === 'tag' ? makeTagField(iInput) : iInput)
                  itemRow.appendChild(iWrapper)
                })

                const removeBtn = document.createElement('button')
                removeBtn.textContent = '×'
                removeBtn.setAttribute('aria-label', 'Remove rule')
                removeBtn.style.color = 'red'
                removeBtn.onclick = () => {
                  items.splice(idx, 1)
                  anim[field.name] = items
                  this.save()
                  renderItems()
                }
                itemRow.appendChild(removeBtn)
                input.appendChild(itemRow)
              })

              const addBtn = document.createElement('button')
              addBtn.textContent = '+ Add Rule'
              addBtn.style.fontSize = '0.8em'
              addBtn.onclick = () => {
                // the rows of a new list go to the animation itself
                if (!anim[field.name]) anim[field.name] = items

                if (field.itemType === 'string') {
                  items.push('')
                } else if (field.separator) {
                  items.push(field.separator)
                } else {
                  const newItem = {}
                  // Initialize with empty strings
                  field.itemFields.forEach(f => {
                    newItem[f.name] = ''
                    // "Repeat the last value of tag field previously entered"
                    if (f.name === 'tag' && items.length > 0) {
                      const lastItem = items[items.length - 1]
                      let lastTagVal = ''

                      // Handle string format (separator) vs object format
                      if (typeof lastItem === 'string') {
                        // If previous item was string, parse it to find tag
                        // We can't easily parse generic separator strings without knowing the position of 'tag',
                        // but for object-based items (which is what we are pushing now), this block shouldn't be hit often
                        // unless we are mixing formats.
                        // For robustness, let's assume we are mostly dealing with objects in 'anim[field.name]'
                        // OR we blindly try to match if we can.
                      } else {
                        // Object format
                        lastTagVal = lastItem.tag || ''
                      }

                      if (lastTagVal) newItem[f.name] = lastTagVal
                    }
                  })
                  anim[field.name].push(newItem)
                }
                this.save()
                renderItems()
              }
              input.appendChild(addBtn)
            }
            renderItems()
          } else if (field.type === 'textarea') {
            input = document.createElement('textarea')
            input.style.height = '100px'
            input.style.fontFamily = 'monospace'
          } else if (field.type === 'checkbox') {
            input = document.createElement('input')
            input.type = 'checkbox'
          } else {
            input = document.createElement('input')
            input.type = field.type === 'number' ? 'number' : 'text'
          }

          if (field.type !== 'list') {
            if (field.type === 'checkbox') {
              input.checked = Number(anim[field.name] ?? field.default) === 1
              input.style.cursor = 'pointer'
              input.onchange = (e) => {
                anim[field.name] = e.target.checked ? 1 : 0
                this.save()
              }
            } else {
              input.value = anim[field.name] ?? field.default ?? ''
              input.style.width = '100%'
              input.onchange = (e) => {
                let val = e.target.value
                if (field.type === 'select') {
                  const opt = field.options.find(o =>
                    (typeof o === 'object' ? String(o.value) : String(o)) === val
                  )
                  if (opt && typeof opt === 'object') {
                    val = opt.value
                  }
                }
                if (anim.attr === 'get' && field.name === 'align' && this.currentElem.localName === 'text') {
                  setGetAlignment(this.editor.svgCanvas, val)
                  return
                }
                anim[field.name] = val
                this.save()
              }
            }
          }

          if (field.type !== 'list') {
            input.id = 'animation-' + index + '-' + field.name
            label.htmlFor = input.id
          }
          row.appendChild(label)
          row.appendChild(field.type === 'tag' ? makeTagField(input) : input)
          wrapper.appendChild(row)
        })
      } else {
        wrapper.appendChild(document.createTextNode(`Unknown attribute: ${anim.attr}`))
      }

      // WebSAGE reads the display format from the text itself. Keep rich text intact.
      if (anim.attr === 'get' && this.currentElem.localName === 'text') {
        const text = this.currentElem
        const target = text.children.length === 0 ? text : text.children.length === 1 && text.firstElementChild.localName === 'tspan' ? text.firstElementChild : null
        if (target && !target.children.length) {
          const format = document.createElement('input')
          format.type = 'text'
          format.value = target.textContent
          format.placeholder = '%5.1f or OFF|ON|FAILED'
          const label = document.createElement('label')
          label.textContent = 'Display format'
          label.append(format)
          wrapper.append(label)
          format.onchange = () => {
            const old = target.textContent
            if (!format.value.trim() || old === format.value) {
              format.value = old
              return
            }
            target.textContent = format.value
            const c = this.editor.svgCanvas
            c.addCommandToHistory(new c.history.ChangeElementCommand(target, { '#text': old }, 'Display format'))
            c.call('changed', [text])
            c.selectOnly([text], true)
          }
        }
      }
      content.appendChild(wrapper)
    })

    // Add New Button
    const addWrapper = document.createElement('div')
    addWrapper.style.display = 'flex'
    addWrapper.style.gap = '8px'
    const typeSelect = document.createElement('select')
    typeSelect.style.flex = '1'
    typeSelect.style.minWidth = '0'

    const existingAttrs = new Set(this.animations.map(a => a.attr))
    let hasOptions = false

    Object.keys(scadaDefinitions).forEach(k => {
      if (!existingAttrs.has(k)) {
        const tagName = (this.currentElem?.tagName || '').toLowerCase()

        // Filter: Clone/Faceplate should only be available for group objects
        if (k === 'clone' && tagName !== 'g') {
          return
        }

        // Filter: Text and Get attribute should only be available for text objects
        if ((k === 'text' || k === 'get') && tagName !== 'text') {
          return
        }

        // Filter: Zoom should not be available for text objects
        if (k === 'zoom' && tagName === 'text') {
          return
        }

        // Filter: Bar Graph should only be available for rect objects
        if (k === 'bar' && tagName !== 'rect') {
          return
        }

        // Filter: Color should not be available for group objects
        if (tagName === 'g' && k === 'color') {
          return
        }

        const opt = document.createElement('option')
        opt.value = k
        opt.textContent = scadaDefinitions[k].label
        typeSelect.appendChild(opt)
        hasOptions = true
      }
    })

    const addBtn = document.createElement('button')
    addBtn.textContent = '+ Add animation'
    addBtn.className = 'primary'
    typeSelect.setAttribute('aria-label', 'Animation type')
    addBtn.style.whiteSpace = 'nowrap'
    addBtn.style.padding = '8px 12px'
    addBtn.style.fontWeight = '600'

    if (!hasOptions) {
      typeSelect.style.display = 'none'
      addBtn.disabled = true
      addBtn.textContent = 'Done (All Added)'
      addBtn.style.background = '#eee'
      addBtn.style.border = '1px solid #ccc'
      addBtn.style.color = '#888'
    }

    addBtn.onclick = () => {
      if (typeSelect.value) {
        const newAttr = typeSelect.value
        const newAnim = { attr: newAttr }

        // "Repeat the value of the last entered attribute"
        // If there is at least one existing animation, try to carry over values
        if (this.animations.length > 0) {
          const lastAnim = this.animations[this.animations.length - 1]
          const def = scadaDefinitions[newAttr]

          if (def && def.fields) {
            def.fields.forEach(field => {
              // If the last animation defines this field, copy it
              if (lastAnim[field.name] !== undefined) {
                // Avoid copying incompatible lists across different types (e.g. don't copy Color rules to Script list)
                // Only copy lists if we are adding the same type of animation, or if we explicitly decide it's safe (which it usually isn't for lists)
                if (field.type === 'list' && lastAnim.attr !== newAttr) {
                  return
                }

                const val = lastAnim[field.name]
                // Deep copy objects/arrays
                if (typeof val === 'object' && val !== null) {
                  newAnim[field.name] = JSON.parse(JSON.stringify(val))
                } else {
                  newAnim[field.name] = val
                }
              }
            })
          }
        }

        if (newAttr === 'get') newAnim.align = getTextAlignment(this.currentElem)
        this.animations.push(newAnim)
        this.save()
        this.renderForm()
      }
    }

    addWrapper.appendChild(typeSelect)
    addWrapper.appendChild(addBtn)
    content.appendChild(addWrapper)

    // Event listeners for remove
    content.querySelectorAll('.remove-btn').forEach(btn => {
      btn.onclick = (e) => {
        const idx = parseInt(e.target.dataset.index)
        this.animations.splice(idx, 1)
        this.save()
        this.renderForm()
      }
    })
  }

  save () {
    if (!this.currentElem) return
    const str = serializeXSAC(this.animations)
    const canvas = this.editor.svgCanvas
    const ns = 'http://www.inkscape.org/namespaces/inkscape'
    const previous = this.currentElem.getAttributeNS(ns, 'label')
    if (str === previous) return
    if (str) this.currentElem.setAttributeNS(ns, 'inkscape:label', str)
    else this.currentElem.removeAttributeNS(ns, 'label')
    canvas.addCommandToHistory(new canvas.history.ChangeElementCommand(
      this.currentElem, { 'inkscape:label': previous }, 'SCADA animation'
    ))
    canvas.call('changed', [this.currentElem])
  }
}
