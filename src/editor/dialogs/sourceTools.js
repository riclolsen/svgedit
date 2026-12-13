// Shared by the document dialog (shadow DOM) and the selected-element editor.
export function sourceTools (root, apply) {
  const text = root.querySelector('textarea')
  text.wrap = 'off'
  text.insertAdjacentHTML('beforebegin', `
    <style>
      .source-pane { display:flex; flex-direction:column; gap:10px; color-scheme:dark; font:13px var(--studio-font); color:var(--text-color); background:var(--panel); }
      .source-pane :is(header,footer,.source-search) { display:flex; align-items:center; gap:7px; flex-wrap:wrap }
      .source-pane header strong { font-size:16px; margin-right:auto }
      .source-pane :is(button,input) { font:inherit; color:inherit; background:var(--input-color); border:1px solid var(--border-color); border-radius:5px; padding:7px 10px }
      .source-pane button { cursor:pointer; background:#283644 }
      .source-pane button:hover { border-color:var(--accent) }
      .source-pane button:disabled { opacity:.45; cursor:default }
      .source-pane .source-search input { flex:1; min-width:90px; width:140px }
      .source-pane .source-body { display:flex; flex:1; min-height:110px; border:1px solid var(--border-color); border-radius:6px; overflow:hidden; background:#101923 }
      .source-pane .source-body:focus-within { border-color:var(--accent) }
      .source-pane .source-body :is(pre,textarea) { font:14px/22px ui-monospace,Consolas,monospace; margin:0; padding:10px; border:0; border-radius:0; tab-size:2; box-sizing:border-box }
      .source-pane .source-body pre { overflow:hidden; color:var(--muted); text-align:right; user-select:none; background:#192637; min-width:44px; padding-bottom:40px }
      .source-pane .source-body textarea { flex:1; min-width:0; resize:none; background:transparent; color:#deebf8; outline:none; caret-color:var(--accent); white-space:pre; overflow:auto }
      .source-pane .source-body textarea[wrap=soft] { white-space:pre-wrap; overflow-wrap:anywhere }
      .source-pane .source-info { display:flex; justify-content:space-between; gap:12px; color:var(--muted); font-size:12px }
      .source-pane .source-info output { color:var(--accent); overflow-wrap:anywhere; max-height:4em; overflow:auto }
      .source-pane .source-info .error { color:#ffaaa4 }
      .source-pane .source-info span { white-space:nowrap }
      .source-pane footer { justify-content:flex-end }
      .source-pane footer label { margin-right:auto }
      .source-pane button[aria-pressed=true] { color:var(--accent); border-color:var(--accent) }
    </style>
    <div class="source-search">
      <input type="search" aria-label="Find" placeholder="Find (Ctrl+F)" spellcheck="false">
      <button type="button" title="Previous match" aria-label="Previous match">↑</button>
      <button type="button" title="Next match" aria-label="Next match">↓</button>
      <input aria-label="Replace with" placeholder="Replace with" spellcheck="false">
      <button type="button">Replace all</button>
      <button type="button" aria-pressed="false">Wrap</button>
    </div>
    <div class="source-body"><pre aria-hidden="true"></pre></div>
    <div class="source-info"><input type="number" min="1" aria-label="Go to line" placeholder="Line" title="Go to line (Ctrl+G)" style="width:78px;padding:2px 6px"><output role="status"></output><span></span></div>`)
  const body = root.querySelector('.source-body')
  body.append(text)
  const gutter = body.querySelector('pre')
  const jump = root.querySelector('.source-info input')
  const status = root.querySelector('.source-info output')
  const position = root.querySelector('.source-info span')
  const [find, replacement] = root.querySelectorAll('.source-search input')
  const [previous, next, replace, wrap] = root.querySelectorAll('.source-search button')
  const message = (value, error = false) => {
    status.classList.toggle('error', error)
    status.textContent = value
  }
  let original = ''
  let lines = 0
  const cursor = () => {
    const before = text.value.slice(0, text.selectionStart)
    position.textContent = 'Ln ' + before.split('\n').length + ', Col ' + (before.length - before.lastIndexOf('\n')) + ' · ' + lines + ' lines'
  }
  const update = () => {
    const count = text.value.split('\n').length
    if (lines !== count) {
      lines = count
      jump.max = lines
      gutter.textContent = Array.from({ length: lines }, (_, i) => i + 1).join('\n')
    }
    gutter.scrollTop = text.scrollTop
    message(text.value === original ? '' : 'Modified')
    cursor()
  }
  text.oninput = update
  text.onselectionchange = cursor
  text.onscroll = () => { gutter.scrollTop = text.scrollTop }
  const select = (start, length = 0) => {
    text.focus()
    text.setSelectionRange(start, start + length)
    if (!gutter.hidden) text.scrollTop = (text.value.slice(0, start).split('\n').length - 1) * 22 - text.clientHeight / 3
    cursor()
  }
  jump.onkeydown = e => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    if (!jump.value || !jump.reportValidity()) return
    let start = 0
    for (let line = 1; line < jump.valueAsNumber; line++) start = text.value.indexOf('\n', start) + 1
    select(start)
  }
  const search = backwards => {
    const query = find.value
    if (!query) return find.focus()
    const value = text.value
    let start = backwards
      ? (text.selectionStart ? value.lastIndexOf(query, text.selectionStart - 1) : -1)
      : value.indexOf(query, text.selectionEnd)
    if (start < 0) start = backwards ? value.lastIndexOf(query) : value.indexOf(query)
    if (start < 0) return message('No matches')
    select(start, query.length)
    message('Match selected')
  }
  previous.onclick = () => search(true)
  next.onclick = () => search(false)
  find.onkeydown = e => {
    if (e.key === 'Enter') {
      e.preventDefault()
      search(e.shiftKey)
    }
  }
  replace.onclick = () => {
    if (!find.value) return find.focus()
    if (text.disabled) return
    const parts = text.value.split(find.value)
    if (parts.length === 1) return message('No matches')
    text.focus()
    text.select()
    // Native insertion keeps the replacement in the textarea undo history.
    if (!document.execCommand('insertText', false, parts.join(replacement.value))) {
      text.value = parts.join(replacement.value)
    }
    update()
    message('Replaced ' + (parts.length - 1) + ' matches')
  }
  wrap.onclick = () => {
    gutter.hidden = !gutter.hidden
    text.wrap = gutter.hidden ? 'soft' : 'off'
    wrap.setAttribute('aria-pressed', String(gutter.hidden))
    text.focus()
  }
  root.addEventListener('keydown', e => {
    if (!e.ctrlKey && !e.metaKey) return
    if (e.key.toLowerCase() === 'g') {
      e.preventDefault()
      jump.focus()
      jump.select()
    } else if (e.key.toLowerCase() === 'f') {
      e.preventDefault()
      const selection = text.value.slice(text.selectionStart, text.selectionEnd)
      if (selection && !selection.includes('\n')) find.value = selection
      find.focus()
      find.select()
    } else if (e.key === 'Enter' || e.key.toLowerCase() === 's') {
      e.preventDefault()
      apply()
    }
  })
  return {
    get modified () { return original !== text.value },
    load (value, draft) {
      original = value
      text.value = draft ?? value
      jump.value = ''
      text.setSelectionRange(0, 0)
      text.scrollTop = text.scrollLeft = 0
      update()
    },
    error: value => message(value, true),
    parse (xml) {
      const doc = new DOMParser().parseFromString(xml, 'image/svg+xml')
      const error = doc.querySelector('parsererror')
      if (error || doc.documentElement.localName !== 'svg') {
        message(error?.querySelector('div')?.textContent || error?.textContent || 'Expected an SVG root element.', true)
        return null
      }
      return doc.documentElement
    }
  }
}
