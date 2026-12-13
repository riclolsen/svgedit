import { sourceTools } from '../../dialogs/sourceTools.js'

export class CodeEditorUI {
  constructor (editor) {
    this.editor = editor
    this.container = null
    this.drafts = new WeakMap()
    this.currentElem = null
  }

  init () {
    if (this.container) return
    const div = document.createElement('div')
    div.id = 'code_editor_panel'
    div.className = 'source-pane'
    div.setAttribute('role', 'dialog')
    div.setAttribute('aria-label', 'Element source')
    div.style.cssText = `
      position:fixed; left:50%; top:50%; transform:translate(-50%, -50%);
      width:min(760px,94vw); height:min(590px,88dvh); box-sizing:border-box;
      border:1px solid var(--border-color); border-radius:10px; padding:16px;
      box-shadow:0 20px 60px #0007; z-index:6000; display:none; overflow:auto;
      resize:both; min-width:min(320px,94vw); min-height:260px; max-width:98vw; max-height:96dvh`
    div.innerHTML = `
      <style>
        #code_editor_header { cursor:move }
        #code_editor_status { color:var(--accent); overflow-wrap:anywhere }
        #code_editor_apply { color:#072336; background:var(--accent); font-weight:600 }
      </style>
      <header id="code_editor_header">
        <strong>Element source</strong><span id="code_editor_status"></span>
        <button id="code_editor_close" aria-label="Close">×</button>
      </header>
      <textarea id="code_editor_textarea" aria-label="Element source code" spellcheck="false"></textarea>
      <footer>
        <button id="code_editor_cancel">Cancel</button>
        <button id="code_editor_apply" title="Ctrl + Enter">Apply changes</button>
      </footer>`
    document.body.append(div)
    this.container = div
    this.text = div.querySelector('textarea')
    this.tools = sourceTools(div, () => this.apply())
    div.querySelector('#code_editor_close').onclick = () => this.hide()
    div.querySelector('#code_editor_cancel').onclick = () => this.hide()
    div.querySelector('#code_editor_apply').onclick = () => this.apply()
    div.onkeydown = e => {
      if (e.key === 'Escape') this.hide()
    }
    this.makeDraggable(div, div.querySelector('#code_editor_header'))
  }

  makeDraggable (el, header) {
    let pos1 = 0; let pos2 = 0; let pos3 = 0; let pos4 = 0
    header.onmousedown = (e) => {
      if (e.target.closest('button')) return
      e.preventDefault()
      pos3 = e.clientX
      pos4 = e.clientY
      document.onmouseup = () => {
        document.onmouseup = null
        document.onmousemove = null
      }
      document.onmousemove = (e) => {
        if (e.target.closest('button')) return
        e.preventDefault()
        pos1 = pos3 - e.clientX
        pos2 = pos4 - e.clientY
        pos3 = e.clientX
        pos4 = e.clientY
        el.style.top = (el.offsetTop - pos2) + 'px'
        el.style.left = (el.offsetLeft - pos1) + 'px'
      }
    }
  }

  show () {
    if (!this.container) this.init()
    this.container.style.display = 'flex'
    this.updateFromSelection()
  }

  hide () {
    if (this.currentElem) this.drafts.delete(this.currentElem)
    this.currentElem = null
    if (this.container) this.container.style.display = 'none'
  }

  updateFromSelection () {
    if (!this.container || this.container.style.display === 'none') return

    const selected = this.editor.svgCanvas.getSelectedElements()
    if (this.currentElem && this.tools.modified) {
      if (selected?.length === 1 && selected[0] === this.currentElem) return
      this.drafts.set(this.currentElem, this.text.value)
    }
    if (!selected || selected.length !== 1 || !selected[0]) {
      this.currentElem = null
      this.text.disabled = true
      this.tools.load('')
      this.container.querySelector('#code_editor_status').textContent = 'Select one object on the canvas'
      this.container.querySelector('#code_editor_apply').disabled = true
      return
    }

    this.currentElem = selected[0]
    const canvas = this.editor.svgCanvas
    this.text.disabled = false
    this.tools.load(canvas.svgToString(this.currentElem, 0), this.drafts.get(this.currentElem))
    this.drafts.delete(this.currentElem)
    this.container.querySelector('#code_editor_status').textContent = `<${this.currentElem.localName}> · #${this.currentElem.id}`
    this.container.querySelector('#code_editor_apply').disabled = false
  }

  apply () {
    if (!this.currentElem || !this.currentElem.isConnected) return
    const xmlString = this.container.querySelector('#code_editor_textarea').value.trim()

    const canvas = this.editor.svgCanvas
    const nsAttrs = Object.entries(canvas.NS).map(([name, uri]) => {
      if (name === 'HTML' || name === 'MATH' || name === 'XMLNS' || name === 'SVG') return ''
      return `xmlns:${name.toLowerCase()}="${uri}"`
    }).join(' ')

    // Ensure we have a valid SVG context for parsing snippets with proper namespaces
    const wrappedXml = `<svg xmlns="${canvas.NS.SVG}" ${nsAttrs}>${xmlString}</svg>`

    const root = this.tools.parse(wrappedXml)
    if (!root) return
    if (root.childElementCount !== 1 || Array.from(root.childNodes).some(n => n.nodeType === 3 && n.textContent.trim())) {
      return this.tools.error('Enter exactly one SVG element.')
    }
    const newElem = root.firstElementChild
    canvas.sanitizeSvg(newElem)
    if (newElem.parentNode !== root || newElem.namespaceURI !== canvas.NS.SVG) {
      return this.tools.error('Unsupported SVG element.')
    }
    if (!newElem.id) newElem.id = this.currentElem.id
    const existing = canvas.getSvgContent().getElementById(newElem.id)
    if (existing && existing !== this.currentElem) return this.tools.error('This ID is already in use.')
    const { BatchCommand, RemoveElementCommand, InsertElementCommand } = canvas.history

    // Use the document context from the canvas to avoid namespace issues
    const importedElem = canvas.getDOMDocument().importNode(newElem, true)

    const parent = this.currentElem.parentNode
    const nextSibling = this.currentElem.nextSibling

    // Perform the swap in DOM
    parent.insertBefore(importedElem, nextSibling)
    const oldElem = this.currentElem
    oldElem.remove()

    const batchCmd = new BatchCommand('Edit SVG Code')
    // For RemoveElementCommand, we provide the old parent/sibling
    batchCmd.addSubCommand(new RemoveElementCommand(oldElem, nextSibling, parent))
    // For InsertElementCommand, we must have the element in the DOM so it can find its parent/sibling
    batchCmd.addSubCommand(new InsertElementCommand(importedElem))

    canvas.undoMgr.addCommandToHistory(batchCmd)

    this.currentElem = null
    canvas.selectOnly([importedElem], true)
    this.updateFromSelection()
    canvas.call('changed', [importedElem])
  }
}
