// Preview the canvas without invoking save/export, which can leave group
// editing, remove unused definitions and change the current selection.
export function showLivePreview (canvas) {
  const dialog = document.createElement('dialog')
  dialog.id = 'studio_live_preview'
  dialog.setAttribute('aria-label', 'SCADA live preview')
  dialog.innerHTML = `
    <header>
      <strong>Live preview</strong>
      <span role="status">Connecting…</span>
      <small>Current edits · Scripts isolated · Commands disabled</small>
      <button type="button" title="Close preview (Esc)">Back to editor</button>
    </header>
    <iframe title="Animated SCADA display"></iframe>`
  const frame = dialog.querySelector('iframe')
  const status = dialog.querySelector('[role=status]')
  const snapshot = canvas.getSvgContent().cloneNode(true)
  const { w, h } = canvas.getResolution()
  snapshot.removeAttribute('x')
  snapshot.removeAttribute('y')
  snapshot.setAttribute('width', w)
  snapshot.setAttribute('height', h)
  if (!snapshot.hasAttribute('viewBox')) snapshot.setAttribute('viewBox', '0 0 ' + w + ' ' + h)
  frame.svgPreviewSnapshot = snapshot
  const timeout = setTimeout(() => {
    status.textContent = 'Viewer unavailable. Check your JSON-SCADA session and AdminUI version.'
  }, 12000)
  frame.addEventListener('svg-preview-status', event => {
    clearTimeout(timeout)
    status.textContent = event.detail
    status.classList.toggle('live', event.detail === 'Live data')
  })
  frame.addEventListener('svg-preview-close', () => dialog.close())
  dialog.querySelector('button').onclick = () => dialog.close()
  dialog.onclose = () => {
    clearTimeout(timeout)
    dialog.remove()
  }
  frame.src = '/#/svg-preview?embed=1'
  document.body.append(dialog)
  dialog.showModal()
}
