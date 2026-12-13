// Dialogs live in separate shadow roots, so share their surface and controls here.
export const studioDialog = `<style>
  elix-dialog::part(frame) { border-radius: 10px; background: var(--panel); border: 1px solid var(--border-color); }
  elix-dialog::part(backdrop) { background: #070f19a6; }
  elix-dialog > div[id$="_container"] {
    font: 13px/1.5 var(--studio-font) !important;
    color-scheme: dark;
    background: var(--panel) !important;
    color: var(--text-color) !important;
    border: none !important;
    box-sizing: border-box;
    padding: 16px;
    max-height: 92vh;
    max-width: 95vw;
    overflow: auto;
  }
  elix-dialog #dialog_content { background: none; border: 0; margin: 0; }
  elix-dialog fieldset { border-color: var(--border-color) !important; border-radius: 6px; }
  elix-dialog legend { color: var(--accent); padding: 0 6px; }
  elix-dialog :is(input, textarea, select, button) {
    accent-color: var(--accent);
    background: var(--input-color);
    border: 1px solid #425367;
    border-radius: 5px;
    padding: 5px;
    color: var(--text-color);
    font: inherit;
    box-sizing: border-box;
    max-width: 100%;
  }
  elix-dialog #svg_source_textarea { font: 13px/1.55 monospace; padding: 12px; }
  elix-dialog button { cursor: pointer; padding: 6px 12px; margin: 0 2px; font-weight: 600; background: #283644 !important; }
  elix-dialog button:is([id$="_ok"],[id$="_save"],#copy_save_done) { background: var(--accent) !important; color: #072336; border-color: transparent }
  elix-dialog button:hover { filter: brightness(1.15); }
  elix-dialog .toolbar_button, elix-dialog #dialog_buttons { padding: 0 0 12px; }
  elix-dialog #dialog_buttons { text-align: right; padding: 14px 4px 0; }
  #dialog_box #dialog_container { max-width: min(460px,95vw); }
  #dialog_box #se-storage-pref { width: calc(100% - 20px); }
  #dialog_box #se-remember-title { display: block; }
</style>`
