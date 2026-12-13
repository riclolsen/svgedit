import { parseXSAC, serializeXSAC } from './xsacParser.js'

const alignments = { start: 'Left', middle: 'Center', end: 'Right' }
const inkscape = 'http://www.inkscape.org/namespaces/inkscape'

export function getTextAlignment (element) {
  return alignments[getComputedStyle(element).textAnchor] || 'Left'
}

export function setTextAlignment (canvas, anchor) {
  const elements = canvas.getSelectedElements().filter(el => el?.localName === 'text')
  const batch = new canvas.history.BatchCommand('Text alignment')
  const changed = []
  for (const element of elements) {
    const before = {}
    const label = element.getAttributeNS(inkscape, 'label')
    if (label?.trimStart().startsWith('{')) {
      const actions = parseXSAC(label)
      const updates = actions.filter(action => action?.attr === 'get' && action.align !== alignments[anchor])
      if (updates.length) {
        before['inkscape:label'] = label
        for (const action of updates) action.align = alignments[anchor]
        element.setAttributeNS(inkscape, 'inkscape:label', serializeXSAC(actions))
      }
    }
    if (element.getAttribute('text-anchor') !== anchor) {
      before['text-anchor'] = element.getAttribute('text-anchor')
      canvas.changeSelectedAttributeNoUndo('text-anchor', anchor, [element])
    }
    if (!Object.keys(before).length) continue
    batch.addSubCommand(new canvas.history.ChangeElementCommand(element, before))
    changed.push(element)
  }
  if (!changed.length) return
  canvas.addCommandToHistory(batch)
  canvas.call('changed', changed)
}

export function setGetAlignment (canvas, alignment) {
  const anchor = Object.keys(alignments).find(key => alignments[key] === alignment)
  if (anchor) setTextAlignment(canvas, anchor)
}
