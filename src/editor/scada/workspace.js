import { makeTagField } from './tagBrowser.js'
import { parseXSAC, serializeXSAC } from './xsacParser.js'
import { bindingDefinition } from './scadaDefinitions.js'

const inkscape = 'http://www.inkscape.org/namespaces/inkscape'
const svg = 'http://www.w3.org/2000/svg'

const translation = point => `translate(${Math.round(point.x)} ${Math.round(point.y)})`

// Reuse the same geometry in the picker and the saved SVG.
const symbols = {
  pump: 'M0 -21A21 21 0 1 1 0 21A21 21 0 1 1 0 -21Z M-7 -11L12 0L-7 11Z',
  valve: 'M-24 -13L0 0L-24 13Z M24 -13L0 0L24 13Z M-2 0V-16H-10V-20H10V-16H2V0Z',
  breaker: 'M-15 -15H15V15H-15Z M-2 -15V-24H2V-15Z M-2 15V24H2V15Z M-10 -7L-7 -10L0 -3L7 -10L10 -7L3 0L10 7L7 10L0 3L-7 10L-10 7L-3 0Z',
  alarm: 'M0 -23L25 20H-25Z M-2 -8H2V6H-2Z M-2 10H2V14H-2Z'
}

const preview = kind => `<svg class="widget-symbol" viewBox="-27 -27 54 54"><path fill-rule="evenodd" d="${symbols[kind]}"/></svg>`
const formats = { value: '%5.1f', state: 'OFF|ON|FAILED', flow: 'u^%5.1f', link: 'OFFLINE|ONLINE|UNKNOWN' }

const widgets = {
  value: ['Numeric value', '<strong>42.8</strong>'],
  lamp: ['Status light', '<i class="lamp"></i>'],
  bar: ['Level bar', '<i class="level"></i>'],
  state: ['State text', '<em>ON</em>'],
  gauge: ['Ring gauge', '<svg class="chart-icon" viewBox="0 0 32 32"><circle cx="16" cy="16" r="12" stroke="#415469"/><circle cx="16" cy="16" r="12" stroke-dasharray="52 76" transform="rotate(-90 16 16)"/></svg>', 'Live ring and numeric value in the viewer'],
  plot: ['Trend plot', '<svg class="chart-icon" viewBox="0 0 40 32"><path stroke-width="2.5" d="M2 25L10 15L17 20L26 6L32 13L38 7"/></svg>', 'Scrolling history and live values in the viewer'],
  flow: ['Flow value', '<strong>↑ 5.2</strong>', 'Signed numeric value with a direction arrow'],
  link: ['Link status', '<em>ONLINE</em>', 'Digital tag showing offline, online or unknown'],
  pump: ['Pump', preview('pump'), 'Digital run status'],
  valve: ['Valve', preview('valve'), 'Digital valve status'],
  breaker: ['Breaker', preview('breaker'), 'Digital breaker status'],
  alarm: ['Alarm flag', preview('alarm'), 'Red on alarm, amber on failure']
}

function widgetDefinition (kind, tag, { min = 0, max = 100, thickness = 25, seconds = 1800 } = {}) {
  if (kind === 'gauge') {
    return {
      element: 'rect',
      attr: { x: -60, y: -60, width: 120, height: 120, rx: 60, fill: '#0891b2' },
      binding: { attr: 'set', tag: '#arc', src: tag, prompt: [min, max, 100 - thickness].join(','), type: 'Data', align: 'Right' }
    }
  }
  if (kind === 'plot') {
    return {
      element: 'rect',
      attr: { x: -110, y: -50, width: 220, height: 100, fill: '#132334', stroke: '#22b6cc', 'stroke-width': 2 },
      binding: { attr: 'open', istag: 1, src: tag, width: seconds, y: min, height: max - min, x: 0, type: '_self' }
    }
  }
  if (kind === 'bar') {
    return { element: 'rect', attr: { x: -13, y: -50, width: 26, height: 100, fill: '#0891b2' }, binding: { attr: 'bar', tag, min, max } }
  }
  if (kind === 'lamp' || symbols[kind]) {
    const alarm = kind === 'alarm'
    const list = [
      { tag, data: '1', param: '#64748b|' },
      { tag, data: alarm ? 'a' : '2', param: alarm ? '#dc2626|' : '#10b981|' },
      { tag, data: 'f', param: '#f59e0b|' }
    ]
    const binding = { attr: 'color', tag, list }
    if (kind === 'lamp') return { element: 'circle', attr: { cx: 0, cy: 0, r: 14, fill: '#10b981' }, binding }
    return {
      element: 'path',
      attr: { d: symbols[kind], 'fill-rule': 'evenodd', fill: alarm ? '#64748b' : '#10b981' },
      binding
    }
  }
  return {
    element: 'text',
    attr: { x: 0, y: 7, 'font-size': 20, 'font-family': 'monospace', 'text-anchor': 'middle', fill: '#087e98' },
    format: formats[kind],
    binding: { attr: 'get', tag, align: 'Center', type: 'Good' }
  }
}

function bindingIndex (canvas) {
  const rows = []
  const drawing = canvas.getCurrentDrawing()
  const layers = new Map(drawing.all_layers.map(layer => [layer.getGroup(), layer.getName()]))
  for (const elem of canvas.getSvgContent().querySelectorAll('[*|label]')) {
    const label = elem.getAttributeNS(inkscape, 'label')
    if (!label?.trimStart().startsWith('{') || layers.has(elem) || elem.closest('defs, symbol')) continue
    const layer = elem.closest('g.layer')
    if (!layers.has(layer)) continue
    const actions = parseXSAC(label).filter(item => typeof item?.attr === 'string')
    if (!actions.length) continue
    const tags = new Set()
    for (const action of actions) {
      if (action.attr === 'set' && action.tag === '#arc') tags.add(action.src)
      else if (action.attr === 'open' && Number(action.istag)) tags.add(String(action.src).split('|')[0])
      else if (action.tag) tags.add(action.tag)
      if (Array.isArray(action.list)) {
        for (const rule of action.list) if (rule?.tag) tags.add(rule.tag)
      }
    }
    const types = actions.map(action => bindingDefinition(action)?.label || action.attr)
    rows.push({ elem, layer, name: layers.get(layer), tags: [...tags].join(', '), types: types.join(', ') })
  }
  return rows
}

export class Workspace {
  constructor (editor, ui) {
    this.editor = editor
    this.canvas = editor.svgCanvas
    this.ui = ui
    const host = document.getElementById('scada_workspace')
    host.innerHTML = `
      <div id="binding_editor"></div>
      <section id="widget_library">
        <h3>Insert widget</h3>
        <div class="widget-grid"></div>
        <form hidden id="widget_form">
          <label for="widget_tag"></label>
          <fieldset hidden disabled id="widget_range">
            <label>Minimum<input name="min" type="number" step="any" required value="0"></label>
            <label>Maximum<input name="max" type="number" step="any" required value="100"></label>
            <label>Ring thickness (%)<input name="thickness" type="number" min="1" max="75" required value="25"></label>
            <label>Window (seconds)<input name="seconds" type="number" min="1" required value="1800"></label>
          </fieldset>
          <small hidden id="chart_hint">The viewer renders live data inside this shape.</small>
          <div class="widget-actions"><button type="button">Cancel</button><button class="primary">Insert</button></div>
        </form>
      </section>
      <section id="binding_browser">
        <h3>Bindings <span id="binding_count">0</span></h3>
        <div class="binding-filter"><svg viewBox="0 0 24 24"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
          <input type="search" aria-label="Filter bindings" placeholder="Find tag, object or layer">
        </div>
        <div id="binding_results"></div>
      </section>
      <p id="binding_notice" role="status"></p>`
    this.host = host
    const form = host.querySelector('form')
    const tag = document.createElement('input')
    tag.id = 'widget_tag'
    tag.required = true
    tag.placeholder = 'Enter or browse a tag'
    form.querySelector('label').after(makeTagField(tag))
    const range = form.querySelector('fieldset')
    const { min, max, thickness, seconds } = form.elements
    range.oninput = () => max.setCustomValidity('')
    const grid = host.querySelector('.widget-grid')
    const choose = kind => {
      this.kind = kind
      form.hidden = !kind
      this.notice('')
      for (const button of grid.children) button.setAttribute('aria-pressed', String(button.dataset.kind === kind))
      if (!kind) return
      range.hidden = range.disabled = !['bar', 'gauge', 'plot'].includes(kind)
      thickness.disabled = thickness.parentElement.hidden = kind !== 'gauge'
      seconds.disabled = seconds.parentElement.hidden = kind !== 'plot'
      form.querySelector('small').hidden = kind !== 'gauge' && kind !== 'plot'
      form.querySelector('label').textContent = widgets[kind][0] + ' tag'
      tag.focus()
      tag.select()
    }
    for (const [kind, [name, icon, hint]] of Object.entries(widgets)) {
      const button = document.createElement('button')
      button.dataset.kind = kind
      button.title = hint || name
      button.innerHTML = `<span aria-hidden="true">${icon}</span>${name}`
      button.onclick = () => choose(kind)
      grid.append(button)
    }
    form.querySelector('.widget-actions button').onclick = () => choose(null)
    form.onsubmit = e => {
      e.preventDefault()
      if (!tag.value.trim()) return tag.focus()
      if (!range.disabled && max.valueAsNumber <= min.valueAsNumber) {
        max.setCustomValidity('Maximum must be greater than minimum.')
        max.reportValidity()
        return
      }
      const options = Object.fromEntries(Array.from(new FormData(form), ([key, value]) => [key, Number(value)]))
      if (this.insert(this.kind, tag.value.trim(), options)) choose(null)
    }
    this.search = host.querySelector('[type=search]')
    this.search.oninput = () => this.renderResults()
    const tab = document.getElementById('tool_scada')
    tab.hidden = false
    editor.layersPanel.toggleSidePanel(editor.configObj.curConfig.showlayers)
    tab.onclick = () => {
      editor.layersPanel.toggleSidePanel(false)
      this.ui.show()
      this.refresh()
    }
    this.refresh()
  }

  notice (text) {
    this.host.querySelector('#binding_notice').textContent = text
  }

  insert (kind, tag, options) {
    const c = this.canvas
    const drawing = c.getCurrentDrawing()
    const layer = drawing.getCurrentLayer()
    if (drawing.isLayerLocked() || !layer.getClientRects().length || getComputedStyle(layer).visibility !== 'visible') {
      this.notice('Select a visible, unlocked layer to insert a widget.')
      return false
    }
    const parent = c.getCurrentGroup() || layer
    const area = this.editor.workarea.getBoundingClientRect()
    const bounds = document.getElementById('canvasBackground').getBoundingClientRect()
    const left = Math.max(area.left, bounds.left)
    const right = Math.min(area.right, bounds.right)
    const top = Math.max(area.top, bounds.top)
    const bottom = Math.min(area.bottom, bounds.bottom)
    if (left >= right || top >= bottom) {
      this.notice('Bring the page into view with Fit before inserting a widget.')
      return false
    }
    // Try the center first, then nearby free positions for consecutive inserts.
    const matrix = parent.getScreenCTM().inverse()
    const center = new DOMPoint((left + right) / 2, (top + bottom) / 2)
    const point = center.matrixTransform(matrix)
    const occupied = new Set(Array.from(parent.children, child => child.getAttribute('transform')))
    const step = c.getZoom()
    const chart = kind === 'gauge' || kind === 'plot'
    const offsets = chart
      ? [[0, 0], [0, 132], [0, -132], [232, 0], [-232, 0]]
      : [[0, 0], [0, 88], [0, -88], [140, 0], [-140, 0], [140, 88], [-140, 88], [140, -88], [-140, -88], [0, 176], [0, -176]]
    for (const [dx, dy] of offsets) {
      const x = center.x + dx * step
      const y = center.y + dy * step
      const marginX = (kind === 'plot' ? 112 : 80) * step
      const marginY = (kind === 'gauge' ? 62 : 52) * step
      if (x < left + marginX || x > right - marginX || y < top + marginY || y > bottom - marginY) continue
      const candidate = new DOMPoint(x, y).matrixTransform(matrix)
      if (!occupied.has(translation(candidate))) {
        point.x = candidate.x
        point.y = candidate.y
        break
      }
    }
    const { element, attr, binding, format } = widgetDefinition(kind, tag, options)
    const node = document.createElementNS(svg, element)
    node.id = c.getNextId()
    for (const [key, value] of Object.entries(attr)) node.setAttribute(key, value)
    node.setAttribute('transform', translation(point))
    node.setAttributeNS(inkscape, 'inkscape:label', serializeXSAC([binding]))
    if (format) {
      const span = document.createElementNS(svg, 'tspan')
      span.textContent = format
      node.append(span)
    }
    this.editor.leftPanel.clickSelect()
    parent.append(node)
    c.addCommandToHistory(new c.history.InsertElementCommand(node))
    c.call('changed', [node])
    c.selectOnly([node], true)
    this.ui.show()
    this.host.scrollTop = 0
    return true
  }

  reveal ({ elem, layer, name }) {
    const c = this.canvas
    const drawing = c.getCurrentDrawing()
    if (!elem.isConnected || drawing.getLayerByName(name) !== layer) return this.refresh()
    if (drawing.isLayerLocked(name) || !elem.getClientRects().length) {
      this.notice('Show and unlock ' + name + ' in Layers to select this object.')
      return
    }
    this.notice('')
    this.editor.leftPanel.clickSelect()
    c.setCurrentLayer(name)
    this.editor.layersPanel.populateLayers()
    if (elem.parentElement !== layer) c.setContext(elem.parentElement)
    c.selectOnly([elem], true)
    elem.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    this.ui.show()
    this.host.scrollTop = 0
  }

  refresh () {
    clearTimeout(this.timer)
    this.rows = bindingIndex(this.canvas)
    this.renderResults()
  }

  schedule () {
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.refresh(), 120)
  }

  renderResults () {
    const list = this.host.querySelector('#binding_results')
    const filter = this.search.value.trim().toLowerCase()
    const matches = this.rows.filter(row =>
      [row.tags, row.elem.id, row.name, row.types].some(value => value.toLowerCase().includes(filter)))
    this.host.querySelector('#binding_count').textContent = matches.length
    list.replaceChildren()
    if (!matches.length) {
      list.innerHTML = filter
        ? '<p>No matching bindings</p>'
        : `
        <div class="binding-empty"><svg viewBox="0 0 24 24"><path d="M9 15l6-6M7 12l-2 2a4 4 0 0 0 6 6l3-3M17 12l2-2a4 4 0 0 0-6-6l-3 3"/></svg>
        <b>No bindings yet</b><p>Insert a widget or select an object on the canvas to add an animation.</p></div>`
    }
    // Bound DOM size on large station displays. Filtering still searches every row.
    for (const row of matches.slice(0, 100)) {
      const button = document.createElement('button')
      button.className = 'binding-item'
      const title = document.createElement('b')
      title.textContent = row.tags || row.elem.id || row.elem.localName
      const detail = document.createElement('small')
      detail.textContent = [row.types, row.elem.id, row.name].filter(Boolean).join(' · ')
      button.append(title, detail)
      button.onclick = () => this.reveal(row)
      list.append(button)
    }
    if (matches.length > 100) {
      const note = document.createElement('p')
      note.textContent = 'Showing the first 100 results. Refine your search to narrow the list.'
      list.append(note)
    }
  }
}
