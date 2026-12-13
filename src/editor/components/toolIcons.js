// Shared stroke icons for the editor chrome. The SVG document uses its own styles.
const paths = {
  select: 'M4 3l16 9-7 1-3 7z',
  zoom: 'M16 10a6 6 0 1 1-12 0 6 6 0 1 1 12 0m-2 4 6 6M7 10h6M10 7v6',
  pan: 'M7 12V5a1.5 1.5 0 0 1 3 0v6-8a1.5 1.5 0 0 1 3 0v8-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v7a7 7 0 0 1-13 3l-4-6q0-3 3-1l2 2',
  pencil: 'M4 16 16 4q1-1 2 0l2 2q1 1 0 2L8 20l-5 1zM14 6l4 4M4 16l4 4',
  pen: 'M6 18 18 6M3 18h3v3H3zM18 3h3v3h-3z',
  path: 'M3 17h4v4H3zM17 3h4v4h-4zM5 17Q5 5 17 5M5 5h4M5 5v4',
  rect: 'M3 5h18v14H3z',
  square: 'M4 4h16v16H4z',
  polygon: 'M12 2l10 7-4 12H6L2 9z',
  ellipse: 'M21 12a9 7 0 1 1-18 0 9 7 0 1 1 18 0',
  circle: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
  text: 'M4 8V4h16v4M12 4v16M8 20h8',
  image: 'M3 4h18v16H3zM3 17l5-5 4 4 4-5 5 6M10 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',
  shapelib: 'M7 3l5 8H2zM3 15h6v6H3zM21 17a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  star: 'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',
  eye_dropper: 'M14 6l3-3a3 3 0 0 1 4 4l-3 3M11 5l8 8M12 7 4 15l-1 6 6-1 8-8',
  code: 'M7 7l-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
  connector: 'M3 4h6v5H3zM15 15h6v5h-6zM9 6h3v12h3',
  source: 'M5 8V2h10l4 4v2M5 17v5h14v-5M7 10l-3 3 3 3m10-6 3 3-3 3M13 9l-2 8',
  grid: 'M4 4h16v16H4zM4 9h16M4 15h16M9 4v16M15 4v16',
  wireframe: 'M4 4h12v12H4zM9 9h11v11H9zM4 4l5 5m7-5 4 5M4 16l5 4',
  layer_view: 'M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',
  undo: 'M9 5 3 11l6 6M3 11h11q6 0 6 7',
  redo: 'M15 5l6 6-6 6m6-6H10q-6 0-6 7',
  bold: 'M6 4h7a4 4 0 0 1 0 8H6zm0 8h9a4 4 0 0 1 0 8H6z',
  italic: 'M10 4h10M4 20h10M15 4 9 20',
  text_decoration_underline: 'M6 3v8a6 6 0 0 0 12 0V3M4 21h16',
  text_decoration_linethrough: 'M17 6Q16 3 12 3C5 3 5 10 12 12s7 9 0 9q-4 0-6-3M3 12h18',
  text_decoration_overline: 'M4 4h16M6 20l6-12 6 12M8 16h8',
  delete: 'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3M10 10v7m4-7v7',
  clone: 'M8 8h12v12H8zM4 16V4h12',
  linked_clone: 'M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2M14 11a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2',
  new: 'M12 4v16M4 12h16',
  go_up: 'M5 11l7-7 7 7M12 4v16',
  go_down: 'M5 13l7 7 7-7M12 20V4',
  context_menu: 'M4 12h1m6 0h1m6 0h1'
}
const byId = { 'ext-panning': 'pan', tool_code_editor: 'code', tool_connect: 'connector' }

export function toolIcon (id, src, base) {
  const path = paths[byId[id] || src.replace(/\.svg$/, '')]
  if (!path) return src.startsWith('data:') ? src : base + '/' + src
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#d9e6f3" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`
  return 'data:image/svg+xml,' + encodeURIComponent(svg)
}
