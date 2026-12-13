/** @license MIT */
import { ScadaUI } from '../../scada/scadaUi.js'
import { Workspace } from '../../scada/workspace.js'

export default {
  name: 'scada',
  async init () {
    const editor = this
    const ui = new ScadaUI(editor)
    let workspace
    return {
      name: 'SCADA',
      callback () {
        workspace = new Workspace(editor, ui)
        ui.show()
      },
      selectedChanged () {
        ui.updateFromSelection()
      },
      elementChanged () {
        ui.syncTextAlignment()
        workspace?.schedule()
      },
      layersChanged () {
        workspace?.schedule()
      }
    }
  }
}
