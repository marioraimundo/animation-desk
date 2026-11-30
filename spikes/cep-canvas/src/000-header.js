/* Animation Desk — protótipo 0.3
 * Camadas, timeline por camada, onion skin, playback e criação de comp no AE.
 */
(function () {
  'use strict';

  var CELL_W = 22;
  var ROW_H = 34;
  var EXAMPLE_COUNT = 24;
  var PALETTE = [
    '#111111', '#ffffff', '#ff5a5f', '#ff6b4a', '#ffd166',
    '#43c08a', '#4cc9f0', '#4c8dff', '#9b5de5', '#9aa2b3'
  ];
  var LAYER_COLORS = [
    '#ff6b4a', '#4c8dff', '#43c08a', '#ffd166',
    '#9b5de5', '#4cc9f0', '#ff5a5f', '#9aa2b3'
  ];

  var idSeq = 0;
  var ghostCanvas = null;
  var drawingClipboard = null;

  var state = {
    sceneName: 'Untitled',
    width: 1280,
    height: 720,
    fps: 24,
    defaultExposure: 2,
    currentFrame: 0,
    layers: [],
    selectedLayerId: null,
    selectedDrawingIndex: -1,
    playing: false,
    loop: true,
    onion: {
      enabled: true,
      before: 1,
      after: 1,
      opacity: 0.30,
      mode: 'drawing',
      markedOnly: false,
      beforeColor: '#ff5a5f',
      afterColor: '#4caf50'
    },
    guides: {
      grid: false,
      spacing: 64,
      thirds: false,
      center: false,
      safe: false,
      perspective: false,
      horizon: 0.5,
      vp1: 0.25,
      vp2: 0.75
    },
    flipView: false,
    currentColor: '#111111',
    palette: PALETTE.slice(),
    paletteIndex: 0,
    lightTable: {
      enabled: false,
      layerId: '',
      drawingName: '',
      opacity: 0.35
    },
    tool: 'select',
    scrubbing: false,
    scrubPointerId: null,
    scrubStartX: 0,
    scrubMoved: false,
    scrubFrame: 0,
    suppressNextClick: false,
    rafId: 0,
    lastTime: 0,
    accumulator: 0,
    sourceFolder: null,
    compDurationFrames: 0,
    layerSeq: 1,
    timelineView: 'timeline',
    exposureMode: 'insert',
    brushEngine: 'pixel',
    paintMode: 'paint',
    stabilizer: { mode: 'off', amount: 6 },
    currentBrush: {
      id: 'round',
      name: 'Round Brush',
      tip: null,
      spacing: 25,
      angle: 0,
      roundness: 100
    },
    brushLibrary: { fileName: '', brushes: [], total: 0 },
    view: { zoom: 1, panX: 0, panY: 0 },
    panning: false,
    panStartX: 0,
    panStartY: 0,
    panOriginX: 0,
    panOriginY: 0,
    zooming: false,
    zoomStartX: 0,
    zoomAnchorX: 0,
    zoomAnchorY: 0,
    zoomAppliedDelta: 0,
    shapeSnapshot: null,
    cutterLasso: null,
    polyline: { active: false, points: [], drawing: null, snapshot: null, cursor: null },
    textPoint: null,
    textEditIndex: -1,
    selectedStrokeIndex: -1,
    selectedStrokeIndices: [],
    selectionMode: 'marquee',
    selectionMarquee: null,
    selectionLasso: null,
    selectionDrag: null,
    selectedVertexIndex: -1,
    selectedVertexIndices: [],
    vertexDrag: null
  };

  var tipTintCache = {};
  var patchImageCache = {};

  var els = {};

  var TOOL_INFO = {
    select: {
      name: 'Select',
      shortcut: 'Alt+S',
      desc: 'Selecionar, mover, escalar e rotacionar arte. Shift+click adiciona; alças nas bordas.'
    },
    vertex: {
      name: 'Edit Points',
      shortcut: 'Alt+Q',
      desc: 'Editar vértices, alças Bézier e espessura. Ctrl+click adiciona ponto; Delete remove.'
    },
    brush: {
      name: 'Brush',
      shortcut: 'Alt+B',
      desc: 'Pincel com pressão. Shift = linha reta; Ctrl fecha a forma; Alt conecta à arte.'
    },
    pencil: {
      name: 'Pencil',
      shortcut: 'Alt+/',
      desc: 'Linha vetorial com pressão; edite os pontos no Edit Points.'
    },
    eraser: {
      name: 'Eraser',
      shortcut: 'Alt+E',
      desc: 'Apaga parte do desenho; o traço do eraser pode ser selecionado e transformado.'
    },
    cutter: {
      name: 'Cutter',
      shortcut: 'Alt+T',
      desc: 'Desenhe um laço; o trecho interno dos traços é removido e o resto dividido.'
    },
    paint: {
      name: 'Paint Bucket',
      shortcut: 'Alt+I',
      desc: 'Preenche zonas fechadas. Ajuste Tolerance, Gap close e Paint Unpainted.'
    },
    gap: {
      name: 'Close Gap',
      shortcut: 'Alt+C',
      desc: 'Arraste uma linha invisível que fecha vazamentos para o Paint. Aparece em rosa tracejado e não sai no render.'
    },
    stroke: {
      name: 'Invisible Stroke',
      shortcut: 'Alt+V',
      desc: 'Desenhe à mão livre uma barreira invisível para delimitar zonas de Paint. Aparece em rosa tracejado no editor.'
    },
    eyedropper: {
      name: 'Colour Eyedropper',
      shortcut: 'Alt+D',
      desc: 'Pega a cor de um pixel do desenho.'
    },
    line: {
      name: 'Line',
      shortcut: '',
      desc: 'Arraste para desenhar uma linha reta.'
    },
    rect: {
      name: 'Rectangle',
      shortcut: '',
      desc: 'Arraste para desenhar um retângulo.'
    },
    ellipse: {
      name: 'Ellipse',
      shortcut: '',
      desc: 'Arraste para desenhar uma elipse.'
    },
    polyline: {
      name: 'Polyline',
      shortcut: '',
      desc: 'Clique para adicionar pontos; Enter finaliza; arraste para criar Bézier.'
    },
    text: {
      name: 'Text',
      shortcut: '',
      desc: 'Clique no canvas para adicionar texto; duplo-clique para editar.'
    },
    pan: {
      name: 'Pan',
      shortcut: 'H',
      desc: 'Arraste para mover a câmera; funciona também com o botão do meio do mouse.'
    },
    zoom: {
      name: 'Zoom',
      shortcut: '',
      desc: 'Clique para zoom in; Alt+clique para zoom out.'
    },
    onion: {
      name: 'Onion Skin',
      shortcut: 'Alt+O',
      desc: 'Mostra os desenhos anteriores e posteriores como fantasmas.'
    },
    flip: {
      name: 'Flip View',
      shortcut: 'Shift+F',
      desc: 'Espelha a Camera View horizontalmente para checar simetria; não altera o desenho.'
    }
  };

  function $(id) { return document.getElementById(id); }

  function uid(prefix) {
    idSeq += 1;
    return prefix + '_' + idSeq;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function pad4(n) {
    var s = String(n);
    while (s.length < 4) s = '0' + s;
    return s;
  }

  function log(message, kind) {
    var time = new Date().toLocaleTimeString('pt-BR', { hour12: false });
    var line = document.createElement('span');
    if (kind) line.className = kind;
    line.textContent = '[' + time + '] ' + message + '\n';
    els.log.appendChild(line);
    els.log.scrollTop = els.log.scrollHeight;
    console.log(message);
  }

  function hideToolTooltip() {
    if (els.toolTooltip) {
      els.toolTooltip.classList.add('hidden');
    }
  }

  function showToolTooltip(element, info) {
    var tip = els.toolTooltip;
    if (!tip || !info) return;

    tip.innerHTML = '';
    var name = document.createElement('span');
    name.className = 'tt-name';
    name.textContent = info.name;
    tip.appendChild(name);

    if (info.shortcut) {
      var shortcut = document.createElement('span');
      shortcut.className = 'tt-shortcut';
      shortcut.textContent = info.shortcut;
      tip.appendChild(shortcut);
    }

    var desc = document.createElement('div');
    desc.className = 'tt-desc';
    desc.textContent = info.desc;
    tip.appendChild(desc);

    tip.classList.remove('hidden');
    var rect = element.getBoundingClientRect();
    var tipRect = tip.getBoundingClientRect();
    var left = rect.right + 10;
    var top = rect.top + rect.height / 2 - tipRect.height / 2;

    if (left + tipRect.width > window.innerWidth - 8) {
      left = rect.left - tipRect.width - 10;
    }
    if (left < 8) left = 8;
    if (top < 8) top = 8;
    if (top + tipRect.height > window.innerHeight - 8) {
      top = window.innerHeight - tipRect.height - 8;
    }

    tip.style.left = left + 'px';
    tip.style.top = top + 'px';
  }

  function attachToolTooltip(element, info) {
    if (!element || !info) return;
    element.removeAttribute('title');
    element.setAttribute('aria-label', info.name + (info.shortcut ? ' (' + info.shortcut + ')' : ''));
    element.addEventListener('mouseenter', function () {
      showToolTooltip(element, info);
    });
    element.addEventListener('mouseleave', hideToolTooltip);
    element.addEventListener('focus', function () {
      showToolTooltip(element, info);
    });
    element.addEventListener('blur', hideToolTooltip);
    element.addEventListener('mousedown', hideToolTooltip);
  }

  function isCEP() {
    return !!(window.__adobe_cep__ && typeof window.__adobe_cep__.evalScript === 'function');
  }

  function getNode(name) {
    if (window.cep_node && typeof window.cep_node.require === 'function') {
      return window.cep_node.require(name);
    }
    if (typeof require === 'function') {
      return require(name);
    }
    throw new Error('Node.js indisponível. Confira --enable-nodejs no manifest.');
  }

  function getIpcRenderer() {
    try {
      var electron = getNode('electron');
      return electron && electron.ipcRenderer ? electron.ipcRenderer : null;
    } catch (err) {
      return null;
    }
  }

  function getExtensionPath() {
    try {
      if (window.__adobe_cep__ && typeof window.__adobe_cep__.getSystemPath === 'function') {
        return window.__adobe_cep__.getSystemPath('extension');
      }
    } catch (err) { /* ignore */ }
    return '';
  }

  function isDesktop() {
    return !!(window.process && window.process.versions && window.process.versions.electron);
  }

  function hasNodeFs() {
    try {
      getNode('fs');
      return true;
    } catch (err) {
      return false;
    }
  }

  function getProjectDir() {
    try {
      var params = new URLSearchParams(window.location.search);
      var dir = params.get('projectDir');
      if (dir) return dir;
    } catch (err) { /* ignore */ }

    try {
      var path = getNode('path');
      var os = getNode('os');
      return path.join(os.homedir(), 'Documents', 'AnimationDesk', 'project');
    } catch (err) {
      return '';
    }
  }

  function checkProjectWritable() {
    if (!isDesktop()) return true;

    var fs;
    var path;
    try {
      fs = getNode('fs');
      path = getNode('path');
    } catch (err) {
      return false;
    }

    var candidate = '';
    for (var i = 0; i < state.layers.length && !candidate; i++) {
      var drawings = state.layers[i].drawings;
      for (var j = 0; j < drawings.length; j++) {
        var file = drawings[j].path || drawings[j].originalPath;
        if (file && /\.png$/i.test(file) && fs.existsSync(file)) {
          candidate = file;
          break;
        }
      }
    }
    if (!candidate) {
      candidate = path.join(getProjectDir(), 'project.tsv');
    }
    if (!fs.existsSync(candidate)) {
      // Projeto novo: ainda não há PNG/manifest para sobrescrever.
      return true;
    }

    var fd = null;
    try {
      fd = fs.openSync(candidate, 'r+');
      fs.closeSync(fd);
      fd = null;
      return true;
    } catch (err) {
      if (fd !== null) {
        try { fs.closeSync(fd); } catch (closeErr) { /* ignore */ }
      }
      log('Pasta do projeto bloqueada para sobrescrever PNGs: ' + candidate + '.', 'err');
      log('Antivírus/Ransomware Shield (Avast/Norton) detectado. Os frames serão gravados em cache em %LOCALAPPDATA%\\AnimationDesk\\frames-cache; project.tsv e strokes.json continuam no projeto.', 'accent');
      els.aeStatus.textContent = 'Frames em cache (AV)';
      return false;
    }
  }

  function sanitizeFileName(value) {
    var name = String(value || 'item')
      .replace(/[\\/:*?"<>|]/g, '_')
      .replace(/[\t\r\n]/g, ' ')
      .trim();
    name = name.replace(/\s+/g, '_');
    if (!name) name = 'item';
    if (name.length > 60) name = name.substring(0, 60);
    return name;
  }

  function hashString(value) {
    var hash = 0;
    var text = String(value || '');
    for (var i = 0; i < text.length; i++) {
      hash = ((hash << 5) - hash) + text.charCodeAt(i);
      hash |= 0;
    }
    return (hash >>> 0).toString(36);
  }

  function fileUrlToPath(value) {
    try {
      var url = new URL(value);
      if (url.protocol !== 'file:') return '';
      var pathname = decodeURIComponent(url.pathname);
      if (/^\/[A-Za-z]:/.test(pathname)) pathname = pathname.substring(1);
      return pathname.replace(/\//g, '\\');
    } catch (err) {
      return '';
    }
  }

  function naturalCompare(a, b) {
    return String(a).localeCompare(String(b), undefined, {
      numeric: true,
      sensitivity: 'base'
    });
  }

  function listPngEntries(folderPath) {
    var fs = getNode('fs');
    var path = getNode('path');
    var names = fs.readdirSync(folderPath).filter(function (name) {
      return /\.png$/i.test(name);
    });
    names.sort(naturalCompare);

    return names.map(function (name) {
      var fullPath = path.join(folderPath, name);
      var buffer = fs.readFileSync(fullPath);
      return {
        name: name,
        path: fullPath,
        url: 'data:image/png;base64,' + buffer.toString('base64')
      };
    });
  }

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () {
        reject(new Error('Falha ao carregar imagem: ' + String(src).slice(0, 90)));
      };
      img.src = src;
    });
  }

  function loadEntries(entries) {
    return Promise.all(entries.map(function (entry) {
      return loadImage(entry.url).then(function (img) {
        return {
          name: entry.name,
          path: entry.path,
          url: entry.url,
          image: img,
          width: img.naturalWidth,
          height: img.naturalHeight
        };
      });
    }));
  }

  function sanitizeField(value) {
    return String(value == null ? '' : value).replace(/[\t\r\n]/g, ' ').trim();
  }

  function setPreviewSize(width, height) {
    if (!width || !height) return;
    if (els.preview.width !== width) els.preview.width = width;
    if (els.preview.height !== height) els.preview.height = height;
  }

  function uniqueLayerName(base, ignoreId) {
    var root = sanitizeField(base) || 'Layer';
    var name = root;
    var i = 2;
    while (state.layers.some(function (layer) {
      return layer.id !== ignoreId && layer.name === name;
    })) {
      name = root + ' ' + i;
      i++;
    }
    return name;
  }

  function makeBlankDrawing(name, duration) {
    return {
      id: uid('draw'),
      name: name || '0001',
      path: null,
      url: null,
      image: null,
      baseImage: null,
      originalPath: null,
      originalUrl: null,
      basePath: null,
      strokes: [],
      redoStack: [],
      history: [[]],
      historyIndex: 0,
      canvas: null,
      duration: Math.max(1, Number(duration) || 1),
      mark: '',
      width: state.width,
      height: state.height
    };
  }

  function makeDrawingFromEntry(entry, name, duration) {
    return {
      id: uid('draw'),
      name: name,
      path: entry.path,
      url: entry.url,
      image: entry.image,
      baseImage: entry.image,
      originalPath: entry.path,
      originalUrl: entry.url,
      basePath: null,
      strokes: [],
      redoStack: [],
      history: [[]],
      historyIndex: 0,
      canvas: null,
      duration: Math.max(1, Number(duration) || 1),
      mark: '',
      width: entry.width,
      height: entry.height
    };
  }

  function makeLayer(name, color, drawings) {
    return {
      id: uid('layer'),
      name: uniqueLayerName(name),
      color: color,
      visible: true,
      locked: false,
      hideLines: false,
      opacity: 100,
      blend: 'normal',
      drawings: drawings || []
    };
  }

  function getSelectedLayer() {
    for (var i = 0; i < state.layers.length; i++) {
      if (state.layers[i].id === state.selectedLayerId) return state.layers[i];
    }
    return null;
  }

  function getLayerById(layerId) {
    for (var i = 0; i < state.layers.length; i++) {
      if (state.layers[i].id === layerId) return state.layers[i];
    }
    return null;
  }

  function getSelectedDrawing() {
    var layer = getSelectedLayer();
    if (!layer) return null;
    if (state.selectedDrawingIndex < 0 || state.selectedDrawingIndex >= layer.drawings.length) return null;
    return layer.drawings[state.selectedDrawingIndex];
  }

  function layerDurationFrames(layer) {
    var total = 0;
    for (var i = 0; i < layer.drawings.length; i++) {
      total += Math.max(1, layer.drawings[i].duration || 1);
    }
    return total;
  }

  function sceneDurationFrames() {
    var max = 0;
    for (var i = 0; i < state.layers.length; i++) {
      var total = layerDurationFrames(state.layers[i]);
      if (total > max) max = total;
    }
    return max;
  }

  function drawingStartFrame(layer, index) {
    var start = 0;
    for (var i = 0; i < index && i < layer.drawings.length; i++) {
      start += Math.max(1, layer.drawings[i].duration || 1);
    }
    return start;
  }

  function getActiveDrawing(layer, frame) {
    var cursor = 0;
    for (var i = 0; i < layer.drawings.length; i++) {
      var duration = Math.max(1, layer.drawings[i].duration || 1);
      if (frame >= cursor && frame < cursor + duration) {
        return { drawing: layer.drawings[i], index: i, start: cursor };
      }
      cursor += duration;
    }
    return null;
  }

  function nextDrawingName(layer) {
    var max = 0;
    for (var i = 0; i < layer.drawings.length; i++) {
      var n = parseInt(layer.drawings[i].name, 10);
      if (!isNaN(n) && n > max) max = n;
    }
    return pad4(max + 1);
  }

