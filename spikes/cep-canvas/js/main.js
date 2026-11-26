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

  /* ------------------------------------------------------------ loading */

  function applyExample() {
    log('Carregando exemplo...', 'accent');

    if (isCEP()) {
      try {
        var path = getNode('path');
        var extensionPath = getExtensionPath();
        if (!extensionPath) throw new Error('Não consegui descobrir a pasta da extensão.');
        var folder = path.join(extensionPath, 'example-frames');
        var entries = listPngEntries(folder);
        if (!entries.length) throw new Error('Nenhum PNG em ' + folder);
        loadEntries(entries).then(function (frames) {
          buildExampleScene(frames, folder);
        }).catch(function (err) {
          log('Falha ao carregar imagens: ' + err.message, 'err');
        });
      } catch (err) {
        log('Falha ao carregar exemplo: ' + err.message, 'err');
      }
      return;
    }

    if (isDesktop()) {
      try {
        var baseUrl = new URL('example-frames/', window.location.href);
        var folderPath = fileUrlToPath(baseUrl.href);
        var desktopEntries = listPngEntries(folderPath);
        if (!desktopEntries.length) throw new Error('Nenhum PNG em ' + folderPath);
        loadEntries(desktopEntries).then(function (frames) {
          buildExampleScene(frames, folderPath);
        }).catch(function (err) {
          log('Falha ao carregar imagens: ' + err.message, 'err');
        });
      } catch (err) {
        log('Falha ao carregar exemplo: ' + err.message, 'err');
      }
      return;
    }

    var base = new URL('example-frames/', window.location.href);
    var browserEntries = [];
    for (var i = 1; i <= EXAMPLE_COUNT; i++) {
      var fileName = 'frame_' + pad4(i) + '.png';
      browserEntries.push({
        name: fileName,
        path: base.href + fileName,
        url: base.href + fileName
      });
    }
    loadEntries(browserEntries).then(function (frames) {
      buildExampleScene(frames, null);
    }).catch(function (err) {
      log('Falha ao carregar exemplo: ' + err.message, 'err');
    });
  }

  function buildExampleScene(frames, folder) {
    if (!frames.length) {
      log('Nenhum frame no exemplo.', 'err');
      return;
    }

    var drawings = frames.map(function (frame, index) {
      return makeDrawingFromEntry(frame, pad4(index + 1), state.defaultExposure);
    });

    var layer = makeLayer('Character', LAYER_COLORS[0], drawings);
    state.layers = [layer];
    state.selectedLayerId = layer.id;
    state.selectedDrawingIndex = 0;
    state.currentFrame = 0;
    state.sceneName = 'Example';
    state.width = frames[0].width;
    state.height = frames[0].height;
    state.sourceFolder = folder;
    state.layerSeq = 2;

    setPreviewSize(state.width, state.height);
    resetView();
    els.emptyState.classList.add('hidden');
    renderAll();
    log('Exemplo carregado: 1 camada, ' + drawings.length + ' desenhos, ' + state.width + '×' + state.height + '.', 'ok');
    window.__AD_APP_READY__ = true;
  }

  function applyFolder(entries, folder) {
    if (!entries.length) {
      log('Nenhum PNG na pasta.', 'err');
      return;
    }

    loadEntries(entries).then(function (frames) {
      var drawings = frames.map(function (frame, index) {
        return makeDrawingFromEntry(frame, pad4(index + 1), state.defaultExposure);
      });

      var path = getNode('path');
      var folderName = path.basename(folder) || 'Sequence';
      var layer = makeLayer(folderName, LAYER_COLORS[0], drawings);

      state.layers = [layer];
      state.selectedLayerId = layer.id;
      state.selectedDrawingIndex = 0;
      state.currentFrame = 0;
      state.sceneName = folderName;
      state.width = frames[0].width;
      state.height = frames[0].height;
      state.sourceFolder = folder;
      state.layerSeq = 2;

      setPreviewSize(state.width, state.height);
      resetView();
      els.emptyState.classList.add('hidden');
      renderAll();
      log('Pasta carregada: ' + frames.length + ' desenhos em "' + folderName + '".', 'ok');
      window.__AD_APP_READY__ = true;
    }).catch(function (err) {
      log('Falha ao carregar imagens: ' + err.message, 'err');
    });
  }

  function loadFolder() {
    if (!isCEP()) {
      log('Load Folder só funciona dentro do After Effects. No navegador, use Load Example.', 'err');
      return;
    }

    try {
      if (!window.cep || !window.cep.fs) throw new Error('window.cep.fs indisponível.');
      var result = window.cep.fs.showOpenDialog(
        false,
        true,
        'Selecione a pasta com os PNGs',
        '',
        ['png']
      );
      if (!result || result.err !== 0 || !result.data || !result.data.length) {
        log('Seleção cancelada.');
        return;
      }

      var folder = result.data[0];
      var entries = listPngEntries(folder);
      applyFolder(entries, folder);
    } catch (err) {
      log('Falha ao escolher pasta: ' + err.message, 'err');
    }
  }

  /* ------------------------------------------------------------ render */

  function renderAll() {
    renderLayerList();
    renderTimelineHeader();
    renderTimelineViews();
    renderProperties();
    renderLightTableUi();
    updateLabels();
    drawPreview();
  }

  function renderLayerList() {
    els.layerRows.innerHTML = '';

    state.layers.forEach(function (layer) {
      var row = document.createElement('div');
      row.className = 'layer-row' + (layer.id === state.selectedLayerId ? ' active' : '') +
        (layer.visible ? '' : ' hidden-layer');
      row.dataset.layerId = layer.id;
      row.title = layer.name + ' — ' + layer.drawings.length + ' drawings';

      var color = document.createElement('span');
      color.className = 'layer-color';
      color.style.background = layer.color;

      var eye = document.createElement('button');
      eye.type = 'button';
      eye.className = 'layer-eye' + (layer.visible ? '' : ' off');
      eye.textContent = layer.visible ? '◉' : '○';
      eye.title = layer.visible ? 'Hide layer' : 'Show layer';
      eye.addEventListener('click', function (event) {
        event.stopPropagation();
        toggleLayerVisible(layer.id);
      });

      var lock = document.createElement('button');
      lock.type = 'button';
      lock.className = 'layer-lock' + (layer.locked ? ' on' : '');
      lock.textContent = layer.locked ? '🔒' : '🔓';
      lock.title = layer.locked ? 'Unlock layer' : 'Lock layer';
      lock.addEventListener('click', function (event) {
        event.stopPropagation();
        toggleLayerLocked(layer.id);
      });

      var lines = document.createElement('button');
      lines.type = 'button';
      lines.className = 'layer-lines' + (layer.hideLines ? ' on' : '');
      lines.textContent = 'L';
      lines.title = layer.hideLines ? 'Show lines' : 'Hide lines (see fills only)';
      lines.addEventListener('click', function (event) {
        event.stopPropagation();
        toggleLayerHideLines(layer.id);
      });

      var name = document.createElement('span');
      name.className = 'layer-name';
      name.textContent = layer.name;

      var count = document.createElement('span');
      count.className = 'layer-count';
      count.textContent = String(layer.drawings.length);

      row.appendChild(color);
      row.appendChild(eye);
      row.appendChild(lock);
      row.appendChild(lines);
      row.appendChild(name);
      row.appendChild(count);
      row.addEventListener('click', function () {
        selectLayer(layer.id);
      });

      els.layerRows.appendChild(row);
    });
  }

  function renderTimelineHeader() {
    var total = sceneDurationFrames();
    var width = Math.max(total * CELL_W, 1);
    els.frameHeader.innerHTML = '';
    els.frameHeader.style.width = width + 'px';

    var step = total <= 30 ? 1 : (total <= 60 ? 5 : 10);
    for (var frame = 0; frame < total; frame++) {
      if (frame % step !== 0) continue;

      var tick = document.createElement('span');
      tick.className = 'frame-tick';
      tick.style.left = (frame * CELL_W) + 'px';
      els.frameHeader.appendChild(tick);

      var number = document.createElement('span');
      number.className = 'frame-num' + (frame === state.currentFrame ? ' current' : '');
      number.textContent = String(frame + 1);
      number.style.left = ((frame * CELL_W) + CELL_W / 2) + 'px';
      els.frameHeader.appendChild(number);
    }

    var last = total - 1;
    if (last > 0 && last % step !== 0) {
      var lastTick = document.createElement('span');
      lastTick.className = 'frame-tick';
      lastTick.style.left = (last * CELL_W) + 'px';
      els.frameHeader.appendChild(lastTick);

      var lastNumber = document.createElement('span');
      lastNumber.className = 'frame-num' + (last === state.currentFrame ? ' current' : '');
      lastNumber.textContent = String(last + 1);
      lastNumber.style.left = ((last * CELL_W) + CELL_W / 2) + 'px';
      els.frameHeader.appendChild(lastNumber);
    }
  }

  function renderTimelineGrid() {
    var total = sceneDurationFrames();
    var width = Math.max(total * CELL_W, 1);

    els.frameGrid.innerHTML = '';
    els.frameGrid.style.width = width + 'px';
    els.frameGrid.style.height = (Math.max(state.layers.length, 1) * ROW_H) + 'px';

    state.layers.forEach(function (layer) {
      var row = document.createElement('div');
      row.className = 'frame-row' + (layer.id === state.selectedLayerId ? ' active' : '') +
        (layer.visible ? '' : ' hidden-layer');
      row.dataset.layerId = layer.id;
      row.style.width = width + 'px';

      var cursor = 0;
      layer.drawings.forEach(function (drawing, index) {
        var blockWidth = Math.max(8, drawing.duration * CELL_W - 2);
        var thumbSrc = drawing.url;
        if (!thumbSrc && drawing.canvas) {
          thumbSrc = drawing.canvas.toDataURL('image/png');
        }
        var block = document.createElement('div');
        var mark = drawing.mark || '';
        block.className = 'drawing-block' +
          (thumbSrc ? '' : ' blank') +
          (blockWidth < 40 ? ' narrow' : '') +
          (mark ? ' mark-' + mark : '') +
          (layer.id === state.selectedLayerId && index === state.selectedDrawingIndex ? ' active' : '');
        block.style.left = (cursor * CELL_W) + 'px';
        block.style.width = blockWidth + 'px';
        block.style.borderColor = layer.color;
        block.title = layer.name + ' · ' + drawing.name + ' · ' + drawing.duration + 'f';

        if (thumbSrc) {
          var img = document.createElement('img');
          img.src = thumbSrc;
          img.alt = drawing.name;
          img.draggable = false;
          block.appendChild(img);
        }

        var name = document.createElement('span');
        name.className = 'drawing-name';
        name.textContent = drawing.name;
        block.appendChild(name);

        var duration = document.createElement('span');
        duration.className = 'drawing-dur';
        duration.textContent = drawing.duration + 'f';
        block.appendChild(duration);

        if (mark) {
          var markBadge = document.createElement('span');
          markBadge.className = 'drawing-mark ' + mark;
          markBadge.textContent = mark === 'key' ? 'K' : (mark === 'breakdown' ? 'B' : 'I');
          markBadge.title = mark;
          block.appendChild(markBadge);
        }

        block.addEventListener('click', function (event) {
          event.stopPropagation();
          if (timelineSuppressClick) {
            timelineSuppressClick = false;
            return;
          }
          selectDrawing(layer.id, index);
        });

        block.addEventListener('pointerdown', function (event) {
          startTimelineReorderDrag(event, layer, index);
        });

        block.addEventListener('dblclick', function (event) {
          event.stopPropagation();
          selectDrawing(layer.id, index);
          if (els.drawingName) {
            els.drawingName.focus();
            els.drawingName.select();
          }
        });

        var resizeHandle = document.createElement('span');
        resizeHandle.className = 'drawing-resize';
        resizeHandle.title = 'Drag to adjust exposure';
        resizeHandle.addEventListener('pointerdown', function (event) {
          startTimelineExposureDrag(event, layer, index);
        });
        block.appendChild(resizeHandle);

        row.appendChild(block);
        cursor += drawing.duration;
      });

      row.addEventListener('click', function (event) {
        var rect = row.getBoundingClientRect();
        var frame = Math.floor((event.clientX - rect.left) / CELL_W);
        setCurrentFrame(frame, { selectLayerId: layer.id });
      });

      els.frameGrid.appendChild(row);
    });

    var playhead = document.createElement('div');
    playhead.className = 'playhead';
    playhead.style.left = (state.currentFrame * CELL_W) + 'px';
    els.frameGrid.appendChild(playhead);
  }

  /* ------------------------------------------------------------- xsheet */

  function renderTimelineViews() {
    if (state.timelineView === 'xsheet') {
      renderXsheet();
    } else {
      renderTimelineGrid();
    }
  }

  function applyTimelineView() {
    var xsheet = state.timelineView === 'xsheet';
    if (els.timelineBody) els.timelineBody.hidden = xsheet;
    if (els.xsheetArea) els.xsheetArea.hidden = !xsheet;
    if (els.viewTimeline) els.viewTimeline.classList.toggle('active', !xsheet);
    if (els.viewXsheet) els.viewXsheet.classList.toggle('active', xsheet);
  }

  function setTimelineView(view) {
    state.timelineView = view === 'xsheet' ? 'xsheet' : 'timeline';
    try { localStorage.setItem('ad.timelineView', state.timelineView); } catch (err) { /* ignore */ }
    applyTimelineView();
    if (state.timelineView === 'xsheet') {
      renderXsheet();
      ensureXsheetVisible();
    } else {
      renderTimelineGrid();
      ensurePlayheadVisible();
    }
    log(state.timelineView === 'xsheet'
      ? 'Xsheet view (exposição vertical).'
      : 'Timeline view (exposição horizontal).');
  }

  var timelineSuppressClick = false;

  function startTimelineReorderDrag(event, layer, index) {
    if (event.button !== 0 || layer.locked || layer.reference) return;
    if (event.target && event.target.classList &&
        event.target.classList.contains('drawing-resize')) {
      return;
    }

    var block = event.currentTarget;
    var row = block.parentElement;
    var source = layer.drawings[index];
    if (!row || !source) return;

    var startX = event.clientX;
    var lastX = startX;
    var dragging = false;
    var marker = null;

    function move(ev) {
      lastX = ev.clientX;
      if (!dragging) {
        if (Math.abs(lastX - startX) < 6) return;
        dragging = true;
        document.body.classList.add('dragging-drawing');
        block.classList.add('drag-source');
        marker = document.createElement('div');
        marker.className = 'drawing-drop-marker';
        row.appendChild(marker);
      }

      var hover = document.elementFromPoint(ev.clientX, ev.clientY);
      var hoverRow = hover && hover.closest ? hover.closest('.frame-row') : null;
      if (hoverRow && hoverRow !== row) {
        var hoverLayer = getLayerById(hoverRow.dataset.layerId);
        if (hoverLayer && !hoverLayer.locked && !hoverLayer.reference) {
          row = hoverRow;
          row.appendChild(marker);
        }
      }

      var rowRect = row.getBoundingClientRect();
      var x = clamp(lastX - rowRect.left, 0, rowRect.width);
      marker.style.left = Math.round(x) + 'px';
      ev.preventDefault();
    }

    function finish() {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', finish);
      if (!dragging) return;

      dragging = false;
      document.body.classList.remove('dragging-drawing');
      block.classList.remove('drag-source');
      if (marker) marker.remove();

      timelineSuppressClick = true;
      setTimeout(function () { timelineSuppressClick = false; }, 250);

      var rowRect = row.getBoundingClientRect();
      var dropFrame = Math.max(0, (lastX - rowRect.left) / CELL_W);
      var targetLayer = getLayerById(row.dataset.layerId) || layer;
      if (targetLayer.locked || targetLayer.reference) targetLayer = layer;

      var selected = getSelectedLayer() === layer ? getSelectedDrawing() : null;
      var movedSelected = selected === source;

      if (targetLayer !== layer) {
        var insertAt = targetLayer.drawings.length;
        var insertCursor = 0;
        for (var t = 0; t < targetLayer.drawings.length; t++) {
          var targetDuration = Math.max(1, targetLayer.drawings[t].duration || 1);
          if (dropFrame < insertCursor + targetDuration / 2) {
            insertAt = t;
            break;
          }
          insertCursor += targetDuration;
        }

        var sourceIndex = layer.drawings.indexOf(source);
        if (sourceIndex < 0) return;
        layer.drawings.splice(sourceIndex, 1);
        targetLayer.drawings.splice(insertAt, 0, source);

        if (movedSelected) {
          state.selectedLayerId = targetLayer.id;
          state.selectedDrawingIndex = insertAt;
        } else if (selected && getSelectedLayer() === layer) {
          var keptIndex = layer.drawings.indexOf(selected);
          state.selectedDrawingIndex = keptIndex >= 0 ? keptIndex : -1;
        }

        renderAll();
        log('Drawing "' + source.name + '" movido para o layer "' + targetLayer.name +
          '" (posição ' + (insertAt + 1) + ').', 'ok');
        return;
      }

      var drawings = layer.drawings.slice();
      var cursor = 0;
      var targetOriginal = drawings.length;
      for (var i = 0; i < drawings.length; i++) {
        var duration = Math.max(1, drawings[i].duration || 1);
        if (dropFrame < cursor + duration / 2) {
          targetOriginal = i;
          break;
        }
        cursor += duration;
      }

      var target = targetOriginal > index ? targetOriginal - 1 : targetOriginal;
      if (target === index) return;

      drawings.splice(index, 1);
      drawings.splice(target, 0, source);
      layer.drawings = drawings;

      if (selected) {
        var selectedIndex = drawings.indexOf(selected);
        state.selectedDrawingIndex = selectedIndex >= 0 ? selectedIndex : -1;
      }

      renderAll();
      log('Drawing "' + source.name + '" movido para a posição ' + (target + 1) + '.', 'ok');
    }

    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', finish);
  }

  function startTimelineExposureDrag(event, layer, index) {
    if (event.button !== 0 || layer.locked || layer.reference) return;
    var drawing = layer.drawings[index];
    if (!drawing) return;

    var startX = event.clientX;
    var startDuration = Math.max(1, drawing.duration || 1);
    var changed = false;

    function move(ev) {
      var delta = Math.round((ev.clientX - startX) / CELL_W);
      var next = clamp(startDuration + delta, 1, 120);
      if (next === drawing.duration) return;
      drawing.duration = next;
      changed = true;
      renderTimelineViews();
      updateLabels();
      drawPreview();
      ev.preventDefault();
    }

    function finish() {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', finish);
      if (!changed) return;
      timelineSuppressClick = true;
      setTimeout(function () { timelineSuppressClick = false; }, 250);
      state.currentFrame = clamp(state.currentFrame, 0, Math.max(0, sceneDurationFrames() - 1));
      renderAll();
      log('Exposure: ' + drawing.name + ' = ' + drawing.duration + 'f.', 'ok');
    }

    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', finish);
    event.preventDefault();
    event.stopPropagation();
  }

  var xsheetSuppressClick = false;

  function bindXsheetCell(cell, layer, frame) {
    cell.addEventListener('click', function () {
      if (xsheetSuppressClick) {
        xsheetSuppressClick = false;
        return;
      }
      setCurrentFrame(frame, { selectLayerId: layer.id });
      ensureXsheetVisible();
    });
  }

  function startXsheetExposureDrag(event, layer, index) {
    if (event.button !== 0 || layer.locked || layer.reference) return;
    var drawing = layer.drawings[index];
    if (!drawing) return;

    var startY = event.clientY;
    var startDuration = Math.max(1, drawing.duration || 1);
    var rowHeight = event.currentTarget.getBoundingClientRect().height || 17;
    var changed = false;
    var dragging = false;

    function move(ev) {
      var rows = Math.round((ev.clientY - startY) / rowHeight);
      if (!dragging && rows === 0) return;
      dragging = true;
      var next = clamp(startDuration + rows, 1, 120);
      if (next === drawing.duration) return;
      drawing.duration = next;
      changed = true;
      renderTimelineViews();
      renderTimelineHeader();
      updateLabels();
      drawPreview();
      ev.preventDefault();
    }

    function finish() {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', finish);
      if (!changed) return;
      xsheetSuppressClick = true;
      setTimeout(function () { xsheetSuppressClick = false; }, 250);
      state.currentFrame = clamp(state.currentFrame, 0, Math.max(0, sceneDurationFrames() - 1));
      renderAll();
      log('Exposure: ' + drawing.name + ' = ' + drawing.duration + 'f.', 'ok');
    }

    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', finish);
    event.preventDefault();
  }

  function renderXsheet() {
    if (!els.xsheetTable) return;

    var total = Math.max(1, sceneDurationFrames());
    var table = els.xsheetTable;
    table.innerHTML = '';

    var thead = document.createElement('thead');
    var headRow = document.createElement('tr');

    var frameHead = document.createElement('th');
    frameHead.className = 'frame-head';
    frameHead.textContent = 'Frame';
    headRow.appendChild(frameHead);

    state.layers.forEach(function (layer) {
      var th = document.createElement('th');
      th.className = layer.id === state.selectedLayerId ? 'active' : '';
      th.title = layer.name + ' — clique para selecionar a layer';
      var swatch = document.createElement('span');
      swatch.className = 'xsheet-swatch';
      swatch.style.background = layer.color;
      th.appendChild(swatch);
      var label = document.createElement('span');
      label.textContent = layer.name;
      th.appendChild(label);
      th.addEventListener('click', function () {
        selectLayer(layer.id);
      });
      headRow.appendChild(th);
    });

    thead.appendChild(headRow);
    table.appendChild(thead);

    var columns = state.layers.map(function (layer) {
      var cells = new Array(total);
      var cursor = 0;
      layer.drawings.forEach(function (drawing, index) {
        var duration = Math.max(1, drawing.duration || 1);
        for (var offset = 0; offset < duration; offset++) {
          var frame = cursor + offset;
          if (frame >= 0 && frame < total) {
            cells[frame] = {
              index: index,
              drawing: drawing,
              offset: offset,
              duration: duration
            };
          }
        }
        cursor += duration;
      });
      return cells;
    });

    var tbody = document.createElement('tbody');

    for (var frame = 0; frame < total; frame++) {
      var row = document.createElement('tr');
      row.dataset.frame = String(frame);
      if (frame === state.currentFrame) row.className = 'current';

      var frameCell = document.createElement('th');
      frameCell.textContent = String(frame + 1);
      frameCell.title = 'Ir para o frame ' + (frame + 1);
      frameCell.addEventListener('click', function () {
        var target = Number(this.dataset.frame);
        setCurrentFrame(target, {});
        ensureXsheetVisible();
      });
      frameCell.dataset.frame = String(frame);
      row.appendChild(frameCell);

      state.layers.forEach(function (layer, layerIndex) {
        var info = columns[layerIndex][frame];
        var cell = document.createElement('td');
        cell.dataset.layerId = layer.id;
        cell.dataset.frame = String(frame);

        if (layer.id === state.selectedLayerId) {
          cell.classList.add('col-active');
        }

        if (info) {
          if (info.offset === 0) {
            cell.classList.add('start');
            var name = document.createElement('span');
            name.className = 'xsheet-name';
            name.textContent = info.drawing.name;
            cell.appendChild(name);

            var mark = info.drawing.mark || '';
            if (mark) {
              var badge = document.createElement('span');
              badge.className = 'xsheet-mark ' + mark;
              badge.textContent = mark === 'key' ? 'K' : (mark === 'breakdown' ? 'B' : 'I');
              badge.title = mark;
              cell.appendChild(badge);
            }

            cell.title = layer.name + ' · ' + info.drawing.name + ' · ' + info.duration +
              'f — arraste ↑/↓ para ajustar a exposição';
            cell.addEventListener('pointerdown', function (event) {
              startXsheetExposureDrag(event, layer, info.index);
            });
          } else {
            cell.classList.add('hold');
            var line = document.createElement('span');
            line.className = 'xsheet-hold-line';
            cell.appendChild(line);
            cell.title = layer.name + ' · ' + info.drawing.name +
              ' (hold ' + (info.offset + 1) + '/' + info.duration + ')';
          }

          if (layer.id === state.selectedLayerId && info.index === state.selectedDrawingIndex) {
            cell.classList.add('selected');
          }
        } else {
          cell.classList.add('empty');
          cell.title = layer.name + ' · sem desenho neste frame';
        }

        bindXsheetCell(cell, layer, frame);
        row.appendChild(cell);
      });

      tbody.appendChild(row);
    }

    table.appendChild(tbody);
  }

  function ensureXsheetVisible() {
    if (state.timelineView !== 'xsheet' || state.scrubbing) return;
    if (!els.xsheetScroll || !els.xsheetTable) return;

    var row = els.xsheetTable.querySelector('tbody tr[data-frame="' + state.currentFrame + '"]');
    if (!row) return;

    var rowRect = row.getBoundingClientRect();
    var viewRect = els.xsheetScroll.getBoundingClientRect();
    var header = 24;

    if (rowRect.top < viewRect.top + header || rowRect.bottom > viewRect.bottom - 8) {
      els.xsheetScroll.scrollTop += (rowRect.top - viewRect.top) - els.xsheetScroll.clientHeight / 2;
    }
  }


  function renderProperties() {
    var layer = getSelectedLayer();
    var drawing = getSelectedDrawing();
    var locked = layer ? layer.locked : true;

    els.layerName.value = layer ? layer.name : '';
    els.layerName.disabled = !layer;
    els.layerColor.value = layer ? layer.color : '#ff6b4a';
    els.layerColor.disabled = !layer;
    els.layerVisible.checked = layer ? layer.visible : false;
    els.layerVisible.disabled = !layer;
    els.layerLocked.checked = layer ? layer.locked : false;
    els.layerLocked.disabled = !layer;
    if (els.layerHideLines) {
      els.layerHideLines.checked = layer ? !!layer.hideLines : false;
      els.layerHideLines.disabled = !layer;
    }

    var layerOpacity = layer ? clamp(layer.opacity === undefined ? 100 : layer.opacity, 0, 100) : 100;
    els.layerOpacity.value = String(Math.round(layerOpacity));
    els.layerOpacity.disabled = !layer;
    if (els.layerOpacityOut) els.layerOpacityOut.textContent = Math.round(layerOpacity) + '%';
    els.layerBlend.value = layer ? (layer.blend || 'normal') : 'normal';
    els.layerBlend.disabled = !layer;

    els.drawingInfo.textContent = drawing ? (drawing.name + ' · ' + drawing.duration + 'f') : '—';
    if (els.drawingName) {
      els.drawingName.value = drawing ? drawing.name : '';
      els.drawingName.disabled = !drawing || locked || !!(getSelectedLayer() && getSelectedLayer().reference);
    }
    els.drawingDuration.value = drawing ? String(drawing.duration) : String(state.defaultExposure);
    els.drawingDuration.disabled = !drawing || locked;
    if (els.drawingMark) {
      els.drawingMark.value = drawing ? (drawing.mark || '') : '';
      els.drawingMark.disabled = !drawing || locked;
    }

    els.addDrawing.disabled = !layer || locked;
    els.dupDrawing.disabled = !drawing || locked;
    els.delDrawing.disabled = !drawing || locked;
    els.hold.disabled = !drawing || locked;
    if (els.keyButton) els.keyButton.disabled = !drawing || locked;
    if (els.clearButton) els.clearButton.disabled = !drawing || locked;
    if (els.exposureMinus) els.exposureMinus.disabled = !drawing || locked;
    if (els.exposurePlus) els.exposurePlus.disabled = !drawing || locked;
    if (els.exposurePresets) {
      for (var p = 0; p < els.exposurePresets.length; p++) {
        els.exposurePresets[p].disabled = !drawing || locked;
      }
    }
    els.moveDrawingLeft.disabled = !drawing || locked || state.selectedDrawingIndex <= 0;
    els.moveDrawingRight.disabled = !drawing || locked ||
      state.selectedDrawingIndex >= (layer ? layer.drawings.length - 1 : -1);
    els.delLayer.disabled = state.layers.length <= 1;

    var index = state.layers.findIndex(function (item) { return layer && item.id === layer.id; });
    els.dupLayer.disabled = !layer;
    els.moveLayerUp.disabled = !layer || index <= 0;
    els.moveLayerDown.disabled = !layer || index >= state.layers.length - 1;
    els.delLayer.disabled = !layer || state.layers.length <= 1;
  }

  function updateLabels() {
    var total = sceneDurationFrames();
    var durationSeconds = total / state.fps;
    var layer = getSelectedLayer();
    var drawing = getSelectedDrawing();

    els.frameLabel.textContent = total
      ? 'Frame ' + (state.currentFrame + 1) + ' / ' + total
      : 'Frame —';
    els.playheadLabel.textContent = total
      ? 'Frame ' + (state.currentFrame + 1)
      : 'Frame -';
    updateCameraInfo();
    els.sceneLabel.textContent = state.sceneName + ' · ' + state.layers.length + ' layers';
    els.sceneInfo.textContent = total
      ? durationSeconds.toFixed(2) + 's · ' + state.layers.length + ' layers'
      : '—';
    els.timelineInfo.textContent = total
      ? total + ' frames · ' + durationSeconds.toFixed(2) + 's @ ' + state.fps + ' fps · ' + state.layers.length + ' layers'
      : '—';
    els.drawingInfo.textContent = drawing
      ? drawing.name + ' · ' + drawing.duration + 'f'
      : (layer ? '—' : '—');
  }

  function ensurePlayheadVisible() {
    if (state.scrubbing) return;
    var total = sceneDurationFrames();
    if (!total) return;
    var body = els.timelineBody;
    var layerWidth = 172;
    var x = state.currentFrame * CELL_W;
    var screenX = layerWidth + x - body.scrollLeft;
    if (screenX < layerWidth + 16 || screenX > body.clientWidth - 16) {
      body.scrollLeft = Math.max(0, layerWidth + x - body.clientWidth / 2);
    }
  }

  function updatePlayheadDom() {
    var playhead = els.frameGrid.querySelector('.playhead');
    if (playhead) {
      playhead.style.left = (state.currentFrame * CELL_W) + 'px';
    }
    updateXsheetCurrentRow();
  }

  function updateXsheetCurrentRow() {
    if (state.timelineView !== 'xsheet' || !els.xsheetTable) return;
    var previous = els.xsheetTable.querySelector('tbody tr.current');
    if (previous) previous.classList.remove('current');
    var row = els.xsheetTable.querySelector('tbody tr[data-frame="' + state.currentFrame + '"]');
    if (row) row.classList.add('current');
  }

  /* ------------------------------------------------------------ selection */

  function clearSelection() {
    state.selectedStrokeIndex = -1;
    state.selectedStrokeIndices = [];
    state.selectionMarquee = null;
    state.selectionLasso = null;
    state.selectionDrag = null;
    state.selectedVertexIndex = -1;
    state.vertexDrag = null;
  }

  function selectLayer(layerId) {
    var layer = null;
    for (var i = 0; i < state.layers.length; i++) {
      if (state.layers[i].id === layerId) { layer = state.layers[i]; break; }
    }
    if (!layer) return;

    state.selectedLayerId = layerId;
    var active = getActiveDrawing(layer, state.currentFrame);
    state.selectedDrawingIndex = active ? active.index : -1;
    clearSelection();
    renderAll();
    ensurePlayheadVisible();
    ensureXsheetVisible();
  }

  function selectDrawing(layerId, index) {
    var layer = null;
    for (var i = 0; i < state.layers.length; i++) {
      if (state.layers[i].id === layerId) { layer = state.layers[i]; break; }
    }
    if (!layer || index < 0 || index >= layer.drawings.length) return;

    state.selectedLayerId = layerId;
    state.selectedDrawingIndex = index;
    state.currentFrame = drawingStartFrame(layer, index);
    clearSelection();
    renderAll();
    ensurePlayheadVisible();
    ensureXsheetVisible();
  }

  function setCurrentFrame(frame, options) {
    options = options || {};
    var total = sceneDurationFrames();
    if (!total) return;

    clearSelection();
    state.currentFrame = clamp(frame, 0, total - 1);

    if (options.selectLayerId) {
      state.selectedLayerId = options.selectLayerId;
    }

    if (options.silent) {
      updatePlayheadDom();
      updateLabels();
      drawPreview();
      ensurePlayheadVisible();
      ensureXsheetVisible();
      return;
    }

    syncSelectionToPlayhead();
    renderLayerList();
    renderTimelineHeader();
    renderTimelineViews();
    renderProperties();
    updateLabels();
    drawPreview();
    ensurePlayheadVisible();
    ensureXsheetVisible();
  }

  function syncSelectionToPlayhead() {
    var layer = getSelectedLayer();
    if (!layer) {
      state.selectedDrawingIndex = -1;
      return;
    }
    var active = getActiveDrawing(layer, state.currentFrame);
    state.selectedDrawingIndex = active ? active.index : -1;
  }

  function frameFromClientX(clientX) {
    var total = sceneDurationFrames();
    if (!total) return 0;
    var rect = els.frameGrid.getBoundingClientRect();
    var frame = Math.floor((clientX - rect.left) / CELL_W);
    return clamp(frame, 0, total - 1);
  }

  function startScrub(event) {
    if (event.button !== 0) return;
    var total = sceneDurationFrames();
    if (!total) return;

    state.suppressNextClick = false;
    state.scrubbing = true;
    state.scrubPointerId = event.pointerId;
    state.scrubStartX = event.clientX;
    state.scrubMoved = false;
    state.scrubFrame = frameFromClientX(event.clientX);

    setCurrentFrame(state.scrubFrame, { silent: true });

    try { els.frameArea.setPointerCapture(event.pointerId); } catch (err) { /* ignore */ }
    event.preventDefault();
  }

  function moveScrub(event) {
    if (!state.scrubbing || event.pointerId !== state.scrubPointerId) return;
    if (Math.abs(event.clientX - state.scrubStartX) > 3) {
      state.scrubMoved = true;
    }

    var frame = frameFromClientX(event.clientX);
    if (frame !== state.currentFrame) {
      state.scrubFrame = frame;
      setCurrentFrame(frame, { silent: true });
    }

    event.preventDefault();
  }

  function endScrub(event) {
    if (!state.scrubbing || event.pointerId !== state.scrubPointerId) return;

    state.scrubbing = false;
    try { els.frameArea.releasePointerCapture(event.pointerId); } catch (err) { /* ignore */ }

    if (state.scrubMoved) {
      state.suppressNextClick = true;
      setCurrentFrame(state.scrubFrame, { silent: false });
    } else {
      setCurrentFrame(state.currentFrame, { silent: false });
    }

    state.scrubPointerId = null;
    state.scrubMoved = false;
    event.preventDefault();
  }

  /* ------------------------------------------------------------ preview */

  function drawImageFit(ctx, img, width, height) {
    if (!img || !img.width || !img.height) return;
    var scale = Math.min(width / img.width, height / img.height);
    var drawW = img.width * scale;
    var drawH = img.height * scale;
    var drawX = (width - drawW) / 2;
    var drawY = (height - drawH) / 2;
    ctx.drawImage(img, drawX, drawY, drawW, drawH);
  }

  function onionAlpha(distance) {
    var base = state.onion.opacity;
    var fade = 1 - (distance - 1) * 0.22;
    return Math.max(0.05, Math.min(1, base * fade));
  }

  function drawGhost(drawing, type, alpha, color) {
    if (!drawing || !drawing.image) return;
    var preview = els.preview;
    if (!ghostCanvas) ghostCanvas = document.createElement('canvas');
    if (ghostCanvas.width !== preview.width || ghostCanvas.height !== preview.height) {
      ghostCanvas.width = preview.width;
      ghostCanvas.height = preview.height;
    }

    var g = ghostCanvas.getContext('2d');
    g.clearRect(0, 0, ghostCanvas.width, ghostCanvas.height);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    drawImageFit(g, drawing.image, ghostCanvas.width, ghostCanvas.height);

    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color || (type === 'before'
      ? (state.onion.beforeColor || '#ff5a5f')
      : (state.onion.afterColor || '#4caf50'));
    g.fillRect(0, 0, ghostCanvas.width, ghostCanvas.height);
    g.globalCompositeOperation = 'source-over';

    var ctx = preview.getContext('2d');
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(ghostCanvas, 0, 0);
    ctx.restore();
  }

  function drawFrameOnion(layer, baseIndex, totalFrames) {
    var before = [];
    var after = [];
    var seenBefore = {};
    var seenAfter = {};

    for (var d = 1; d <= state.onion.before; d++) {
      var sampleBefore = state.currentFrame - d;
      if (sampleBefore < 0) break;
      var ghostBefore = getActiveDrawing(layer, sampleBefore);
      if (!ghostBefore || ghostBefore.index === baseIndex || seenBefore[ghostBefore.index]) continue;
      if (state.onion.markedOnly && !ghostBefore.drawing.mark) continue;
      seenBefore[ghostBefore.index] = true;
      before.push({ drawing: ghostBefore.drawing, distance: d });
    }

    for (var d2 = 1; d2 <= state.onion.after; d2++) {
      var sampleAfter = state.currentFrame + d2;
      if (sampleAfter >= totalFrames) break;
      var ghostAfter = getActiveDrawing(layer, sampleAfter);
      if (!ghostAfter || ghostAfter.index === baseIndex || seenAfter[ghostAfter.index]) continue;
      if (state.onion.markedOnly && !ghostAfter.drawing.mark) continue;
      seenAfter[ghostAfter.index] = true;
      after.push({ drawing: ghostAfter.drawing, distance: d2 });
    }

    before.sort(function (a, b) { return b.distance - a.distance; });
    after.sort(function (a, b) { return b.distance - a.distance; });

    for (var i = 0; i < before.length; i++) {
      drawGhost(before[i].drawing, 'before', onionAlpha(before[i].distance));
    }
    for (var j = 0; j < after.length; j++) {
      drawGhost(after[j].drawing, 'after', onionAlpha(after[j].distance));
    }
  }

  /* ------------------------------------------------------- light table */

  function saveLightTableState() {
    try {
      localStorage.setItem('ad.lightTable', JSON.stringify(state.lightTable));
    } catch (err) { /* ignore */ }
  }

  function loadLightTableState() {
    try {
      var saved = JSON.parse(localStorage.getItem('ad.lightTable') || 'null');
      if (saved && typeof saved === 'object') {
        state.lightTable.enabled = !!saved.enabled;
        state.lightTable.layerId = typeof saved.layerId === 'string' ? saved.layerId : '';
        state.lightTable.drawingName = typeof saved.drawingName === 'string' ? saved.drawingName : '';
        state.lightTable.opacity = clamp(Number(saved.opacity) || 0.35, 0.05, 0.8);
      }
    } catch (err) { /* ignore */ }

    // Layers load after init; only validate when the scene is available.
    if (!state.layers.length) return;

    var layer = getLayerById(state.lightTable.layerId);
    if (!layer || layer.reference || !layer.drawings.length) {
      state.lightTable.layerId = '';
      state.lightTable.drawingName = '';
    }
  }

  function lightTableTarget() {
    var layer = getLayerById(state.lightTable.layerId);
    if (!layer || layer.reference) return null;
    for (var i = 0; i < layer.drawings.length; i++) {
      if (layer.drawings[i].name === state.lightTable.drawingName) {
        return { layer: layer, drawing: layer.drawings[i] };
      }
    }
    return null;
  }

  function drawLightTable() {
    if (!state.lightTable.enabled) return;
    var target = lightTableTarget();
    if (!target || !target.drawing.image) return;
    drawGhost(target.drawing, 'lighttable', state.lightTable.opacity, '#4cc9f0');
  }

  function renderLightTableUi() {
    if (!els.lightTableLayer) return;

    var layers = state.layers.filter(function (layer) { return !layer.reference; });
    els.lightTableLayer.innerHTML = '';
    layers.forEach(function (layer) {
      var option = document.createElement('option');
      option.value = layer.id;
      option.textContent = layer.name;
      els.lightTableLayer.appendChild(option);
    });

    if (!getLayerById(state.lightTable.layerId) || getLayerById(state.lightTable.layerId).reference) {
      state.lightTable.layerId = layers.length ? layers[0].id : '';
      state.lightTable.drawingName = '';
    }
    els.lightTableLayer.value = state.lightTable.layerId;
    els.lightTableLayer.disabled = !layers.length;

    var layer = getLayerById(state.lightTable.layerId);
    var drawings = layer ? layer.drawings : [];
    els.lightTableDrawing.innerHTML = '';

    if (!drawings.length) {
      var empty = document.createElement('option');
      empty.value = '';
      empty.textContent = '(sem desenhos)';
      els.lightTableDrawing.appendChild(empty);
      state.lightTable.drawingName = '';
    } else {
      drawings.forEach(function (drawing) {
        var option = document.createElement('option');
        option.value = drawing.name;
        option.textContent = drawing.name + ' · ' + Math.max(1, drawing.duration || 1) + 'f';
        els.lightTableDrawing.appendChild(option);
      });

      var valid = drawings.some(function (drawing) {
        return drawing.name === state.lightTable.drawingName;
      });
      if (!valid) {
        var active = getActiveDrawing(layer, state.currentFrame);
        state.lightTable.drawingName = active && active.drawing
          ? active.drawing.name
          : drawings[0].name;
      }
      els.lightTableDrawing.value = state.lightTable.drawingName;
    }
    els.lightTableDrawing.disabled = !drawings.length;

    if (els.lightTableEnabled) els.lightTableEnabled.checked = state.lightTable.enabled;
    if (els.lightTableOpacity) {
      els.lightTableOpacity.value = String(Math.round(state.lightTable.opacity * 100));
    }
    if (els.lightTableOpacityOut) {
      els.lightTableOpacityOut.textContent = Math.round(state.lightTable.opacity * 100) + '%';
    }
  }

  function linesHiddenImage(drawing) {
    var width = drawing.canvas ? drawing.canvas.width : state.width;
    var height = drawing.canvas ? drawing.canvas.height : state.height;
    var canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    var ctx = canvas.getContext('2d');

    if (drawing.baseImage) {
      drawImageFit(ctx, drawing.baseImage, width, height);
    }

    var strokes = drawing.strokes || [];
    for (var i = 0; i < strokes.length; i++) {
      var stroke = strokes[i];
      if (!stroke) continue;
      if (stroke.tool === 'paint' || stroke.tool === 'eraser') {
        drawStrokePath(ctx, stroke);
      }
    }
    return canvas;
  }

  function drawBarrierHelpers(ctx, drawing) {
    var barriers = barrierStrokes(drawing);
    if (!barriers.length) return;

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 47, 160, 0.92)';
    ctx.fillStyle = 'rgba(255, 47, 160, 0.92)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash([7, 5]);

    for (var i = 0; i < barriers.length; i++) {
      var points = flattenStrokePoints(barriers[i]);
      if (!points.length) continue;
      if (points.length === 1) {
        ctx.beginPath();
        ctx.arc(points[0].x, points[0].y, 2, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (var j = 1; j < points.length; j++) {
        ctx.lineTo(points[j].x, points[j].y);
      }
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawPreview() {
    var canvas = els.preview;
    var ctx = canvas.getContext('2d');

    ctx.save();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();

    var total = sceneDurationFrames();
    if (!total) return;

    drawLightTable();

    var selected = getSelectedLayer();
    if (selected && state.onion.enabled) {
      var active = getActiveDrawing(selected, state.currentFrame);
      var baseIndex = active ? active.index : state.selectedDrawingIndex;

      if (state.onion.mode === 'frame') {
        drawFrameOnion(selected, baseIndex, total);
      } else if (baseIndex >= 0) {
        for (var before = state.onion.before; before >= 1; before--) {
          var beforeIndex = baseIndex - before;
          if (beforeIndex >= 0) {
            var beforeDrawing = selected.drawings[beforeIndex];
            if (!state.onion.markedOnly || beforeDrawing.mark) {
              drawGhost(beforeDrawing, 'before', onionAlpha(before));
            }
          }
        }

        for (var after = state.onion.after; after >= 1; after--) {
          var afterIndex = baseIndex + after;
          if (afterIndex < selected.drawings.length) {
            var afterDrawing = selected.drawings[afterIndex];
            if (!state.onion.markedOnly || afterDrawing.mark) {
              drawGhost(afterDrawing, 'after', onionAlpha(after));
            }
          }
        }
      }
    }

    for (var i = state.layers.length - 1; i >= 0; i--) {
      var layer = state.layers[i];
      if (!layer.visible) continue;
      var active = getActiveDrawing(layer, state.currentFrame);
      if (active && active.drawing.image) {
        var blend = layer.blend || 'normal';
        var compositeOperation = blend === 'multiply' ? 'multiply' :
          (blend === 'screen' ? 'screen' : (blend === 'add' ? 'lighter' : 'source-over'));
        ctx.save();
        ctx.globalAlpha = clamp((layer.opacity === undefined ? 100 : layer.opacity) / 100, 0, 1);
        ctx.globalCompositeOperation = compositeOperation;
        drawImageFit(ctx, layer.hideLines ? linesHiddenImage(active.drawing) : active.drawing.image,
          canvas.width, canvas.height);
        ctx.restore();
      }
    }

    if (!state.playing) {
      var helperLayer = getSelectedLayer();
      if (helperLayer) {
        var helperActive = getActiveDrawing(helperLayer, state.currentFrame);
        drawBarrierHelpers(ctx, helperActive ? helperActive.drawing : getSelectedDrawing());
      }
    }

    var label = 'Frame ' + pad4(state.currentFrame + 1) + ' / ' + pad4(total);
    var drawing = getSelectedDrawing();
    if (drawing && selected) {
      label += '   ' + selected.name + ' / ' + drawing.name + '   ' + drawing.duration + 'f';
    }
    drawGuides(ctx);
    drawSelectionOverlay(ctx);
    updateVertexInfo();
    if (!state.flipView) {
      ctx.save();
      ctx.font = '600 20px "Segoe UI", sans-serif';
      ctx.textBaseline = 'middle';
      var textWidth = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(20, 22, 27, 0.72)';
      ctx.fillRect(18, canvas.height - 50, textWidth + 24, 32);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, 30, canvas.height - 34);
      ctx.restore();
    }
  }

  /* ------------------------------------------------------------ view */

  function updateCameraInfo() {
    if (!els.cameraInfo) return;
    var total = sceneDurationFrames();
    var zoom = Math.round(state.view.zoom * 100);
    els.cameraInfo.textContent =
      state.width + '×' + state.height + ' · ' + state.fps + ' fps · ' +
      total + ' frames' + (zoom !== 100 ? ' · ' + zoom + '%' : '');
  }

  function applyView() {
    if (!els.cameraFrame) return;
    els.cameraFrame.style.transform =
      'translate(' + state.view.panX + 'px, ' + state.view.panY + 'px) scale(' + state.view.zoom + ')';
    updateCameraInfo();
  }

  function resetView() {
    state.view.zoom = 1;
    state.view.panX = 0;
    state.view.panY = 0;
    applyView();
  }

  function fitCamera() {
    resetView();
    drawPreview();
    log('Camera fitted.');
  }

  function zoomAt(event, factor, silent) {
    var stage = els.cameraStage ? els.cameraStage.getBoundingClientRect() : null;
    var cx = stage ? stage.left + stage.width / 2 : 0;
    var cy = stage ? stage.top + stage.height / 2 : 0;
    var dx = (event.clientX || 0) - cx;
    var dy = (event.clientY || 0) - cy;

    var oldZoom = state.view.zoom;
    var next = clamp(oldZoom * factor, 0.1, 8);
    if (next === oldZoom) return;

    var ratio = next / oldZoom;
    state.view.panX = dx - (dx - state.view.panX) * ratio;
    state.view.panY = dy - (dy - state.view.panY) * ratio;
    state.view.zoom = next;
    applyView();
    if (!silent) log('Zoom: ' + Math.round(next * 100) + '%.');
  }

  function startCtrlMiddleZoom(event) {
    if (event.button !== 1 || !event.ctrlKey) return false;
    if (state.currentStroke || state.polyline.active || state.selectionDrag ||
        state.vertexDrag || state.cutterLasso) {
      return false;
    }

    state.zooming = true;
    state.zoomStartX = event.clientX;
    state.zoomAnchorX = event.clientX;
    state.zoomAnchorY = event.clientY;
    state.zoomAppliedDelta = 0;

    if (els.cameraStage) els.cameraStage.classList.add('zooming-in');
    try { els.preview.setPointerCapture(event.pointerId); } catch (err) { /* ignore */ }
    event.preventDefault();
    return true;
  }

  function moveCtrlMiddleZoom(event) {
    if (!state.zooming) return false;

    var totalDelta = event.clientX - state.zoomStartX;
    var step = totalDelta - state.zoomAppliedDelta;
    if (step !== 0) {
      state.zoomAppliedDelta = totalDelta;
      var factor = Math.pow(1.01, step);
      zoomAt({ clientX: state.zoomAnchorX, clientY: state.zoomAnchorY }, factor, true);
      if (els.cameraStage) {
        els.cameraStage.classList.toggle('zooming-in', step > 0);
        els.cameraStage.classList.toggle('zooming-out', step < 0);
      }
    }

    event.preventDefault();
    return true;
  }

  function endCtrlMiddleZoom(event) {
    if (!state.zooming) return false;

    state.zooming = false;
    if (els.cameraStage) {
      els.cameraStage.classList.remove('zooming-in', 'zooming-out');
    }
    try { els.preview.releasePointerCapture(event.pointerId); } catch (err) { /* ignore */ }
    log('Zoom: ' + Math.round(state.view.zoom * 100) + '%.');
    event.preventDefault();
    return true;
  }

  function startPan(event) {
    if (state.tool !== 'pan') return false;
    if (event.button !== undefined && event.button !== 0) return false;

    state.panning = true;
    state.panStartX = event.clientX;
    state.panStartY = event.clientY;
    state.panOriginX = state.view.panX;
    state.panOriginY = state.view.panY;

    if (els.cameraStage) els.cameraStage.classList.add('panning');
    try { els.preview.setPointerCapture(event.pointerId); } catch (err) { /* ignore */ }
    event.preventDefault();
    return true;
  }

  function startMiddlePan(event) {
    if (event.button !== 1) return false;
    if (state.currentStroke || state.polyline.active || state.selectionDrag ||
        state.vertexDrag || state.cutterLasso) {
      return false;
    }

    state.panning = true;
    state.panStartX = event.clientX;
    state.panStartY = event.clientY;
    state.panOriginX = state.view.panX;
    state.panOriginY = state.view.panY;

    if (els.cameraStage) els.cameraStage.classList.add('panning');
    try { els.preview.setPointerCapture(event.pointerId); } catch (err) { /* ignore */ }
    event.preventDefault();
    return true;
  }

  function movePan(event) {
    if (!state.panning) return false;

    state.view.panX = state.panOriginX + (event.clientX - state.panStartX);
    state.view.panY = state.panOriginY + (event.clientY - state.panStartY);
    applyView();
    event.preventDefault();
    return true;
  }

  function endPan(event) {
    if (!state.panning) return false;

    state.panning = false;
    if (els.cameraStage) els.cameraStage.classList.remove('panning');
    try { els.preview.releasePointerCapture(event.pointerId); } catch (err) { /* ignore */ }
    event.preventDefault();
    return true;
  }

  /* ------------------------------------------------------------ brushes */

  function loadImageElement(src) {
    return new Promise(function (resolve, reject) {
      var image = new Image();
      image.onload = function () { resolve(image); };
      image.onerror = function () { reject(new Error('tip PNG inválida')); };
      image.src = src;
    });
  }

  function installAbrLibrary(result) {
    var source = (result && result.brushes) || [];
    if (!source.length) {
      log('O ABR não contém pontas sampled compatíveis.', 'err');
      return Promise.resolve(0);
    }

    var loaded = [];
    var jobs = source.map(function (brush) {
      return loadImageElement(brush.dataUrl).then(function (image) {
        brush.image = image;
        loaded.push(brush);
      }).catch(function () {
        log('Ponta ignorada: ' + brush.name + ' (imagem inválida).', 'err');
      });
    });

    return Promise.all(jobs).then(function () {
      loaded.sort(function (a, b) { return a.index - b.index; });
      state.brushLibrary = {
        fileName: (result && result.fileName) || '',
        brushes: loaded,
        total: (result && result.total) || loaded.length
      };

      if (els.brushFileName) {
        els.brushFileName.textContent = state.brushLibrary.fileName +
          ' · ' + loaded.length + ' brushes';
      }
      renderBrushGrid(els.brushFilter ? els.brushFilter.value : '');
      log('ABR importado: ' + state.brushLibrary.fileName + ' — ' +
        loaded.length + ' pontas (v' + ((result && result.version) || '?') + ').', 'ok');
      return loaded.length;
    });
  }

  function openBrushes() {
    var ipc = getIpcRenderer();
    if (!ipc) {
      log('Importar ABR requer o companion app (Electron).', 'err');
      return Promise.resolve(0);
    }

    return ipc.invoke('abr:open').then(function (result) {
      if (!result || result.canceled) return 0;
      return installAbrLibrary(result);
    }).catch(function (err) {
      log('Falha ao importar ABR: ' + err.message, 'err');
      return 0;
    });
  }

  function loadAbrFromPath(filePath) {
    var ipc = getIpcRenderer();
    if (!ipc) return Promise.reject(new Error('Electron IPC indisponível.'));

    return ipc.invoke('abr:parse-path', filePath).then(function (result) {
      return installAbrLibrary(result);
    });
  }

  function renderBrushGrid(filter) {
    if (!els.brushGrid) return;

    var term = String(filter || '').trim().toLowerCase();
    els.brushGrid.innerHTML = '';

    var items = [{
      id: 'round',
      name: 'Round Brush',
      spacing: 25,
      width: 0,
      height: 0
    }].concat(state.brushLibrary.brushes);

    var shown = 0;
    items.forEach(function (brush) {
      if (term && brush.name.toLowerCase().indexOf(term) < 0) return;

      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'brush-card' + (state.currentBrush.id === brush.id ? ' active' : '');

      var thumb = document.createElement('div');
      thumb.className = 'brush-thumb' + (brush.id === 'round' ? ' round' : '');
      if (brush.id !== 'round' && brush.dataUrl) {
        var image = document.createElement('img');
        image.src = brush.dataUrl;
        image.alt = '';
        thumb.appendChild(image);
      }

      var name = document.createElement('div');
      name.className = 'brush-card-name';
      name.textContent = brush.name;

      var meta = document.createElement('div');
      meta.className = 'brush-card-meta';
      meta.textContent = brush.id === 'round'
        ? 'Pixel / Vector'
        : brush.width + '×' + brush.height + ' · spacing ' + brush.spacing + '%';

      card.appendChild(thumb);
      card.appendChild(name);
      card.appendChild(meta);
      card.addEventListener('click', function () { selectBrush(brush.id); });
      els.brushGrid.appendChild(card);
      shown++;
    });

    if (!shown) {
      var empty = document.createElement('div');
      empty.className = 'muted';
      empty.textContent = 'Nenhum brush encontrado.';
      els.brushGrid.appendChild(empty);
    }
  }

  function selectBrush(id, silent) {
    var brush = null;

    if (!id || id === 'round') {
      brush = {
        id: 'round',
        name: 'Round Brush',
        tip: null,
        spacing: 25,
        angle: 0,
        roundness: 100
      };
    } else {
      for (var i = 0; i < state.brushLibrary.brushes.length; i++) {
        if (state.brushLibrary.brushes[i].id === id) {
          brush = state.brushLibrary.brushes[i];
          break;
        }
      }
    }
    if (!brush) return;

    state.currentBrush = brush;

    if (brush.id !== 'round' && brush.diameter) {
      var size = clamp(Math.round(brush.diameter), 1, 120);
      els.brushSize.value = String(size);
    }

    renderBrushGrid(els.brushFilter ? els.brushFilter.value : '');
    updateBrushUi();

    if (!silent) {
      log('Brush: ' + brush.name + '.', 'ok');
      if (state.brushEngine === 'vector' && brush.id !== 'round') {
        log('Engine Vector usa traço redondo; a ponta ABR será usada no Pixel.', 'accent');
      }
    }
  }

  function setBrushEngine(engine, silent) {
    if (engine !== 'pixel' && engine !== 'vector') return;
    state.brushEngine = engine;

    var buttons = document.querySelectorAll('[data-engine]');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].classList.toggle('active', buttons[i].dataset.engine === engine);
    }

    updateBrushUi();
    try { localStorage.setItem('ad.brushEngine', engine); } catch (err) { /* ignore */ }
    if (!silent) {
      log('Brush engine: ' + (engine === 'pixel' ? 'Pixel' : 'Vector') + '.');
    }
  }

  function updateBrushUi() {
    var brush = state.currentBrush || { name: 'Round Brush', id: 'round' };
    var size = els.brushSize ? Number(els.brushSize.value) || 12 : 12;
    var isTip = brush.id && brush.id !== 'round';

    if (els.brushPicker) {
      els.brushPicker.textContent = brush.name || 'Round Brush';
      els.brushPicker.title = 'Brush Library — ' + (brush.name || 'Round Brush');
    }
    if (els.brushSizeOut) {
      els.brushSizeOut.textContent = size + ' px';
    }
    if (els.brushNote) {
      if (state.brushEngine === 'vector') {
        els.brushNote.textContent = 'Vector engine · smooth tapered stroke';
      } else if (isTip) {
        els.brushNote.textContent = brush.name + ' · spacing ' + (brush.spacing || 25) + '%';
      } else {
        els.brushNote.textContent = 'Round brush · pressure via Pointer Events';
      }
    }
    if (els.brushEngineNote) {
      els.brushEngineNote.textContent = state.brushEngine === 'vector'
        ? 'Vector: traço suave; pontas ABR ficam para o Pixel.'
        : 'Pixel: usa a ponta do ABR e pressão.';
    }
  }

  function persistStabilizer() {
    try {
      localStorage.setItem('ad.stabilizer', JSON.stringify(state.stabilizer));
    } catch (err) { /* ignore */ }
  }

  function setStabilizer(mode, amount, silent) {
    if (mode !== 'off' && mode !== 'average' && mode !== 'pulled') return;
    state.stabilizer.mode = mode;
    if (amount != null) {
      state.stabilizer.amount = clamp(Number(amount) || 6, 1, 24);
    }
    persistStabilizer();
    updateStabilizerUi();
    if (!silent) {
      var label = mode === 'off'
        ? 'Off'
        : (mode === 'average' ? 'Average' : 'Pulled String') + ' (' + state.stabilizer.amount + ')';
      log('Stabilizer: ' + label + '.', 'accent');
    }
  }

  function updateStabilizerUi() {
    if (els.brushStabilizer) {
      els.brushStabilizer.value = state.stabilizer.mode;
    }
    if (els.brushStabilizerAmount) {
      els.brushStabilizerAmount.value = String(state.stabilizer.amount);
      els.brushStabilizerAmount.disabled = state.stabilizer.mode === 'off';
    }
    if (els.brushStabilizerOut) {
      els.brushStabilizerOut.textContent = state.stabilizer.mode === 'off'
        ? '—'
        : String(state.stabilizer.amount);
    }
  }

  function getBrushTip(id) {
    if (!id || id === 'round') return null;
    for (var i = 0; i < state.brushLibrary.brushes.length; i++) {
      if (state.brushLibrary.brushes[i].id === id) {
        return state.brushLibrary.brushes[i];
      }
    }
    return null;
  }

  function hexToRgb(hex) {
    var value = String(hex || '#000000').replace('#', '');
    if (value.length === 3) {
      value = value[0] + value[0] + value[1] + value[1] + value[2] + value[2];
    }
    return {
      r: parseInt(value.slice(0, 2), 16) || 0,
      g: parseInt(value.slice(2, 4), 16) || 0,
      b: parseInt(value.slice(4, 6), 16) || 0
    };
  }

  function getTintedTip(tip, color) {
    var key = tip.id + '|' + (color || '#000000');
    if (tipTintCache[key]) return tipTintCache[key];

    var canvas = document.createElement('canvas');
    canvas.width = tip.image.width;
    canvas.height = tip.image.height;
    var ctx = canvas.getContext('2d');
    ctx.drawImage(tip.image, 0, 0);

    var imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    var data = imageData.data;
    var rgb = hexToRgb(color);

    for (var i = 0; i < data.length; i += 4) {
      var luminance = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
      var alpha = luminance * (data[i + 3] / 255);
      data[i] = rgb.r;
      data[i + 1] = rgb.g;
      data[i + 2] = rgb.b;
      data[i + 3] = alpha;
    }

    ctx.putImageData(imageData, 0, 0);
    tipTintCache[key] = canvas;
    return canvas;
  }

  function pointWidth(stroke, point) {
    if (point && Number(point.width) > 0) return Number(point.width);
    var pressure = point && isFinite(point.pressure) ? point.pressure : 0.5;
    return Math.max(1, (Number(stroke.size) || 12) * (0.2 + 0.8 * clamp(pressure, 0.02, 1)));
  }

  function drawTipStamp(ctx, stroke, point, pressure) {
    var tip = getBrushTip(stroke.brushId);
    if (!tip || !tip.image) {
      drawStrokeDot(ctx, stroke, point);
      return;
    }

    var p = pressure === undefined ? point.pressure : pressure;
    var width = pressure === undefined
      ? pointWidth(stroke, point)
      : Math.max(1, stroke.size * (0.2 + 0.8 * p));
    var scale = width / Math.max(tip.width, tip.height);
    var drawWidth = tip.width * scale;
    var drawHeight = tip.height * scale * (clamp(stroke.roundness || 100, 1, 100) / 100);
    var tinted = getTintedTip(tip, stroke.tool === 'eraser' ? '#000000' : stroke.color);

    ctx.save();
    ctx.globalAlpha = stroke.opacity;
    ctx.globalCompositeOperation = stroke.tool === 'eraser' ? 'destination-out' : 'source-over';
    ctx.translate(point.x, point.y);
    ctx.rotate(((stroke.tipAngle || 0) * Math.PI) / 180);
    ctx.drawImage(tinted, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
    ctx.restore();
  }

  function interpolatePoint(from, to, t) {
    return {
      x: from.x + (to.x - from.x) * t,
      y: from.y + (to.y - from.y) * t,
      pressure: from.pressure + (to.pressure - from.pressure) * t
    };
  }

  function drawTipSegment(ctx, stroke, from, to) {
    var tip = getBrushTip(stroke.brushId);
    if (!tip) {
      drawStrokeSegmentRound(ctx, stroke, from, to);
      return;
    }

    var dx = to.x - from.x;
    var dy = to.y - from.y;
    var distance = Math.sqrt(dx * dx + dy * dy);
    if (distance < 0.01) return;

    var w1 = pointWidth(stroke, from);
    var w2 = pointWidth(stroke, to);
    var size = Math.max(1, (w1 + w2) / 2);
    var spacing = Math.max(1, Number(stroke.spacing) || 25);
    var step = Math.max(1, size * spacing / 100);
    var carry = stroke._tipCarry || 0;
    var travelled = 0;
    var stamps = 0;

    while (carry + (distance - travelled) >= step && stamps < 600) {
      var advance = step - carry;
      travelled += advance;
      var stampT = travelled / distance;
      var stampPoint = interpolatePoint(from, to, stampT);
      stampPoint.width = w1 + (w2 - w1) * stampT;
      drawTipStamp(ctx, stroke, stampPoint);
      carry = 0;
      stamps++;
    }

    stroke._tipCarry = carry + (distance - travelled);
    if (stroke._tipCarry > step) stroke._tipCarry = 0;
  }

  function drawVectorSegment(ctx, stroke, from, to) {
    var dx = to.x - from.x;
    var dy = to.y - from.y;
    var length = Math.sqrt(dx * dx + dy * dy);
    if (length < 0.01) {
      drawStrokeDot(ctx, stroke, to);
      return;
    }

    var w1 = pointWidth(stroke, from);
    var w2 = pointWidth(stroke, to);
    var nx = -dy / length;
    var ny = dx / length;

    ctx.save();
    ctx.globalAlpha = stroke.opacity;
    ctx.globalCompositeOperation = stroke.tool === 'eraser' ? 'destination-out' : 'source-over';
    ctx.fillStyle = stroke.color;
    ctx.beginPath();
    ctx.moveTo(from.x + nx * w1 / 2, from.y + ny * w1 / 2);
    ctx.lineTo(to.x + nx * w2 / 2, to.y + ny * w2 / 2);
    ctx.lineTo(to.x - nx * w2 / 2, to.y - ny * w2 / 2);
    ctx.lineTo(from.x - nx * w1 / 2, from.y - ny * w1 / 2);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(to.x, to.y, w2 / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function openBrushDialog() {
    renderBrushGrid(els.brushFilter ? els.brushFilter.value : '');
    var dialog = document.getElementById('brush-dialog');
    if (dialog && typeof dialog.showModal === 'function') {
      dialog.showModal();
    }
  }

  function closeBrushDialog() {
    var dialog = document.getElementById('brush-dialog');
    if (dialog && dialog.open) dialog.close();
  }

  /* ------------------------------------------------------------ drawing */

  function getPressure(event) {
    if (event.pointerType === 'pen') {
      return Math.max(0.02, Math.min(1, event.pressure || 0));
    }
    return 0.5;
  }

  function getCanvasPoint(event) {
    var rect = els.preview.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      return { x: 0, y: 0, pressure: getPressure(event) };
    }
    var x = (event.clientX - rect.left) * (els.preview.width / rect.width);
    var y = (event.clientY - rect.top) * (els.preview.height / rect.height);
    if (state.flipView) {
      x = els.preview.width - x;
    }
    return {
      x: clamp(x, 0, els.preview.width),
      y: clamp(y, 0, els.preview.height),
      pressure: getPressure(event)
    };
  }

  function stabilizerMode(stroke) {
    return (stroke && stroke._stabilizer) || 'off';
  }

  function beginStabilizer(stroke, point) {
    stroke._stabilizer = state.stabilizer.mode;
    stroke._stabilizerAmount = Math.max(1, Number(state.stabilizer.amount) || 6);
    stroke._stabilizerBuffer = [{ x: point.x, y: point.y, pressure: point.pressure }];
    stroke._stabilizerPoint = { x: point.x, y: point.y, pressure: point.pressure };
  }

  function stabilizePoint(stroke, raw) {
    var mode = stabilizerMode(stroke);
    if (mode === 'off') return raw;

    var amount = Math.max(1, Number(stroke._stabilizerAmount) || 6);
    if (!stroke._stabilizerBuffer) stroke._stabilizerBuffer = [];
    if (!stroke._stabilizerPoint) {
      stroke._stabilizerPoint = { x: raw.x, y: raw.y, pressure: raw.pressure };
    }

    if (mode === 'average') {
      stroke._stabilizerBuffer.push({ x: raw.x, y: raw.y, pressure: raw.pressure });
      while (stroke._stabilizerBuffer.length > amount) {
        stroke._stabilizerBuffer.shift();
      }
      var sx = 0;
      var sy = 0;
      var sp = 0;
      for (var i = 0; i < stroke._stabilizerBuffer.length; i++) {
        sx += stroke._stabilizerBuffer[i].x;
        sy += stroke._stabilizerBuffer[i].y;
        sp += stroke._stabilizerBuffer[i].pressure;
      }
      var count = stroke._stabilizerBuffer.length;
      var average = { x: sx / count, y: sy / count, pressure: sp / count };
      stroke._stabilizerPoint = average;
      return average;
    }

    // Pulled String: o ponto desenhado segue a uma distância fixa do cursor.
    var dx = raw.x - stroke._stabilizerPoint.x;
    var dy = raw.y - stroke._stabilizerPoint.y;
    var distance = Math.sqrt(dx * dx + dy * dy);
    if (distance > amount) {
      var t = (distance - amount) / distance;
      stroke._stabilizerPoint = {
        x: stroke._stabilizerPoint.x + dx * t,
        y: stroke._stabilizerPoint.y + dy * t,
        pressure: raw.pressure
      };
    }
    return {
      x: stroke._stabilizerPoint.x,
      y: stroke._stabilizerPoint.y,
      pressure: raw.pressure
    };
  }

  function finishStabilized(stroke, ctx, event) {
    if (!stroke || stroke._straight || stabilizerMode(stroke) === 'off') return;
    if (!stroke.points.length) return;
    var raw = getCanvasPoint(event);
    var last = stroke.points[stroke.points.length - 1];
    var dx = raw.x - last.x;
    var dy = raw.y - last.y;
    if (dx * dx + dy * dy < 4) return;
    drawStrokeSegment(ctx, stroke, last, raw);
    stroke.points.push(raw);
  }

  function straightEndpoint(stroke, event) {
    var start = stroke.points[0];
    var raw = getCanvasPoint(event);
    var x = raw.x;
    var y = raw.y;

    if (event.altKey) {
      // Shift+Alt: trava em horizontal ou vertical.
      if (Math.abs(x - start.x) >= Math.abs(y - start.y)) {
        y = start.y;
      } else {
        x = start.x;
      }
    } else if (stroke._angleLock != null) {
      var angle = stroke._angleLock;
      var dx = x - start.x;
      var dy = y - start.y;
      var length = dx * Math.cos(angle) + dy * Math.sin(angle);
      if (length < 0) length = 0;
      x = start.x + Math.cos(angle) * length;
      y = start.y + Math.sin(angle) * length;
    }

    return { x: x, y: y, pressure: raw.pressure };
  }

  function ensureDrawingCanvas(drawing) {
    if (drawing.canvas) return drawing.canvas;

    var canvas = document.createElement('canvas');
    canvas.width = state.width;
    canvas.height = state.height;
    var ctx = canvas.getContext('2d');

    if (!drawing.baseImage && drawing.image) {
      drawing.baseImage = drawing.image;
    }
    if (!drawing.originalPath) drawing.originalPath = drawing.path || null;
    if (!drawing.originalUrl) drawing.originalUrl = drawing.url || null;

    if (drawing.baseImage) {
      drawImageFit(ctx, drawing.baseImage, canvas.width, canvas.height);
    }

    if (drawing.strokes && drawing.strokes.length) {
      for (var i = 0; i < drawing.strokes.length; i++) {
        drawStrokePath(ctx, drawing.strokes[i]);
      }
      drawing.image = canvas;
    }

    drawing.canvas = canvas;
    return canvas;
  }

  function drawStrokeDot(ctx, stroke, point) {
    var width = pointWidth(stroke, point);
    ctx.save();
    ctx.globalAlpha = stroke.opacity;
    ctx.globalCompositeOperation = stroke.tool === 'eraser' ? 'destination-out' : 'source-over';
    ctx.fillStyle = stroke.color;
    ctx.beginPath();
    ctx.arc(point.x, point.y, width / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawStrokeSegmentRound(ctx, stroke, from, to) {
    var width = Math.max(1, (pointWidth(stroke, from) + pointWidth(stroke, to)) / 2);
    ctx.save();
    ctx.globalAlpha = stroke.opacity;
    ctx.globalCompositeOperation = stroke.tool === 'eraser' ? 'destination-out' : 'source-over';
    ctx.strokeStyle = stroke.color;
    ctx.fillStyle = stroke.color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(to.x, to.y, width / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawStrokeSegment(ctx, stroke, from, to) {
    if (stroke.engine === 'vector') {
      drawVectorSegment(ctx, stroke, from, to);
      return;
    }
    if (stroke.brushId && stroke.brushId !== 'round') {
      drawTipSegment(ctx, stroke, from, to);
      return;
    }
    drawStrokeSegmentRound(ctx, stroke, from, to);
  }

  function flattenStrokePoints(stroke) {
    var points = stroke.points || [];
    if (points.length < 2) return points;

    var hasHandles = false;
    for (var i = 0; i < points.length; i++) {
      if (points[i].in || points[i].out) {
        hasHandles = true;
        break;
      }
    }
    if (!hasHandles) return points;

    var result = [];
    var steps = 12;

    for (var segment = 0; segment < points.length - 1; segment++) {
      var a = points[segment];
      var b = points[segment + 1];
      result.push(a);

      if (!a.out && !b.in) continue;

      var c1 = {
        x: a.x + (a.out ? a.out.x : 0),
        y: a.y + (a.out ? a.out.y : 0)
      };
      var c2 = {
        x: b.x + (b.in ? b.in.x : 0),
        y: b.y + (b.in ? b.in.y : 0)
      };

      for (var step = 1; step < steps; step++) {
        var t = step / steps;
        var mt = 1 - t;
        var sample = {
          x: mt * mt * mt * a.x + 3 * mt * mt * t * c1.x + 3 * mt * t * t * c2.x + t * t * t * b.x,
          y: mt * mt * mt * a.y + 3 * mt * mt * t * c1.y + 3 * mt * t * t * c2.y + t * t * t * b.y,
          pressure: a.pressure + (b.pressure - a.pressure) * t
        };
        if (a.width || b.width) {
          sample.width = pointWidth(stroke, a) * mt + pointWidth(stroke, b) * t;
        }
        result.push(sample);
      }
    }

    result.push(points[points.length - 1]);
    return result;
  }

  function drawRasterPatch(ctx, stroke) {
    if (!stroke.bounds) {
      floodFill(ctx, stroke);
      return;
    }

    var patchCanvas = stroke.patchCanvas;
    var image = (patchCanvas &&
      (patchCanvas instanceof HTMLCanvasElement || patchCanvas instanceof HTMLImageElement))
      ? patchCanvas
      : (stroke.patchUrl && patchImageCache[stroke.patchUrl]);
    if (!image) {
      if (!stroke.patchUrl) floodFill(ctx, stroke);
      return;
    }

    var bounds = stroke.bounds;
    var centerX = bounds.x + bounds.w / 2;
    var centerY = bounds.y + bounds.h / 2;

    ctx.save();
    ctx.globalAlpha = Number(stroke.opacity) || 1;
    ctx.globalCompositeOperation = stroke.mode === 'unpaint' ? 'destination-out' : 'source-over';
    ctx.translate(centerX, centerY);
    ctx.rotate(((Number(stroke.rotation) || 0) * Math.PI) / 180);
    ctx.drawImage(image, -bounds.w / 2, -bounds.h / 2, bounds.w, bounds.h);
    ctx.restore();
  }

  function barrierStrokes(drawing) {
    var list = [];
    if (!drawing || !drawing.strokes) return list;
    for (var i = 0; i < drawing.strokes.length; i++) {
      var stroke = drawing.strokes[i];
      if (stroke && (stroke.tool === 'gap' || stroke.tool === 'stroke')) list.push(stroke);
    }
    return list;
  }

  function drawBarrierStroke(ctx, stroke) {
    var points = flattenStrokePoints(stroke);
    if (!points.length) return;

    var width = Math.max(1, Number(stroke.size) || 2);
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = '#000000';
    ctx.fillStyle = '#000000';
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (points.length === 1) {
      ctx.beginPath();
      ctx.arc(points[0].x, points[0].y, width / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (var i = 1; i < points.length; i++) {
        ctx.lineTo(points[i].x, points[i].y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawStrokePath(ctx, stroke) {
    if (!stroke.points || !stroke.points.length) return;

    if (stroke.tool === 'gap' || stroke.tool === 'stroke') return;

    if (stroke.tool === 'paint' && stroke.action === 'fill') {
      if (stroke.patchUrl || stroke.patchCanvas) {
        drawRasterPatch(ctx, stroke);
      } else {
        floodFill(ctx, stroke);
      }
      return;
    }

    if (stroke.tool === 'shape') {
      drawShapeStroke(ctx, stroke);
      return;
    }

    if (stroke.tool === 'polyline') {
      drawPolylineStroke(ctx, stroke);
      return;
    }

    if (stroke.tool === 'text') {
      drawTextStroke(ctx, stroke);
      return;
    }

    stroke._tipCarry = 0;
    var flat = flattenStrokePoints(stroke);

    if (flat.length === 1) {
      if (stroke.engine !== 'vector' && stroke.brushId && stroke.brushId !== 'round') {
        drawTipStamp(ctx, stroke, flat[0]);
      } else {
        drawStrokeDot(ctx, stroke, flat[0]);
      }
    } else {
      if (stroke.engine !== 'vector' && stroke.brushId && stroke.brushId !== 'round') {
        drawTipStamp(ctx, stroke, flat[0]);
      } else {
        drawStrokeDot(ctx, stroke, flat[0]);
      }
      for (var i = 1; i < flat.length; i++) {
        drawStrokeSegment(ctx, stroke, flat[i - 1], flat[i]);
      }
    }

    stroke._tipCarry = 0;
  }

  function redrawDrawing(drawing) {
    var canvas = ensureDrawingCanvas(drawing);
    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (drawing.baseImage) {
      drawImageFit(ctx, drawing.baseImage, canvas.width, canvas.height);
    }
    for (var i = 0; i < drawing.strokes.length; i++) {
      drawStrokePath(ctx, drawing.strokes[i]);
    }

    if (drawing.strokes.length > 0 || drawing.baseImage) {
      drawing.image = canvas;
    } else {
      drawing.image = null;
    }
  }

  function getEditableDrawing() {
    var layer = getSelectedLayer();
    var drawing = getSelectedDrawing();
    if (!layer || !drawing) {
      log('Selecione um desenho na timeline antes de desenhar.', 'err');
      return null;
    }
    if (layer.locked) {
      log('A camada "' + layer.name + '" está travada.', 'err');
      return null;
    }

    var active = getActiveDrawing(layer, state.currentFrame);
    if (!active || active.drawing !== drawing) {
      state.currentFrame = drawingStartFrame(layer, state.selectedDrawingIndex);
      renderAll();
    }

    ensureDrawingCanvas(drawing);
    return { layer: layer, drawing: drawing };
  }

  function rgbToHex(r, g, b) {
    function part(value) {
      var hex = Math.max(0, Math.min(255, Math.round(value))).toString(16);
      return hex.length < 2 ? '0' + hex : hex;
    }
    return '#' + part(r) + part(g) + part(b);
  }

  function floodFill(ctx, action, drawing) {
    var canvas = ctx.canvas;
    var width = canvas.width;
    var height = canvas.height;
    var seedX = Math.floor(action.points[0].x);
    var seedY = Math.floor(action.points[0].y);
    if (seedX < 0 || seedY < 0 || seedX >= width || seedY >= height) return false;

    var barrierList = barrierStrokes(drawing);
    var imageData;
    if (barrierList.length) {
      var barrierCanvas = document.createElement('canvas');
      barrierCanvas.width = width;
      barrierCanvas.height = height;
      var barrierCtx = barrierCanvas.getContext('2d');
      barrierCtx.drawImage(canvas, 0, 0);
      for (var bi = 0; bi < barrierList.length; bi++) {
        drawBarrierStroke(barrierCtx, barrierList[bi]);
      }
      imageData = barrierCtx.getImageData(0, 0, width, height);
    } else {
      imageData = ctx.getImageData(0, 0, width, height);
    }
    var data = imageData.data;
    var seedIndex = (seedY * width + seedX) * 4;
    var targetR = data[seedIndex];
    var targetG = data[seedIndex + 1];
    var targetB = data[seedIndex + 2];
    var targetA = data[seedIndex + 3];
    var targetOpaque = targetA >= 8;
    var tolerance = Math.max(0, Number(action.tolerance) || 0) * 3;
    var gap = Math.max(0, Math.min(3, Number(action.gapClose) || 0));

    var barrier = new Uint8Array(width * height);
    for (var y = 0; y < height; y++) {
      var row = y * width;
      for (var x = 0; x < width; x++) {
        var p = row + x;
        var i = p * 4;
        var alpha = data[i + 3];

        if (alpha < 8) {
          if (targetOpaque) barrier[p] = 1;
          continue;
        }
        if (!targetOpaque) {
          barrier[p] = 1;
          continue;
        }

        var diff = Math.abs(data[i] - targetR) +
          Math.abs(data[i + 1] - targetG) +
          Math.abs(data[i + 2] - targetB);
        if (alpha < 200 || diff > tolerance) barrier[p] = 1;
      }
    }

    if (gap > 0) {
      var source = barrier.slice();
      for (var gy = 0; gy < height; gy++) {
        var grow = gy * width;
        for (var gx = 0; gx < width; gx++) {
          if (!source[grow + gx]) continue;
          for (var oy = -gap; oy <= gap; oy++) {
            var ny = gy + oy;
            if (ny < 0 || ny >= height) continue;
            for (var ox = -gap; ox <= gap; ox++) {
              var nx = gx + ox;
              if (nx >= 0 && nx < width) barrier[ny * width + nx] = 1;
            }
          }
        }
      }
    }

    if (barrier[seedY * width + seedX]) return false;

    var erase = action.mode === 'unpaint';
    if (erase && !targetOpaque) return false;

    var color = hexToRgb(action.color || state.currentColor);
    var visited = new Uint8Array(width * height);
    var stack = [[seedX, seedY]];
    var filled = 0;
    var minX = width;
    var minY = height;
    var maxX = -1;
    var maxY = -1;

    while (stack.length) {
      var seed = stack.pop();
      var sx = seed[0];
      var sy = seed[1];
      var srow = sy * width;
      if (visited[srow + sx] || barrier[srow + sx]) continue;

      var left = sx;
      while (left > 0 && !visited[srow + left - 1] && !barrier[srow + left - 1]) left--;
      var right = sx;
      while (right < width - 1 && !visited[srow + right + 1] && !barrier[srow + right + 1]) right++;

      for (var fillX = left; fillX <= right; fillX++) {
        var fp = srow + fillX;
        visited[fp] = 1;
        var fi = fp * 4;
        if (erase) {
          data[fi] = 0;
          data[fi + 1] = 0;
          data[fi + 2] = 0;
          data[fi + 3] = 0;
        } else {
          data[fi] = color.r;
          data[fi + 1] = color.g;
          data[fi + 2] = color.b;
          data[fi + 3] = 255;
        }
        filled++;
        if (fillX < minX) minX = fillX;
        if (fillX > maxX) maxX = fillX;
        if (sy < minY) minY = sy;
        if (sy > maxY) maxY = sy;
      }

      for (var side = -1; side <= 1; side += 2) {
        var nextY = sy + side;
        if (nextY < 0 || nextY >= height) continue;
        var nextRow = nextY * width;
        var inSpan = false;
        for (var scanX = left; scanX <= right; scanX++) {
          var ok = !visited[nextRow + scanX] && !barrier[nextRow + scanX];
          if (ok && !inSpan) {
            stack.push([scanX, nextY]);
            inSpan = true;
          } else if (!ok) {
            inSpan = false;
          }
        }
      }
    }

    if (!filled) return false;
    action.bounds = {
      x: minX,
      y: minY,
      w: maxX - minX + 1,
      h: maxY - minY + 1
    };

    var patchCanvas = document.createElement('canvas');
    patchCanvas.width = action.bounds.w;
    patchCanvas.height = action.bounds.h;
    var patchCtx = patchCanvas.getContext('2d');
    var patchData = patchCtx.createImageData(patchCanvas.width, patchCanvas.height);
    for (var py = minY; py <= maxY; py++) {
      for (var px = minX; px <= maxX; px++) {
        if (!visited[py * width + px]) continue;
        var patchIndex = ((py - minY) * patchCanvas.width + (px - minX)) * 4;
        patchData.data[patchIndex] = erase ? 0 : color.r;
        patchData.data[patchIndex + 1] = erase ? 0 : color.g;
        patchData.data[patchIndex + 2] = erase ? 0 : color.b;
        patchData.data[patchIndex + 3] = 255;
      }
    }
    patchCtx.putImageData(patchData, 0, 0);
    action.patchCanvas = patchCanvas;
    action.patchUrl = patchCanvas.toDataURL('image/png');
    patchImageCache[action.patchUrl] = patchCanvas;

    ctx.putImageData(imageData, 0, 0);
    return true;
  }

  function paintAt(event) {
    var target = getEditableDrawing();
    if (!target) return;

    var point = getCanvasPoint(event);
    if (state.paintMode === 'ink') {
      var inked = applyInk(target.drawing, point, state.currentColor);
      if (!inked) {
        log('Ink: clique sobre uma linha desenhada.', 'err');
        event.preventDefault();
        return;
      }
      commitHistory(target.drawing);
      redrawDrawing(target.drawing);
      persistDrawing(target.drawing);
      renderTimelineViews();
      drawPreview();
      log('Ink: ' + inked + ' traço(s) recolorido(s) para ' + state.currentColor + '.', 'ok');
      event.preventDefault();
      return;
    }
    if (state.paintMode === 'unpainted' && findPaintAt(target.drawing, point) >= 0) {
      log('Paint Unpainted: área já preenchida.', 'accent');
      event.preventDefault();
      return;
    }
    var action = {
      tool: 'paint',
      action: 'fill',
      engine: 'pixel',
      color: state.currentColor,
      size: 1,
      opacity: 1,
      brushId: 'round',
      spacing: 25,
      tipAngle: 0,
      roundness: 100,
      tolerance: clamp(Number(els.paintTolerance.value) || 0, 0, 128),
      gapClose: clamp(Number(els.paintGap.value) || 0, 0, 3),
      points: [point]
    };
    if (state.paintMode === 'unpaint') {
      action.mode = 'unpaint';
    }

    var ctx = target.drawing.canvas.getContext('2d');
    if (!floodFill(ctx, action, target.drawing)) {
      log(state.paintMode === 'unpaint'
        ? 'Unpaint: clique numa área preenchida.'
        : 'Paint: clique dentro de uma zona fechada.', 'err');
      return;
    }

    target.drawing.strokes.push(action);
    commitHistory(target.drawing);
    target.drawing.image = target.drawing.canvas;
    persistDrawing(target.drawing);
    renderTimelineViews();
    drawPreview();
    if (state.paintMode === 'unpaint') {
      log('Unpaint: região apagada.', 'ok');
    } else {
      log('Paint: zona preenchida com ' + action.color + '.', 'ok');
    }
    event.preventDefault();
  }

  function sampleColorAt(event) {
    var target = getEditableDrawing();
    if (!target) return;

    var point = getCanvasPoint(event);
    var x = clamp(Math.floor(point.x), 0, target.drawing.canvas.width - 1);
    var y = clamp(Math.floor(point.y), 0, target.drawing.canvas.height - 1);
    var data = target.drawing.canvas.getContext('2d').getImageData(x, y, 1, 1).data;

    if (data[3] < 8) {
      log('Eyedropper: pixel transparente.', 'err');
      return;
    }

    var hex = rgbToHex(data[0], data[1], data[2]);
    setCurrentColor(hex);
    log('Eyedropper: ' + hex + '.', 'ok');
    event.preventDefault();
  }

  function drawShapeStroke(ctx, stroke) {
    if (!stroke.points || stroke.points.length < 2) return;
    var from = stroke.points[0];
    var to = stroke.points[stroke.points.length - 1];
    var size = Math.max(1, Number(stroke.size) || 2);

    ctx.save();
    ctx.globalAlpha = stroke.opacity;
    ctx.globalCompositeOperation = stroke.tool === 'eraser' ? 'destination-out' : 'source-over';
    ctx.strokeStyle = stroke.color;
    ctx.fillStyle = stroke.color;
    ctx.lineWidth = size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (stroke.shape === 'rect') {
      var x = Math.min(from.x, to.x);
      var y = Math.min(from.y, to.y);
      ctx.strokeRect(x, y, Math.abs(to.x - from.x), Math.abs(to.y - from.y));
    } else if (stroke.shape === 'ellipse') {
      var cx = (from.x + to.x) / 2;
      var cy = (from.y + to.y) / 2;
      var rx = Math.abs(to.x - from.x) / 2;
      var ry = Math.abs(to.y - from.y) / 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function startShape(event) {
    var target = getEditableDrawing();
    if (!target) return;

    var point = getCanvasPoint(event);
    var shape = state.tool === 'rect' ? 'rect' : (state.tool === 'ellipse' ? 'ellipse' : 'line');
    var stroke = {
      tool: 'shape',
      shape: shape,
      engine: 'pixel',
      color: state.currentColor,
      size: Math.max(1, Number(els.brushSize.value) || 12),
      opacity: Math.max(0.01, Math.min(1, (Number(els.brushOpacity.value) || 100) / 100)),
      brushId: 'round',
      spacing: 25,
      tipAngle: 0,
      roundness: 100,
      points: [point, point]
    };

    state.currentStroke = stroke;
    state.currentStrokeDrawing = target.drawing;
    state.shapeSnapshot = document.createElement('canvas');
    state.shapeSnapshot.width = target.drawing.canvas.width;
    state.shapeSnapshot.height = target.drawing.canvas.height;
    state.shapeSnapshot.getContext('2d').drawImage(target.drawing.canvas, 0, 0);

    try { els.preview.setPointerCapture(event.pointerId); } catch (err) { /* ignore */ }
    event.preventDefault();
    drawPreview();
  }

  function continueShape(event) {
    if (!state.currentStroke || state.currentStroke.tool !== 'shape') return;

    var drawing = state.currentStrokeDrawing;
    var stroke = state.currentStroke;
    var point = getCanvasPoint(event);
    stroke.points[1] = point;

    var ctx = drawing.canvas.getContext('2d');
    ctx.clearRect(0, 0, drawing.canvas.width, drawing.canvas.height);
    if (state.shapeSnapshot) ctx.drawImage(state.shapeSnapshot, 0, 0);
    drawShapeStroke(ctx, stroke);
    drawing.image = drawing.canvas;

    event.preventDefault();
    drawPreview();
  }

  function finishShape(event) {
    if (!state.currentStroke || state.currentStroke.tool !== 'shape') return;

    var drawing = state.currentStrokeDrawing;
    var stroke = state.currentStroke;
    if (event) stroke.points[1] = getCanvasPoint(event);

    var ctx = drawing.canvas.getContext('2d');
    ctx.clearRect(0, 0, drawing.canvas.width, drawing.canvas.height);
    if (state.shapeSnapshot) ctx.drawImage(state.shapeSnapshot, 0, 0);

    var a = stroke.points[0];
    var b = stroke.points[1];
    var size = Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
    if (size > 1) {
      drawShapeStroke(ctx, stroke);
      drawing.strokes.push(stroke);
      commitHistory(drawing);
      drawing.image = drawing.canvas;
      persistDrawing(drawing);
      renderTimelineViews();
      log('Shape: ' + stroke.shape + ' criado (' + Math.round(size) + ' px).', 'ok');
    } else {
      drawing.image = drawing.canvas;
    }

    state.currentStroke = null;
    state.currentStrokeDrawing = null;
    state.shapeSnapshot = null;
    if (event) {
      try { els.preview.releasePointerCapture(event.pointerId); } catch (err) { /* ignore */ }
      event.preventDefault();
    }
    drawPreview();
  }

  function drawVariablePolyline(ctx, stroke, points) {
    for (var i = 1; i < points.length; i++) {
      drawVectorSegment(ctx, stroke, points[i - 1], points[i]);
    }
    if (stroke.closed && points.length > 2) {
      drawVectorSegment(ctx, stroke, points[points.length - 1], points[0]);
    }
  }

  function drawPolylineStroke(ctx, stroke, cursorPoint) {
    var points = flattenStrokePoints(stroke).slice();
    if (cursorPoint) points.push(cursorPoint);
    if (points.length < 2) return;

    var hasWidth = false;
    for (var w = 0; w < points.length; w++) {
      if (Number(points[w].width) > 0) {
        hasWidth = true;
        break;
      }
    }
    if (hasWidth) {
      drawVariablePolyline(ctx, stroke, points);
      return;
    }

    ctx.save();
    ctx.globalAlpha = stroke.opacity;
    ctx.globalCompositeOperation = stroke.tool === 'eraser' ? 'destination-out' : 'source-over';
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = Math.max(1, Number(stroke.size) || 2);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (var i = 1; i < points.length; i++) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    if (stroke.closed) ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  function redrawPolylinePreview() {
    var poly = state.polyline;
    if (!poly.active || !poly.drawing) return;

    var ctx = poly.drawing.canvas.getContext('2d');
    ctx.clearRect(0, 0, poly.drawing.canvas.width, poly.drawing.canvas.height);
    if (poly.snapshot) ctx.drawImage(poly.snapshot, 0, 0);

    drawPolylineStroke(ctx, {
      tool: 'polyline',
      color: state.currentColor,
      size: Math.max(1, Number(els.brushSize.value) || 12),
      opacity: Math.max(0.01, Math.min(1, (Number(els.brushOpacity.value) || 100) / 100)),
      points: poly.points,
      closed: false
    }, poly.cursor);

    poly.drawing.image = poly.drawing.canvas;
    drawPreview();
  }

  function startPolyline(event) {
    var target = getEditableDrawing();
    if (!target) return;

    var point = getCanvasPoint(event);
    var poly = state.polyline;

    if (!poly.active) {
      poly.active = true;
      poly.points = [point];
      poly.cursor = point;
      poly.drawing = target.drawing;
      poly.snapshot = document.createElement('canvas');
      poly.snapshot.width = target.drawing.canvas.width;
      poly.snapshot.height = target.drawing.canvas.height;
      poly.snapshot.getContext('2d').drawImage(target.drawing.canvas, 0, 0);
      log('Polyline: clique para adicionar pontos; Enter ou duplo-clique finaliza; Esc cancela.', 'accent');
    } else {
      var last = poly.points[poly.points.length - 1];
      var distance = Math.abs(point.x - last.x) + Math.abs(point.y - last.y);
      if (distance < 1) {
        event.preventDefault();
        return;
      }

      var first = poly.points[0];
      var closeDistance = Math.abs(point.x - first.x) + Math.abs(point.y - first.y);
      if (poly.points.length >= 3 && closeDistance < 12) {
        finishPolyline(true);
        event.preventDefault();
        return;
      }

      poly.points.push(point);
      poly.cursor = point;
    }

    redrawPolylinePreview();
    event.preventDefault();
  }

  function movePolyline(event) {
    if (!state.polyline.active) return;
    state.polyline.cursor = getCanvasPoint(event);
    redrawPolylinePreview();
    event.preventDefault();
  }

  function finishPolyline(close) {
    var poly = state.polyline;
    if (!poly.active) return;

    if (poly.points.length < 2) {
      cancelPolyline();
      return;
    }

    var drawing = poly.drawing;
    var action = {
      tool: 'polyline',
      engine: 'pixel',
      color: state.currentColor,
      size: Math.max(1, Number(els.brushSize.value) || 12),
      opacity: Math.max(0.01, Math.min(1, (Number(els.brushOpacity.value) || 100) / 100)),
      brushId: 'round',
      spacing: 25,
      tipAngle: 0,
      roundness: 100,
      closed: !!close,
      points: poly.points.slice()
    };

    var ctx = drawing.canvas.getContext('2d');
    ctx.clearRect(0, 0, drawing.canvas.width, drawing.canvas.height);
    if (poly.snapshot) ctx.drawImage(poly.snapshot, 0, 0);
    drawPolylineStroke(ctx, action);
    drawing.image = drawing.canvas;
    drawing.strokes.push(action);
    commitHistory(drawing);
    persistDrawing(drawing);
    renderTimelineViews();

    poly.active = false;
    poly.points = [];
    poly.cursor = null;
    poly.drawing = null;
    poly.snapshot = null;

    drawPreview();
    log('Polyline finalizada (' + action.points.length + ' pontos' + (close ? ', fechada' : '') + ').', 'ok');
  }

  function cancelPolyline(silent) {
    var poly = state.polyline;
    if (!poly.active) return;

    if (poly.drawing && poly.snapshot) {
      var ctx = poly.drawing.canvas.getContext('2d');
      ctx.clearRect(0, 0, poly.drawing.canvas.width, poly.drawing.canvas.height);
      ctx.drawImage(poly.snapshot, 0, 0);
      poly.drawing.image = poly.drawing.canvas;
    }

    poly.active = false;
    poly.points = [];
    poly.cursor = null;
    poly.drawing = null;
    poly.snapshot = null;

    drawPreview();
    if (!silent) log('Polyline cancelada.');
  }

  function measureTextStroke(stroke) {
    var fontSize = Math.max(8, Number(stroke.fontSize) || 48);
    var lines = String(stroke.text || '').split(/\r?\n/);
    var ctx = els.preview.getContext('2d');
    ctx.save();
    ctx.font = fontSize + 'px "Segoe UI", system-ui, sans-serif';
    var width = 0;
    for (var i = 0; i < lines.length; i++) {
      width = Math.max(width, ctx.measureText(lines[i]).width);
    }
    ctx.restore();

    var lineHeight = fontSize * 1.2;
    return {
      fontSize: fontSize,
      lines: lines,
      lineHeight: lineHeight,
      width: width,
      height: Math.max(1, lines.length) * lineHeight
    };
  }

  function drawTextStroke(ctx, stroke) {
    if (!stroke.points || !stroke.points.length) return;
    var x = stroke.points[0].x;
    var y = stroke.points[0].y;
    var metrics = measureTextStroke(stroke);

    ctx.save();
    ctx.globalAlpha = stroke.opacity;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = stroke.color;
    ctx.font = metrics.fontSize + 'px "Segoe UI", system-ui, sans-serif';
    ctx.textBaseline = 'top';
    ctx.translate(x + metrics.width / 2, y + metrics.height / 2);
    ctx.rotate(((Number(stroke.rotation) || 0) * Math.PI) / 180);
    for (var i = 0; i < metrics.lines.length; i++) {
      ctx.fillText(metrics.lines[i], -metrics.width / 2, -metrics.height / 2 + i * metrics.lineHeight);
    }
    ctx.restore();
  }

  function openTextDialog(event, editIndex) {
    var drawing = getSelectedDrawing();
    var dialog = document.getElementById('text-dialog');
    if (!dialog || typeof dialog.showModal !== 'function') {
      log('Diálogo de texto indisponível.', 'err');
      return;
    }

    if (editIndex !== undefined && editIndex >= 0) {
      var stroke = drawing && drawing.strokes[editIndex];
      if (!stroke || stroke.tool !== 'text' || !stroke.points || !stroke.points.length) {
        log('Texto não encontrado para edição.', 'err');
        return;
      }
      state.textEditIndex = editIndex;
      state.textPoint = { x: stroke.points[0].x, y: stroke.points[0].y };
      els.textValue.value = stroke.text || '';
      els.textSize.value = String(stroke.fontSize || 48);
      els.textOk.textContent = 'Update Text';
    } else {
      var target = getEditableDrawing();
      if (!target) return;
      state.textEditIndex = -1;
      state.textPoint = getCanvasPoint(event);
      els.textOk.textContent = 'Place Text';
    }

    if (!dialog.open) dialog.showModal();
    if (els.textValue) {
      els.textValue.focus();
      els.textValue.select();
    }
    if (event) event.preventDefault();
  }

  function closeTextDialog() {
    var dialog = document.getElementById('text-dialog');
    if (dialog && dialog.open) dialog.close();
    state.textPoint = null;
    state.textEditIndex = -1;
    if (els.textOk) els.textOk.textContent = 'Place Text';
  }

  function placeText() {
    if (!state.textPoint) {
      closeTextDialog();
      return;
    }

    var text = els.textValue ? els.textValue.value : '';
    if (!text.trim()) {
      log('Text: digite algum texto.', 'err');
      return;
    }

    var fontSize = clamp(Number(els.textSize.value) || 48, 8, 300);

    if (state.textEditIndex >= 0) {
      var drawing = getSelectedDrawing();
      var existing = drawing && drawing.strokes[state.textEditIndex];
      if (!existing || existing.tool !== 'text') {
        closeTextDialog();
        return;
      }

      existing.text = text;
      existing.fontSize = fontSize;
      existing.size = fontSize;
      commitHistory(drawing);
      redrawDrawing(drawing);
      persistDrawing(drawing);
      renderTimelineViews();
      drawPreview();
      log('Text atualizado: "' + text.split(/\r?\n/)[0] + '".', 'ok');
      closeTextDialog();
      return;
    }

    var target = getEditableDrawing();
    if (!target) {
      closeTextDialog();
      return;
    }

    var action = {
      tool: 'text',
      engine: 'pixel',
      color: state.currentColor,
      size: fontSize,
      fontSize: fontSize,
      text: text,
      opacity: 1,
      brushId: 'round',
      spacing: 25,
      tipAngle: 0,
      roundness: 100,
      points: [state.textPoint]
    };

    var ctx = target.drawing.canvas.getContext('2d');
    drawTextStroke(ctx, action);
    target.drawing.strokes.push(action);
    commitHistory(target.drawing);
    target.drawing.image = target.drawing.canvas;
    persistDrawing(target.drawing);
    renderTimelineViews();
    drawPreview();
    log('Text: "' + text.split(/\r?\n/)[0] + '" colocado.', 'ok');
    closeTextDialog();
  }

  function editSelectedText() {
    var drawing = getSelectedDrawing();
    if (!drawing) return false;

    var indices = state.selectedStrokeIndices.length
      ? state.selectedStrokeIndices
      : [state.selectedStrokeIndex];

    for (var i = 0; i < indices.length; i++) {
      var stroke = drawing.strokes[indices[i]];
      if (stroke && stroke.tool === 'text') {
        setSelectedStrokes([indices[i]]);
        openTextDialog(null, indices[i]);
        return true;
      }
    }
    log('Selecione um texto para editar.', 'err');
    return false;
  }

  function strokeBounds(stroke) {
    if (!stroke) return null;

    if (stroke.tool === 'paint') {
      if (stroke.bounds) {
        var b = stroke.bounds;
        var rotation = ((Number(stroke.rotation) || 0) * Math.PI) / 180;
        if (Math.abs(rotation) < 0.0001) {
          return { x: b.x, y: b.y, w: b.w, h: b.h };
        }

        var bcx = b.x + b.w / 2;
        var bcy = b.y + b.h / 2;
        var halfW = b.w / 2;
        var halfH = b.h / 2;
        var cosR = Math.cos(rotation);
        var sinR = Math.sin(rotation);
        var corners = [
          [-halfW, -halfH], [halfW, -halfH], [halfW, halfH], [-halfW, halfH]
        ];
        var minPX = Infinity, minPY = Infinity, maxPX = -Infinity, maxPY = -Infinity;
        for (var c = 0; c < corners.length; c++) {
          var rx = corners[c][0] * cosR - corners[c][1] * sinR;
          var ry = corners[c][0] * sinR + corners[c][1] * cosR;
          minPX = Math.min(minPX, bcx + rx);
          minPY = Math.min(minPY, bcy + ry);
          maxPX = Math.max(maxPX, bcx + rx);
          maxPY = Math.max(maxPY, bcy + ry);
        }
        return { x: minPX, y: minPY, w: maxPX - minPX, h: maxPY - minPY };
      }
      var seed = stroke.points && stroke.points[0];
      if (seed) return { x: seed.x - 20, y: seed.y - 20, w: 40, h: 40 };
      return null;
    }

    if (stroke.tool === 'text' && stroke.points && stroke.points.length) {
      var metrics = measureTextStroke(stroke);
      var origin = stroke.points[0];
      var centerX = origin.x + metrics.width / 2;
      var centerY = origin.y + metrics.height / 2;
      var halfWidth = metrics.width / 2;
      var halfHeight = metrics.height / 2;
      var rotation = ((Number(stroke.rotation) || 0) * Math.PI) / 180;
      var corners = [
        [-halfWidth, -halfHeight],
        [halfWidth, -halfHeight],
        [halfWidth, halfHeight],
        [-halfWidth, halfHeight]
      ];
      var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (var c = 0; c < corners.length; c++) {
        var rx = corners[c][0] * Math.cos(rotation) - corners[c][1] * Math.sin(rotation);
        var ry = corners[c][0] * Math.sin(rotation) + corners[c][1] * Math.cos(rotation);
        var px = centerX + rx;
        var py = centerY + ry;
        minX = Math.min(minX, px);
        minY = Math.min(minY, py);
        maxX = Math.max(maxX, px);
        maxY = Math.max(maxY, py);
      }
      return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
    }

    if (!stroke.points || !stroke.points.length) return null;

    var sourcePoints = flattenStrokePoints(stroke);
    var minX2 = Infinity, minY2 = Infinity, maxX2 = -Infinity, maxY2 = -Infinity;
    for (var i = 0; i < sourcePoints.length; i++) {
      var point = sourcePoints[i];
      minX2 = Math.min(minX2, point.x);
      minY2 = Math.min(minY2, point.y);
      maxX2 = Math.max(maxX2, point.x);
      maxY2 = Math.max(maxY2, point.y);
    }

    var pad = Math.max(2, (Number(stroke.size) || 2) / 2);
    for (var w = 0; w < sourcePoints.length; w++) {
      if (Number(sourcePoints[w].width) > pad * 2) {
        pad = Number(sourcePoints[w].width) / 2;
      }
    }
    return {
      x: minX2 - pad,
      y: minY2 - pad,
      w: (maxX2 - minX2) + pad * 2,
      h: (maxY2 - minY2) + pad * 2
    };
  }

  function pointToSegmentDistance(point, a, b) {
    var dx = b.x - a.x;
    var dy = b.y - a.y;
    var lengthSq = dx * dx + dy * dy;
    if (!lengthSq) {
      return Math.sqrt((point.x - a.x) * (point.x - a.x) + (point.y - a.y) * (point.y - a.y));
    }
    var t = ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSq;
    t = clamp(t, 0, 1);
    var px = a.x + dx * t;
    var py = a.y + dy * t;
    return Math.sqrt((point.x - px) * (point.x - px) + (point.y - py) * (point.y - py));
  }

  function shapeOutlineHitTest(stroke, point) {
    if (!stroke.points || stroke.points.length < 2) return false;
    var from = stroke.points[0];
    var to = stroke.points[stroke.points.length - 1];
    var limit = Math.max(8, (Number(stroke.size) || 2) / 2 + 6);

    if (stroke.shape === 'ellipse') {
      var cx = (from.x + to.x) / 2;
      var cy = (from.y + to.y) / 2;
      var rx = Math.abs(to.x - from.x) / 2;
      var ry = Math.abs(to.y - from.y) / 2;
      var previous = null;
      for (var i = 0; i <= 36; i++) {
        var angle = (Math.PI * 2 * i) / 36;
        var sample = { x: cx + Math.cos(angle) * rx, y: cy + Math.sin(angle) * ry };
        if (previous && pointToSegmentDistance(point, previous, sample) <= limit) return true;
        previous = sample;
      }
      return false;
    }

    if (stroke.shape === 'rect') {
      var left = Math.min(from.x, to.x);
      var right = Math.max(from.x, to.x);
      var top = Math.min(from.y, to.y);
      var bottom = Math.max(from.y, to.y);
      var corners = [
        { x: left, y: top },
        { x: right, y: top },
        { x: right, y: bottom },
        { x: left, y: bottom }
      ];
      for (var c = 0; c < corners.length; c++) {
        var next = corners[(c + 1) % corners.length];
        if (pointToSegmentDistance(point, corners[c], next) <= limit) return true;
      }
      return false;
    }

    return pointToSegmentDistance(point, from, to) <= limit;
  }

  function strokeHitTest(stroke, point) {
    if (!stroke) return false;

    var bounds = strokeBounds(stroke);
    if (!bounds) return false;

    if (stroke.tool === 'paint') {
      return point.x >= bounds.x && point.x <= bounds.x + bounds.w &&
        point.y >= bounds.y && point.y <= bounds.y + bounds.h;
    }

    if (stroke.tool === 'text') {
      return point.x >= bounds.x - 4 && point.x <= bounds.x + bounds.w + 4 &&
        point.y >= bounds.y - 4 && point.y <= bounds.y + bounds.h + 4;
    }

    if (stroke.tool === 'shape') {
      return shapeOutlineHitTest(stroke, point);
    }

    var points = flattenStrokePoints(stroke);
    if (points.length === 1) {
      return pointToSegmentDistance(point, points[0], points[0]) <= Math.max(8, (Number(stroke.size) || 2) / 2 + 4);
    }
    for (var i = 1; i < points.length; i++) {
      var limit = Math.max(8, (Number(stroke.size) || 2) / 2 + 4);
      if (pointToSegmentDistance(point, points[i - 1], points[i]) <= limit) return true;
    }
    return false;
  }

  function findStrokeAt(drawing, point) {
    for (var i = drawing.strokes.length - 1; i >= 0; i--) {
      var stroke = drawing.strokes[i];
      if (stroke && stroke.tool !== 'paint' && stroke.tool !== 'gap' &&
          stroke.tool !== 'stroke' && strokeHitTest(stroke, point)) return i;
    }
    for (var j = drawing.strokes.length - 1; j >= 0; j--) {
      var fill = drawing.strokes[j];
      if (fill && fill.tool === 'paint' && strokeHitTest(fill, point)) return j;
    }
    return -1;
  }

  function applyInk(drawing, point, color) {
    if (!drawing) return 0;
    var index = findStrokeAt(drawing, point);
    if (index < 0) return 0;
    var target = drawing.strokes[index];
    if (!target || target.tool === 'paint' || target.tool === 'text') return 0;

    var from = String(target.color || '').toLowerCase();
    var to = String(color || state.currentColor || '').toLowerCase();
    if (!to || from === to) return 0;

    var count = 0;
    for (var i = 0; i < drawing.strokes.length; i++) {
      var stroke = drawing.strokes[i];
      if (!stroke || stroke.tool === 'paint' || stroke.tool === 'text' ||
          stroke.tool === 'gap' || stroke.tool === 'stroke') continue;
      if (String(stroke.color || '').toLowerCase() !== from) continue;
      stroke.color = to;
      count++;
    }
    return count;
  }

  function findPaintAt(drawing, point) {
    for (var i = drawing.strokes.length - 1; i >= 0; i--) {
      var stroke = drawing.strokes[i];
      if (stroke && stroke.tool === 'paint' && strokeHitTest(stroke, point)) return i;
    }
    return -1;
  }

  function nearestStrokePoint(drawing, point, maxDistance) {
    if (!drawing) return null;
    var best = null;
    var bestDistance = maxDistance * maxDistance;
    for (var i = 0; i < drawing.strokes.length; i++) {
      var stroke = drawing.strokes[i];
      if (!stroke || stroke.tool === 'paint' || stroke.tool === 'text' ||
          stroke.tool === 'gap' || stroke.tool === 'stroke') continue;
      var points = stroke.points || [];
      for (var j = 0; j < points.length; j++) {
        var dx = points[j].x - point.x;
        var dy = points[j].y - point.y;
        var distance = dx * dx + dy * dy;
        if (distance < bestDistance) {
          bestDistance = distance;
          best = { x: points[j].x, y: points[j].y, pressure: points[j].pressure };
        }
      }
    }
    return best;
  }

  function selectionHandleAt(point, bounds) {
    if (!bounds) return null;
    var b = 4;
    var corners = [
      { x: bounds.x - b, y: bounds.y - b },
      { x: bounds.x + bounds.w + b, y: bounds.y - b },
      { x: bounds.x + bounds.w + b, y: bounds.y + bounds.h + b },
      { x: bounds.x - b, y: bounds.y + bounds.h + b }
    ];

    var rotate = { x: bounds.x + bounds.w / 2, y: bounds.y - b - 24 };
    if (Math.abs(point.x - rotate.x) <= 10 && Math.abs(point.y - rotate.y) <= 10) {
      return { mode: 'rotate', rotate: rotate };
    }

    for (var i = 0; i < corners.length; i++) {
      if (Math.abs(point.x - corners[i].x) <= 9 && Math.abs(point.y - corners[i].y) <= 9) {
        return { mode: 'scale', corner: i, corners: corners };
      }
    }

    var edges = [
      { edge: 'left', x: bounds.x - b, y: bounds.y + bounds.h / 2 },
      { edge: 'right', x: bounds.x + bounds.w + b, y: bounds.y + bounds.h / 2 },
      { edge: 'top', x: bounds.x + bounds.w / 2, y: bounds.y - b },
      { edge: 'bottom', x: bounds.x + bounds.w / 2, y: bounds.y + bounds.h + b }
    ];
    for (var e = 0; e < edges.length; e++) {
      if (Math.abs(point.x - edges[e].x) <= 8 && Math.abs(point.y - edges[e].y) <= 8) {
        return { mode: 'scale', edge: edges[e].edge };
      }
    }

    var outside = point.x < bounds.x - 2 || point.x > bounds.x + bounds.w + 2 ||
      point.y < bounds.y - 2 || point.y > bounds.y + bounds.h + 2;
    if (outside) {
      for (var c = 0; c < corners.length; c++) {
        var dx = point.x - corners[c].x;
        var dy = point.y - corners[c].y;
        var distance = Math.sqrt(dx * dx + dy * dy);
        if (distance > 11 && distance <= 28) {
          return { mode: 'rotate', rotate: corners[c], cornerRotate: true };
        }
      }
    }
    return null;
  }

  function selectionCursorAt(point) {
    var drawing = getSelectedDrawing();
    if (!drawing) return null;
    var indices = state.selectedStrokeIndices || [];
    if (!indices.length && state.selectedStrokeIndex >= 0) indices = [state.selectedStrokeIndex];
    if (!indices.length) return null;
    var bounds = selectionBounds(drawing, indices);
    if (!bounds) return null;
    var handle = selectionHandleAt(point, bounds);
    if (handle) {
      if (handle.mode === 'rotate') return 'grab';
      if (handle.mode === 'scale') {
        if (handle.edge === 'left' || handle.edge === 'right') return 'ew-resize';
        if (handle.edge === 'top' || handle.edge === 'bottom') return 'ns-resize';
        return (handle.corner === 0 || handle.corner === 2) ? 'nwse-resize' : 'nesw-resize';
      }
    }
    if (point.x >= bounds.x && point.x <= bounds.x + bounds.w &&
        point.y >= bounds.y && point.y <= bounds.y + bounds.h) {
      return 'move';
    }
    return null;
  }

  function drawGuides(ctx) {
    var guides = state.guides;
    if (!guides || (!guides.grid && !guides.thirds && !guides.center && !guides.safe && !guides.perspective)) return;
    var width = ctx.canvas.width;
    var height = ctx.canvas.height;

    ctx.save();
    if (guides.grid) {
      var step = clamp(Number(guides.spacing) || 64, 8, 512);
      ctx.strokeStyle = 'rgba(76, 141, 255, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (var x = step; x < width; x += step) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, height);
      }
      for (var y = step; y < height; y += step) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(width, y + 0.5);
      }
      ctx.stroke();
    }

    if (guides.thirds) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (var i = 1; i <= 2; i++) {
        var tx = (width * i) / 3;
        var ty = (height * i) / 3;
        ctx.moveTo(tx + 0.5, 0);
        ctx.lineTo(tx + 0.5, height);
        ctx.moveTo(0, ty + 0.5);
        ctx.lineTo(width, ty + 0.5);
      }
      ctx.stroke();
    }

    if (guides.center) {
      ctx.strokeStyle = 'rgba(255, 204, 51, 0.8)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(width / 2, 0);
      ctx.lineTo(width / 2, height);
      ctx.moveTo(0, height / 2);
      ctx.lineTo(width, height / 2);
      ctx.stroke();
    }

    if (guides.safe) {
      var actionMargin = Math.round(width * 0.05);
      var titleMargin = Math.round(width * 0.10);
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(76, 141, 255, 0.75)';
      ctx.strokeRect(
        actionMargin + 0.5,
        actionMargin + 0.5,
        width - actionMargin * 2 - 1,
        height - actionMargin * 2 - 1);
      ctx.strokeStyle = 'rgba(255, 107, 74, 0.8)';
      ctx.strokeRect(
        titleMargin + 0.5,
        titleMargin + 0.5,
        width - titleMargin * 2 - 1,
        height - titleMargin * 2 - 1);
      ctx.setLineDash([]);
    }

    if (guides.perspective) {
      var horizonY = clamp(Number(guides.horizon) || 0.5, 0, 1) * height;
      var vp1 = { x: clamp(Number(guides.vp1) || 0.25, 0, 1) * width, y: horizonY };
      var vp2 = { x: clamp(Number(guides.vp2) || 0.75, 0, 1) * width, y: horizonY };

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.lineWidth = 1;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(0, horizonY + 0.5);
      ctx.lineTo(width, horizonY + 0.5);
      ctx.stroke();
      ctx.setLineDash([]);

      var drawPerspectiveFan = function (vp, color, side) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (var fanX = 0; fanX <= width; fanX += width / 12) {
          ctx.moveTo(vp.x, vp.y);
          ctx.lineTo(fanX, height);
        }
        for (var fanY = horizonY; fanY <= height; fanY += height / 8) {
          ctx.moveTo(vp.x, vp.y);
          if (side === 'right') ctx.lineTo(width, fanY);
          else ctx.lineTo(0, fanY);
        }
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(vp.x, vp.y, 4, 0, Math.PI * 2);
        ctx.fill();
      };

      drawPerspectiveFan(vp1, 'rgba(255, 204, 51, 0.35)', 'right');
      drawPerspectiveFan(vp2, 'rgba(76, 141, 255, 0.35)', 'left');
    }
    ctx.restore();
  }

  function drawCutterOverlay(ctx) {
    var cut = state.cutterLasso;
    if (!cut || cut.points.length < 2) return;
    ctx.save();
    ctx.strokeStyle = '#ffcc33';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(cut.points[0].x, cut.points[0].y);
    for (var i = 1; i < cut.points.length; i++) {
      ctx.lineTo(cut.points[i].x, cut.points[i].y);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawSelectionOverlay(ctx) {
    if (state.tool === 'cutter') {
      drawCutterOverlay(ctx);
      return;
    }
    if (state.tool === 'vertex') {
      drawVertexOverlay(ctx);
      return;
    }
    if (state.tool !== 'select') return;

    var drawing = getSelectedDrawing();
    if (!drawing) return;

    if (state.selectionMarquee) {
      var marquee = state.selectionMarquee;
      var mx = Math.min(marquee.start.x, marquee.current.x);
      var my = Math.min(marquee.start.y, marquee.current.y);
      var mw = Math.abs(marquee.current.x - marquee.start.x);
      var mh = Math.abs(marquee.current.y - marquee.start.y);

      ctx.save();
      ctx.fillStyle = 'rgba(76, 141, 255, 0.12)';
      ctx.fillRect(mx, my, mw, mh);
      ctx.strokeStyle = '#4c8dff';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(mx, my, mw, mh);
      ctx.restore();
    }

    if (state.selectionLasso && state.selectionLasso.points.length > 1) {
      var lassoPoints = state.selectionLasso.points;
      ctx.save();
      ctx.fillStyle = 'rgba(76, 141, 255, 0.12)';
      ctx.strokeStyle = '#4c8dff';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(lassoPoints[0].x, lassoPoints[0].y);
      for (var l = 1; l < lassoPoints.length; l++) {
        ctx.lineTo(lassoPoints[l].x, lassoPoints[l].y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    var indices = state.selectedStrokeIndices || [];
    if (!indices.length && state.selectedStrokeIndex >= 0) {
      indices = [state.selectedStrokeIndex];
    }
    var bounds = selectionBounds(drawing, indices);
    if (!bounds) return;

    var b = 4;
    var x = bounds.x - b;
    var y = bounds.y - b;
    var w = bounds.w + b * 2;
    var h = bounds.h + b * 2;

    ctx.save();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#ff6b4a';
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(x, y, w, h);
    ctx.setLineDash([]);

    var canTransform = false;
    for (var t = 0; t < indices.length; t++) {
      var selectedStroke = drawing.strokes[indices[t]];
      if (selectedStroke && (selectedStroke.tool !== 'paint' || selectedStroke.patchUrl)) {
        canTransform = true;
        break;
      }
    }

    if (!canTransform) {
      ctx.fillStyle = '#ff6b4a';
      ctx.font = '600 12px "Segoe UI", sans-serif';
      ctx.fillText('Paint fill legacy — Delete para remover', x + 2, Math.max(14, y - 6));
      ctx.restore();
      return;
    }

    var handles = [
      { x: x, y: y },
      { x: x + w, y: y },
      { x: x + w, y: y + h },
      { x: x, y: y + h }
    ];
    for (var i = 0; i < handles.length; i++) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(handles[i].x - 4, handles[i].y - 4, 8, 8);
      ctx.strokeStyle = '#ff6b4a';
      ctx.strokeRect(handles[i].x - 4, handles[i].y - 4, 8, 8);
    }

    var edgeHandles = [
      { x: x, y: y + h / 2 },
      { x: x + w, y: y + h / 2 },
      { x: x + w / 2, y: y },
      { x: x + w / 2, y: y + h }
    ];
    for (var e = 0; e < edgeHandles.length; e++) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(edgeHandles[e].x - 3, edgeHandles[e].y - 3, 6, 6);
      ctx.strokeStyle = '#ff6b4a';
      ctx.strokeRect(edgeHandles[e].x - 3, edgeHandles[e].y - 3, 6, 6);
    }

    var rotate = { x: x + w / 2, y: y - 24 };
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(rotate.x, rotate.y);
    ctx.strokeStyle = '#ff6b4a';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(rotate.x, rotate.y, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function translateStrokePoints(stroke, dx, dy) {
    for (var i = 0; i < (stroke.points || []).length; i++) {
      stroke.points[i].x += dx;
      stroke.points[i].y += dy;
    }
    if (stroke.bounds) {
      stroke.bounds.x += dx;
      stroke.bounds.y += dy;
    }
  }

  function setSelectionMode(mode, silent) {
    if (mode !== 'marquee' && mode !== 'lasso') return;
    state.selectionMode = mode;
    state.selectionMarquee = null;
    state.selectionLasso = null;

    var buttons = document.querySelectorAll('[data-select-mode]');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].classList.toggle('active', buttons[i].dataset.selectMode === mode);
    }
    if (els.selectNote) {
      els.selectNote.textContent = mode === 'lasso'
        ? 'Lasso: desenhe à mão livre. Shift adiciona; Ctrl+A seleciona tudo.'
        : 'Marquee: retângulo. Shift adiciona; Ctrl+A seleciona tudo.';
    }
    if (!silent) log('Modo de seleção: ' + (mode === 'lasso' ? 'Lasso' : 'Marquee') + '.');
  }

  function updateSelectionModeUi() {
    var visible = state.tool === 'select';
    if (els.selectModeRow) els.selectModeRow.classList.toggle('hidden', !visible);
    if (els.selectNote) els.selectNote.classList.toggle('hidden', !visible);
    var buttons = document.querySelectorAll('[data-select-mode]');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].classList.toggle('active', buttons[i].dataset.selectMode === state.selectionMode);
    }
  }

  function pointInPolygon(point, polygon) {
    var inside = false;
    for (var i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      var xi = polygon[i].x;
      var yi = polygon[i].y;
      var xj = polygon[j].x;
      var yj = polygon[j].y;
      var intersects = ((yi > point.y) !== (yj > point.y)) &&
        (point.x < ((xj - xi) * (point.y - yi)) / ((yj - yi) || 0.00001) + xi);
      if (intersects) inside = !inside;
    }
    return inside;
  }

  function segmentIntersectionT(a, b, c, d) {
    var rx = b.x - a.x;
    var ry = b.y - a.y;
    var sx = d.x - c.x;
    var sy = d.y - c.y;
    var denominator = rx * sy - ry * sx;
    if (Math.abs(denominator) < 1e-9) return null;
    var qx = c.x - a.x;
    var qy = c.y - a.y;
    var t = (qx * sy - qy * sx) / denominator;
    var u = (qx * ry - qy * rx) / denominator;
    if (t < -1e-6 || t > 1 + 1e-6 || u < -1e-6 || u > 1 + 1e-6) return null;
    return Math.max(0, Math.min(1, t));
  }

  function interpolateStrokePoint(from, to, t) {
    var point = {
      x: from.x + (to.x - from.x) * t,
      y: from.y + (to.y - from.y) * t
    };
    if (isFinite(from.pressure) || isFinite(to.pressure)) {
      point.pressure = (Number(from.pressure) || 0) +
        ((Number(to.pressure) || 0) - (Number(from.pressure) || 0)) * t;
    }
    if (from.width !== undefined || to.width !== undefined) {
      point.width = (Number(from.width) || 0) +
        ((Number(to.width) || 0) - (Number(from.width) || 0)) * t;
    }
    return point;
  }

  function cutStrokeWithPolygon(stroke, polygon) {
    if (!stroke || !stroke.points || stroke.points.length < 2 || !polygon || polygon.length < 3) {
      return stroke ? [stroke] : [];
    }

    var points = stroke.points;
    var parts = [];
    var current = [];

    function pushCurrent() {
      if (current.length >= 2) {
        var clone = JSON.parse(JSON.stringify(stroke));
        clone.points = current;
        clone._tipCarry = 0;
        parts.push(clone);
      }
      current = [];
    }

    for (var i = 0; i < points.length - 1; i++) {
      var a = points[i];
      var b = points[i + 1];
      var intersections = [];

      for (var e = 0; e < polygon.length; e++) {
        var t = segmentIntersectionT(a, b, polygon[e], polygon[(e + 1) % polygon.length]);
        if (t != null) {
          intersections.push({ t: t, point: interpolateStrokePoint(a, b, t) });
        }
      }
      intersections.sort(function (left, right) { return left.t - right.t; });

      var chain = [a];
      for (var k = 0; k < intersections.length; k++) {
        var intersection = intersections[k].point;
        var last = chain[chain.length - 1];
        if (Math.abs(intersection.x - last.x) + Math.abs(intersection.y - last.y) > 1e-6) {
          chain.push(intersection);
        }
      }
      chain.push(b);

      for (var s = 0; s < chain.length - 1; s++) {
        var from = chain[s];
        var to = chain[s + 1];
        var midpoint = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
        if (pointInPolygon(midpoint, polygon)) {
          pushCurrent();
        } else {
          if (!current.length) current.push(from);
          current.push(to);
        }
      }
    }

    pushCurrent();
    return parts;
  }

  function segmentsIntersect(a, b, c, d) {
    function ccw(p, q, r) {
      return (r.x - p.x) * (q.y - p.y) - (q.x - p.x) * (r.y - p.y);
    }
    var d1 = ccw(a, b, c);
    var d2 = ccw(a, b, d);
    var d3 = ccw(c, d, a);
    var d4 = ccw(c, d, b);
    return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0));
  }

  function lassoPointsForStroke(stroke) {
    if (stroke.tool === 'paint' && stroke.bounds) {
      return [
        { x: stroke.bounds.x, y: stroke.bounds.y },
        { x: stroke.bounds.x + stroke.bounds.w, y: stroke.bounds.y },
        { x: stroke.bounds.x + stroke.bounds.w, y: stroke.bounds.y + stroke.bounds.h },
        { x: stroke.bounds.x, y: stroke.bounds.y + stroke.bounds.h }
      ];
    }

    if (stroke.tool !== 'shape' || !stroke.points || stroke.points.length < 2) {
      return flattenStrokePoints(stroke);
    }

    var from = stroke.points[0];
    var to = stroke.points[stroke.points.length - 1];

    if (stroke.shape === 'ellipse') {
      var cx = (from.x + to.x) / 2;
      var cy = (from.y + to.y) / 2;
      var rx = Math.abs(to.x - from.x) / 2;
      var ry = Math.abs(to.y - from.y) / 2;
      var ellipsePoints = [];
      for (var i = 0; i < 24; i++) {
        var angle = (Math.PI * 2 * i) / 24;
        ellipsePoints.push({ x: cx + Math.cos(angle) * rx, y: cy + Math.sin(angle) * ry });
      }
      return ellipsePoints;
    }

    if (stroke.shape === 'rect') {
      var left = Math.min(from.x, to.x);
      var right = Math.max(from.x, to.x);
      var top = Math.min(from.y, to.y);
      var bottom = Math.max(from.y, to.y);
      return [
        { x: left, y: top },
        { x: right, y: top },
        { x: right, y: bottom },
        { x: left, y: bottom }
      ];
    }

    return [from, to];
  }

  function strokeIntersectsLasso(stroke, polygon) {
    var points = lassoPointsForStroke(stroke);
    for (var i = 0; i < points.length; i++) {
      if (pointInPolygon(points[i], polygon)) return true;
    }

    var bounds = strokeBounds(stroke);
    if (bounds && pointInPolygon({
      x: bounds.x + bounds.w / 2,
      y: bounds.y + bounds.h / 2
    }, polygon)) {
      return true;
    }

    for (var p = 1; p < points.length; p++) {
      for (var e = 0; e < polygon.length; e++) {
        var next = (e + 1) % polygon.length;
        if (segmentsIntersect(points[p - 1], points[p], polygon[e], polygon[next])) {
          return true;
        }
      }
    }

    return false;
  }

  function finishSelectionLasso() {
    var lasso = state.selectionLasso;
    if (!lasso) return;

    var drawing = getSelectedDrawing();
    var polygon = lasso.points;
    var additive = lasso.additive;
    state.selectionLasso = null;

    if (!drawing || polygon.length < 3) {
      drawPreview();
      return;
    }

    var indices = additive ? (state.selectedStrokeIndices || []).slice() : [];

    for (var i = 0; i < drawing.strokes.length; i++) {
      var stroke = drawing.strokes[i];
      if (!isSelectableStroke(stroke)) continue;
      if (strokeIntersectsLasso(stroke, polygon) && indices.indexOf(i) < 0) {
        indices.push(i);
      }
    }

    setSelectedStrokes(indices);
    drawPreview();
    log('Lasso: ' + indices.length + ' elemento(s) selecionado(s).', 'accent');
  }

  function isSelectableStroke(stroke) {
    return !!stroke && !!stroke.points && stroke.points.length > 0 &&
      stroke.tool !== 'gap' && stroke.tool !== 'stroke';
  }

  function setSelectedStrokes(indices) {
    var unique = [];
    for (var i = 0; i < indices.length; i++) {
      if (indices[i] >= 0 && unique.indexOf(indices[i]) < 0) unique.push(indices[i]);
    }
    state.selectedStrokeIndices = unique;
    state.selectedStrokeIndex = unique.length ? unique[unique.length - 1] : -1;
    state.selectedVertexIndex = -1;
  }

  function selectionBounds(drawing, indices) {
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

    for (var i = 0; i < indices.length; i++) {
      var stroke = drawing.strokes[indices[i]];
      if (!stroke) continue;
      var bounds = strokeBounds(stroke);
      if (!bounds) continue;
      minX = Math.min(minX, bounds.x);
      minY = Math.min(minY, bounds.y);
      maxX = Math.max(maxX, bounds.x + bounds.w);
      maxY = Math.max(maxY, bounds.y + bounds.h);
    }

    if (minX === Infinity) return null;
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }

  function selectAllArtwork() {
    var drawing = getSelectedDrawing();
    if (!drawing) return;

    var indices = [];
    for (var i = 0; i < drawing.strokes.length; i++) {
      if (isSelectableStroke(drawing.strokes[i])) indices.push(i);
    }
    setSelectedStrokes(indices);
    drawPreview();
    log('Selecionados: ' + indices.length + ' elementos.', 'accent');
  }

  function startSelectionDrag(drawing, indices, point, handle) {
    var originals = [];
    for (var i = 0; i < indices.length; i++) {
      var stroke = drawing.strokes[indices[i]];
      if (!stroke || (stroke.tool === 'paint' && !stroke.patchUrl)) continue;
      originals.push({
        index: indices[i],
        stroke: JSON.parse(JSON.stringify(stroke))
      });
    }
    if (!originals.length) {
      log('Fill legacy selecionado: use Delete/Backspace para remover (sem patch transformável).', 'err');
      return;
    }
    if (originals.length !== indices.length) {
      log('Fill(s) legacy ignorado(s) no transform — apenas arte com patch é transformada.', 'accent');
    }

    var bounds = selectionBounds(drawing, indices);
    var mode = handle ? handle.mode : 'move';
    var center = bounds
      ? { x: bounds.x + bounds.w / 2, y: bounds.y + bounds.h / 2 }
      : point;

    state.selectionDrag = {
      indices: originals.map(function (item) { return item.index; }),
      originals: originals,
      mode: mode,
      start: point,
      bounds: bounds,
      handle: handle,
      center: center,
      startAngle: Math.atan2(point.y - center.y, point.x - center.x),
      changed: false
    };
  }

  function selectStrokeAt(event) {
    var layer = getSelectedLayer();
    var drawing = getSelectedDrawing();
    if (!layer || !drawing || layer.locked) return;

    ensureDrawingCanvas(drawing);
    var point = getCanvasPoint(event);
    var selectedIndices = state.selectedStrokeIndices || [];
    var bounds = selectedIndices.length ? selectionBounds(drawing, selectedIndices) : null;

    if (bounds) {
      var handle = selectionHandleAt(point, bounds);
      if (handle) {
        startSelectionDrag(drawing, selectedIndices, point, handle);
        try { els.preview.setPointerCapture(event.pointerId); } catch (err) { /* ignore */ }
        event.preventDefault();
        return;
      }
      if (point.x >= bounds.x && point.x <= bounds.x + bounds.w &&
          point.y >= bounds.y && point.y <= bounds.y + bounds.h) {
        startSelectionDrag(drawing, selectedIndices, point, null);
        try { els.preview.setPointerCapture(event.pointerId); } catch (err) { /* ignore */ }
        event.preventDefault();
        return;
      }
    }

    var index = findStrokeAt(drawing, point);
    if (index >= 0) {
      if (event.shiftKey) {
        var next = selectedIndices.slice();
        var at = next.indexOf(index);
        if (at >= 0) next.splice(at, 1);
        else next.push(index);
        setSelectedStrokes(next);
        drawPreview();
        log('Selecionados: ' + next.length + ' elementos.', 'accent');
        event.preventDefault();
        return;
      }

      setSelectedStrokes([index]);
      startSelectionDrag(drawing, [index], point, null);
      try { els.preview.setPointerCapture(event.pointerId); } catch (err) { /* ignore */ }
      log('Selecionado: ' + (drawing.strokes[index].tool || 'stroke') + '.', 'accent');
      event.preventDefault();
      return;
    }

    if (!event.shiftKey) clearSelection();
    if (state.selectionMode === 'lasso') {
      state.selectionLasso = {
        points: [point],
        additive: !!event.shiftKey
      };
    } else {
      state.selectionMarquee = {
        start: point,
        current: point,
        additive: !!event.shiftKey
      };
    }
    drawPreview();
    event.preventDefault();
  }

  function startCutter(event) {
    var layer = getSelectedLayer();
    var drawing = getSelectedDrawing();
    if (!layer || !drawing || layer.locked) {
      log('Cutter: selecione um desenho destravado.', 'err');
      return;
    }
    ensureDrawingCanvas(drawing);
    state.cutterLasso = {
      points: [getCanvasPoint(event)],
      drawing: drawing,
      layer: layer
    };
    try { els.preview.setPointerCapture(event.pointerId); } catch (err) { /* ignore */ }
    drawPreview();
    event.preventDefault();
  }

  function moveCutter(event) {
    var cut = state.cutterLasso;
    if (!cut) return;
    var point = getCanvasPoint(event);
    var last = cut.points[cut.points.length - 1];
    if (!last || Math.abs(point.x - last.x) + Math.abs(point.y - last.y) > 2) {
      cut.points.push(point);
    }
    drawPreview();
    event.preventDefault();
  }

  function finishCutter(event) {
    var cut = state.cutterLasso;
    state.cutterLasso = null;
    if (!cut || cut.points.length < 3) {
      drawPreview();
      if (event) event.preventDefault();
      return;
    }

    var drawing = cut.drawing;
    var nextStrokes = [];
    var removed = 0;
    var added = 0;
    var changed = false;

    for (var i = 0; i < drawing.strokes.length; i++) {
      var stroke = drawing.strokes[i];
      if (!stroke || stroke.tool === 'paint' || stroke.tool === 'text' ||
          stroke.tool === 'gap' || stroke.tool === 'stroke' ||
          stroke.tool === 'shape' || !stroke.points || stroke.points.length < 2) {
        nextStrokes.push(stroke);
        continue;
      }

      var parts = cutStrokeWithPolygon(stroke, cut.points);
      if (!parts.length) {
        removed++;
        changed = true;
        continue;
      }
      if (parts.length === 1 && parts[0].points.length === stroke.points.length) {
        nextStrokes.push(stroke);
        continue;
      }

      changed = true;
      added += parts.length;
      for (var p = 0; p < parts.length; p++) {
        nextStrokes.push(parts[p]);
      }
    }

    if (changed) {
      drawing.strokes = nextStrokes;
      state.selectedStrokeIndex = -1;
      state.selectedStrokeIndices = [];
      state.selectedVertexIndex = -1;
      commitHistory(drawing);
      redrawDrawing(drawing);
      persistDrawing(drawing);
      renderTimelineViews();
      log('Cutter: ' + removed + ' removido(s), ' + added + ' parte(s) mantida(s).', 'ok');
    } else {
      log('Cutter: nada cortado.', 'accent');
    }

    drawPreview();
    if (event) {
      try { els.preview.releasePointerCapture(event.pointerId); } catch (err) { /* ignore */ }
      event.preventDefault();
    }
  }

  function cancelCutter() {
    if (!state.cutterLasso) return false;
    state.cutterLasso = null;
    drawPreview();
    return true;
  }

  function moveSelection(event) {
    if (state.selectionLasso) {
      var lassoPoint = getCanvasPoint(event);
      var lastPoint = state.selectionLasso.points[state.selectionLasso.points.length - 1];
      if (!lastPoint ||
          Math.abs(lassoPoint.x - lastPoint.x) + Math.abs(lassoPoint.y - lastPoint.y) > 2) {
        state.selectionLasso.points.push(lassoPoint);
      }
      drawPreview();
      event.preventDefault();
      return;
    }

    if (state.selectionMarquee) {
      state.selectionMarquee.current = getCanvasPoint(event);
      drawPreview();
      event.preventDefault();
      return;
    }

    var drag = state.selectionDrag;
    if (!drag) return;

    var drawing = getSelectedDrawing();
    if (!drawing) return;

    var point = getCanvasPoint(event);
    var anchor = null;
    var sx = 1;
    var sy = 1;
    var angle = 0;
    var cos = 1;
    var sin = 0;

    if (drag.mode === 'scale' && drag.handle && drag.bounds) {
      var bounds = drag.bounds;
      if (drag.handle.edge) {
        var edge = drag.handle.edge;
        if (edge === 'left') {
          anchor = { x: bounds.x + bounds.w, y: bounds.y + bounds.h / 2 };
          sx = (point.x - anchor.x) / (bounds.x - anchor.x);
        } else if (edge === 'right') {
          anchor = { x: bounds.x, y: bounds.y + bounds.h / 2 };
          sx = (point.x - anchor.x) / (bounds.x + bounds.w - anchor.x);
        } else if (edge === 'top') {
          anchor = { x: bounds.x + bounds.w / 2, y: bounds.y + bounds.h };
          sy = (point.y - anchor.y) / (bounds.y - anchor.y);
        } else if (edge === 'bottom') {
          anchor = { x: bounds.x + bounds.w / 2, y: bounds.y };
          sy = (point.y - anchor.y) / (bounds.y + bounds.h - anchor.y);
        }
        sx = clamp(isFinite(sx) ? sx : 1, 0.05, 20);
        sy = clamp(isFinite(sy) ? sy : 1, 0.05, 20);
      } else {
        var corner = drag.handle.corners[drag.handle.corner];
        anchor = drag.handle.corners[(drag.handle.corner + 2) % 4];
        var originalX = corner.x - anchor.x;
        var originalY = corner.y - anchor.y;
        sx = originalX ? (point.x - anchor.x) / originalX : 1;
        sy = originalY ? (point.y - anchor.y) / originalY : 1;
        sx = clamp(sx, 0.05, 20);
        sy = clamp(sy, 0.05, 20);
        if (event.shiftKey) {
          var proportional = Math.max(Math.abs(sx), Math.abs(sy));
          sx = proportional;
          sy = proportional;
        }
      }
      drag.changed = Math.abs(sx - 1) > 0.001 || Math.abs(sy - 1) > 0.001;
    } else if (drag.mode === 'rotate' && drag.bounds) {
      angle = Math.atan2(point.y - drag.center.y, point.x - drag.center.x) - drag.startAngle;
      cos = Math.cos(angle);
      sin = Math.sin(angle);
      drag.changed = Math.abs(angle) > 0.001;
    } else if (drag.mode === 'move') {
      var dx = point.x - drag.start.x;
      var dy = point.y - drag.start.y;
      drag.changed = drag.changed || Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01;
    }

    for (var index = 0; index < drag.originals.length; index++) {
      var original = drag.originals[index];
      if (!drawing.strokes[original.index]) continue;
      var draft = JSON.parse(JSON.stringify(original.stroke));

      if (drag.mode === 'move') {
        translateStrokePoints(draft, point.x - drag.start.x, point.y - drag.start.y);
      } else if (drag.mode === 'scale' && anchor) {
        for (var i = 0; i < (draft.points || []).length; i++) {
          draft.points[i].x = anchor.x + (draft.points[i].x - anchor.x) * sx;
          draft.points[i].y = anchor.y + (draft.points[i].y - anchor.y) * sy;
        }
        var widthScale = drag.handle && drag.handle.edge
          ? Math.max(Math.abs(sx), Math.abs(sy))
          : (Math.abs(sx) + Math.abs(sy)) / 2;
        draft.size = Math.max(1, (Number(draft.size) || 1) * widthScale);
        if (draft.tool === 'text') {
          draft.fontSize = Math.max(8, (Number(draft.fontSize) || 48) * Math.abs(sy));
          draft.size = draft.fontSize;
        }
        if (draft.bounds) {
          draft.bounds.x = anchor.x + (draft.bounds.x - anchor.x) * sx;
          draft.bounds.y = anchor.y + (draft.bounds.y - anchor.y) * sy;
          draft.bounds.w *= Math.abs(sx);
          draft.bounds.h *= Math.abs(sy);
        }
      } else if (drag.mode === 'rotate' && drag.bounds) {
        for (var j = 0; j < (draft.points || []).length; j++) {
          var px = draft.points[j].x - drag.center.x;
          var py = draft.points[j].y - drag.center.y;
          draft.points[j].x = drag.center.x + px * cos - py * sin;
          draft.points[j].y = drag.center.y + px * sin + py * cos;
        }
        if (draft.tool === 'text') {
          var textBounds = strokeBounds(original.stroke);
          var textCenterX = textBounds.x + textBounds.w / 2;
          var textCenterY = textBounds.y + textBounds.h / 2;
          var textRelX = textCenterX - drag.center.x;
          var textRelY = textCenterY - drag.center.y;
          var textRotatedX = drag.center.x + textRelX * cos - textRelY * sin;
          var textRotatedY = drag.center.y + textRelX * sin + textRelY * cos;
          var textMetrics = measureTextStroke(original.stroke);

          draft.points[0].x = textRotatedX - textMetrics.width / 2;
          draft.points[0].y = textRotatedY - textMetrics.height / 2;
          draft.rotation = (Number(original.stroke.rotation) || 0) + (angle * 180) / Math.PI;
        }
        if (draft.tool === 'paint' && draft.bounds) {
          var patchCenterX = draft.bounds.x + draft.bounds.w / 2;
          var patchCenterY = draft.bounds.y + draft.bounds.h / 2;
          var relX = patchCenterX - drag.center.x;
          var relY = patchCenterY - drag.center.y;
          var rotatedX = drag.center.x + relX * cos - relY * sin;
          var rotatedY = drag.center.y + relX * sin + relY * cos;
          draft.bounds.x = rotatedX - draft.bounds.w / 2;
          draft.bounds.y = rotatedY - draft.bounds.h / 2;
          draft.rotation = (Number(original.stroke.rotation) || 0) + (angle * 180) / Math.PI;
        }
      }

      drawing.strokes[original.index] = draft;
    }

    redrawDrawing(drawing);
    drawPreview();
    event.preventDefault();
  }

  function finishSelectionMarquee() {
    var marquee = state.selectionMarquee;
    if (!marquee) return;

    var drawing = getSelectedDrawing();
    if (!drawing) {
      state.selectionMarquee = null;
      return;
    }

    var x1 = Math.min(marquee.start.x, marquee.current.x);
    var y1 = Math.min(marquee.start.y, marquee.current.y);
    var x2 = Math.max(marquee.start.x, marquee.current.x);
    var y2 = Math.max(marquee.start.y, marquee.current.y);

    state.selectionMarquee = null;

    if (x2 - x1 < 2 && y2 - y1 < 2) {
      drawPreview();
      return;
    }

    var indices = marquee.additive ? (state.selectedStrokeIndices || []).slice() : [];

    for (var i = 0; i < drawing.strokes.length; i++) {
      var stroke = drawing.strokes[i];
      if (!isSelectableStroke(stroke)) continue;
      var bounds = strokeBounds(stroke);
      if (!bounds) continue;
      var overlaps = bounds.x < x2 && bounds.x + bounds.w > x1 &&
        bounds.y < y2 && bounds.y + bounds.h > y1;
      if (overlaps && indices.indexOf(i) < 0) indices.push(i);
    }

    setSelectedStrokes(indices);
    drawPreview();
    log('Selecionados: ' + indices.length + ' elementos.', 'accent');
  }

  function finishSelection(event) {
    if (state.selectionMarquee) {
      finishSelectionMarquee();
      if (event) event.preventDefault();
      return;
    }

    var drag = state.selectionDrag;
    if (!drag) return;

    var drawing = getSelectedDrawing();
    if (drawing && drag.changed) {
      commitHistory(drawing);
      persistDrawing(drawing);
      renderTimelineViews();
      log('Transformados: ' + drag.indices.length + ' elemento(s).', 'ok');
    }
    state.selectionDrag = null;
    els.preview.style.cursor = '';
    if (event) {
      try { els.preview.releasePointerCapture(event.pointerId); } catch (err) { /* ignore */ }
      event.preventDefault();
    }
    drawPreview();
  }

  function cancelSelectionDrag() {
    var drag = state.selectionDrag;
    if (state.selectionMarquee) {
      state.selectionMarquee = null;
      drawPreview();
    }
    if (state.selectionLasso) {
      state.selectionLasso = null;
      drawPreview();
    }
    if (!drag) return false;

    var drawing = getSelectedDrawing();
    if (drawing) {
      for (var i = 0; i < drag.originals.length; i++) {
        var original = drag.originals[i];
        if (original.index < drawing.strokes.length) {
          drawing.strokes[original.index] = original.stroke;
        }
      }
      redrawDrawing(drawing);
      drawPreview();
    }
    state.selectionDrag = null;
    els.preview.style.cursor = '';
    return true;
  }

  function deleteSelectedStroke() {
    var layer = getSelectedLayer();
    var drawing = getSelectedDrawing();
    if (!layer || !drawing || layer.locked) return false;

    var indices = (state.tool === 'select' && state.selectedStrokeIndices.length)
      ? state.selectedStrokeIndices.slice()
      : [state.selectedStrokeIndex];
    indices = indices.filter(function (index) {
      return index >= 0 && index < drawing.strokes.length;
    }).sort(function (a, b) { return b - a; });

    if (!indices.length) return false;

    for (var i = 0; i < indices.length; i++) {
      drawing.strokes.splice(indices[i], 1);
    }

    clearSelection();
    commitHistory(drawing);
    redrawDrawing(drawing);
    persistDrawing(drawing);
    renderTimelineViews();
    drawPreview();
    log('Arte removida (' + indices.length + ' elemento(s)).', 'ok');
    return true;
  }

  function nudgeSelectedStroke(dx, dy) {
    var drawing = getSelectedDrawing();
    if (!drawing) return false;

    var indices = (state.tool === 'select' && state.selectedStrokeIndices.length)
      ? state.selectedStrokeIndices.slice()
      : [state.selectedStrokeIndex];
    indices = indices.filter(function (index) {
      return index >= 0 && index < drawing.strokes.length &&
        (drawing.strokes[index].tool !== 'paint' || drawing.strokes[index].patchUrl);
    });
    if (!indices.length) return false;

    for (var i = 0; i < indices.length; i++) {
      var draft = JSON.parse(JSON.stringify(drawing.strokes[indices[i]]));
      translateStrokePoints(draft, dx, dy);
      drawing.strokes[indices[i]] = draft;
    }

    commitHistory(drawing);
    redrawDrawing(drawing);
    persistDrawing(drawing);
    renderTimelineViews();
    drawPreview();
    return true;
  }

  function findEditableStrokeAt(drawing, point) {
    for (var i = drawing.strokes.length - 1; i >= 0; i--) {
      var stroke = drawing.strokes[i];
      if (!stroke || stroke.tool === 'paint' || stroke.tool === 'eraser' || stroke.tool === 'text') {
        continue;
      }
      if (strokeHitTest(stroke, point)) return i;
    }
    return -1;
  }

  function nearestVertex(stroke, point) {
    var points = stroke.points || [];
    var best = -1;
    var bestDistance = 11;
    for (var i = 0; i < points.length; i++) {
      var distance = Math.abs(points[i].x - point.x) + Math.abs(points[i].y - point.y);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = i;
      }
    }
    return best;
  }

  function nearestSegment(stroke, point) {
    var points = stroke.points || [];
    var best = null;

    for (var i = 1; i < points.length; i++) {
      var a = points[i - 1];
      var b = points[i];
      var dx = b.x - a.x;
      var dy = b.y - a.y;
      var lengthSq = dx * dx + dy * dy;
      if (!lengthSq) continue;

      var t = ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSq;
      t = clamp(t, 0, 1);
      var px = a.x + dx * t;
      var py = a.y + dy * t;
      var distance = Math.sqrt((point.x - px) * (point.x - px) + (point.y - py) * (point.y - py));
      if (!best || distance < best.distance) {
        best = {
          index: i - 1,
          distance: distance,
          x: px,
          y: py,
          pressure: a.pressure + (b.pressure - a.pressure) * t
        };
      }
    }

    return best;
  }

  function updateVertexInfo() {
    if (!els.vertexInfo) return;

    var drawing = getSelectedDrawing();
    var index = state.selectedStrokeIndex;
    if (!drawing || index < 0 || index >= drawing.strokes.length) {
      els.vertexInfo.textContent = '—';
      if (els.vertexWidthRow) els.vertexWidthRow.classList.add('hidden');
      return;
    }

    var stroke = drawing.strokes[index];
    var vertex = state.selectedVertexIndex;
    els.vertexInfo.textContent = (stroke.tool || 'stroke') + ' · ' +
      (stroke.points ? stroke.points.length : 0) + ' pts' +
      (vertex >= 0 ? ' · v' + (vertex + 1) : '');

    if (els.convertPath) {
      els.convertPath.classList.toggle('hidden', stroke.tool !== 'shape');
    }

    var hasWidth = false;
    for (var i = 0; i < (stroke.points || []).length; i++) {
      if (Number(stroke.points[i].width) > 0) {
        hasWidth = true;
        break;
      }
    }
    var supportsWidth = (stroke.tool === 'brush' || stroke.tool === 'pencil' ||
      (stroke.tool === 'polyline' && (hasWidth || stroke.convertedFrom))) &&
      vertex >= 0 && vertex < (stroke.points || []).length;
    if (els.vertexWidthRow) {
      els.vertexWidthRow.classList.toggle('hidden', !supportsWidth);
    }
    if (supportsWidth && els.vertexWidth) {
      var width = Math.round(stroke.points[vertex].width || pointWidth(stroke, stroke.points[vertex]));
      if (document.activeElement !== els.vertexWidth) {
        els.vertexWidth.value = String(clamp(width, 1, 200));
      }
      if (els.vertexWidthOut) els.vertexWidthOut.textContent = String(Math.round(width));
    }
   }

  function addVertexToSelectedStroke() {
    var drawing = getSelectedDrawing();
    var index = state.selectedStrokeIndex;
    if (!drawing || index < 0 || index >= drawing.strokes.length) return false;

    var stroke = drawing.strokes[index];
    if (!stroke.points || stroke.points.length < 2 || stroke.tool === 'shape' || stroke.tool === 'text') {
      log('Selecione um brush, pencil ou polyline com pelo menos 2 pontos.', 'err');
      return false;
    }

    var segment = 0;
    if (state.selectedVertexIndex >= 0) {
      segment = state.selectedVertexIndex < stroke.points.length - 1
        ? state.selectedVertexIndex
        : stroke.points.length - 2;
    }

    var a = stroke.points[segment];
    var b = stroke.points[segment + 1];
    var point = {
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      pressure: ((a.pressure || 0.5) + (b.pressure || 0.5)) / 2
    };

    stroke.points.splice(segment + 1, 0, point);
    state.selectedVertexIndex = segment + 1;
    commitHistory(drawing);
    redrawDrawing(drawing);
    persistDrawing(drawing);
    renderTimelineViews();
    drawPreview();
    log('Vértice adicionado no meio do segmento.', 'ok');
    return true;
  }

  function defaultTangent(stroke, index) {
    var points = stroke.points || [];
    var point = points[index];
    var prev = points[index - 1];
    var next = points[index + 1];
    var dx = 1;
    var dy = 0;
    var distance = 80;

    if (prev && next) {
      dx = next.x - prev.x;
      dy = next.y - prev.y;
      distance = Math.sqrt(dx * dx + dy * dy);
    } else if (next) {
      dx = next.x - point.x;
      dy = next.y - point.y;
      distance = Math.sqrt(dx * dx + dy * dy) * 2;
    } else if (prev) {
      dx = point.x - prev.x;
      dy = point.y - prev.y;
      distance = Math.sqrt(dx * dx + dy * dy) * 2;
    }

    var length = Math.sqrt(dx * dx + dy * dy) || 1;
    var handleLength = Math.min(80, Math.max(24, distance / 3));
    return {
      x: (dx / length) * handleLength,
      y: (dy / length) * handleLength
    };
  }

  function handlePositions(stroke, index) {
    var point = stroke.points[index];
    if (!point) return null;

    var tangent = defaultTangent(stroke, index);
    return {
      out: point.out
        ? { x: point.x + point.out.x, y: point.y + point.out.y }
        : { x: point.x + tangent.x, y: point.y + tangent.y },
      in: point.in
        ? { x: point.x + point.in.x, y: point.y + point.in.y }
        : { x: point.x - tangent.x, y: point.y - tangent.y },
      hasOut: !!point.out,
      hasIn: !!point.in
    };
  }

  function toggleSelectedHandles() {
    var drawing = getSelectedDrawing();
    var index = state.selectedStrokeIndex;
    var vertex = state.selectedVertexIndex;
    if (!drawing || index < 0 || index >= drawing.strokes.length || vertex < 0) return false;

    var stroke = drawing.strokes[index];
    if (!stroke.points || vertex >= stroke.points.length || stroke.tool === 'shape') return false;

    var point = stroke.points[vertex];
    if (point.in || point.out) {
      delete point.in;
      delete point.out;
      log('Handles removidos — segmentos retos.', 'ok');
    } else {
      var tangent = defaultTangent(stroke, vertex);
      point.out = { x: tangent.x, y: tangent.y };
      point.in = { x: -tangent.x, y: -tangent.y };
      log('Handles Bézier criados.', 'ok');
    }

    commitHistory(drawing);
    redrawDrawing(drawing);
    persistDrawing(drawing);
    renderTimelineViews();
    drawPreview();
    return true;
  }

  function editableSelection() {
    var layer = getSelectedLayer();
    var drawing = getSelectedDrawing();
    if (!layer || !drawing || layer.locked) return null;
    var indices = state.selectedStrokeIndices || [];
    if (!indices.length && state.selectedStrokeIndex >= 0) {
      indices = [state.selectedStrokeIndex];
    }
    indices = indices.filter(function (index) {
      var stroke = drawing.strokes[index];
      return stroke && stroke.tool !== 'paint' && stroke.tool !== 'text' &&
        stroke.points && stroke.points.length >= 3;
    });
    return indices.length ? { drawing: drawing, indices: indices } : null;
  }

  function smoothStrokePoints(stroke, iterations) {
    if (!stroke || !stroke.points || stroke.points.length < 3) return false;
    var count = Math.max(1, Math.min(10, Number(iterations) || 1));
    var points = stroke.points;
    var closed = points.length > 2 &&
      Math.abs(points[0].x - points[points.length - 1].x) < 0.01 &&
      Math.abs(points[0].y - points[points.length - 1].y) < 0.01;

    for (var it = 0; it < count; it++) {
      var next = points.map(function (point) { return JSON.parse(JSON.stringify(point)); });
      var start = closed ? 0 : 1;
      var end = points.length - 1;
      for (var i = start; i < end; i++) {
        var prev = points[(i - 1 + points.length) % points.length];
        var cur = points[i];
        var nxt = points[(i + 1) % points.length];
        next[i].x = prev.x * 0.25 + cur.x * 0.5 + nxt.x * 0.25;
        next[i].y = prev.y * 0.25 + cur.y * 0.5 + nxt.y * 0.25;
      }
      if (closed) {
        next[next.length - 1].x = next[0].x;
        next[next.length - 1].y = next[0].y;
      }
      points = next;
    }
    stroke.points = points;
    return true;
  }

  function simplifyStrokePoints(stroke, tolerance) {
    if (!stroke || !stroke.points || stroke.points.length < 3) return false;
    var tol = Math.max(0.1, Number(tolerance) || 1.5);

    function reduce(list) {
      if (list.length < 3) return list;
      var first = list[0];
      var last = list[list.length - 1];
      var maxDistance = -1;
      var index = -1;
      for (var i = 1; i < list.length - 1; i++) {
        var distance = pointToSegmentDistance(list[i], first, last);
        if (distance > maxDistance) {
          maxDistance = distance;
          index = i;
        }
      }
      if (maxDistance > tol && index > 0) {
        var left = reduce(list.slice(0, index + 1));
        var right = reduce(list.slice(index));
        return left.slice(0, -1).concat(right);
      }
      return [first, last];
    }

    var simplified = reduce(stroke.points);
    if (simplified.length >= stroke.points.length) return false;
    stroke.points = simplified;
    return true;
  }

  function smoothSelectedStrokes() {
    var target = editableSelection();
    if (!target) {
      log('Selecione um traço com 3+ pontos (Edit Points) para suavizar.', 'err');
      return;
    }
    var changed = 0;
    for (var i = 0; i < target.indices.length; i++) {
      if (smoothStrokePoints(target.drawing.strokes[target.indices[i]], 2)) changed++;
    }
    if (!changed) return;
    commitHistory(target.drawing);
    redrawDrawing(target.drawing);
    persistDrawing(target.drawing);
    renderTimelineViews();
    drawPreview();
    log('Smooth: ' + changed + ' traço(s).', 'ok');
  }

  function simplifySelectedStrokes() {
    var target = editableSelection();
    if (!target) {
      log('Selecione um traço com 3+ pontos (Edit Points) para simplificar.', 'err');
      return;
    }
    var before = 0;
    var after = 0;
    var changed = 0;
    for (var i = 0; i < target.indices.length; i++) {
      var stroke = target.drawing.strokes[target.indices[i]];
      var count = stroke.points.length;
      if (simplifyStrokePoints(stroke, 1.5)) {
        changed++;
        before += count;
        after += stroke.points.length;
      }
    }
    if (!changed) {
      log('Simplify: nada para remover com a tolerância atual.', 'accent');
      return;
    }
    commitHistory(target.drawing);
    redrawDrawing(target.drawing);
    persistDrawing(target.drawing);
    renderTimelineViews();
    drawPreview();
    log('Simplify: ' + before + ' → ' + after + ' pontos em ' + changed + ' traço(s).', 'ok');
  }

  function setSelectedVertexWidth(value, commit) {
    var drawing = getSelectedDrawing();
    var index = state.selectedStrokeIndex;
    var vertex = state.selectedVertexIndex;
    if (!drawing || index < 0 || index >= drawing.strokes.length || vertex < 0) return false;

    var stroke = drawing.strokes[index];
    var polylineWidth = stroke.tool === 'polyline' &&
      (stroke.convertedFrom || (stroke.points || []).some(function (p) { return Number(p.width) > 0; }));
    if ((stroke.tool !== 'brush' && stroke.tool !== 'pencil' && !polylineWidth) ||
        !stroke.points || vertex >= stroke.points.length) {
      return false;
    }

    var width = clamp(Number(value) || 1, 1, 200);
    stroke.points[vertex].width = width;
    if (commit) {
      commitHistory(drawing);
      persistDrawing(drawing);
      renderTimelineViews();
      log('Largura do vértice: ' + Math.round(width) + ' px.', 'ok');
    }
    redrawDrawing(drawing);
    drawPreview();
    if (els.vertexWidthOut) els.vertexWidthOut.textContent = String(Math.round(width));
    return true;
  }

  function resetSelectedVertexWidth() {
    var drawing = getSelectedDrawing();
    var index = state.selectedStrokeIndex;
    var vertex = state.selectedVertexIndex;
    if (!drawing || index < 0 || index >= drawing.strokes.length || vertex < 0) return false;

    var stroke = drawing.strokes[index];
    if (!stroke.points || vertex >= stroke.points.length) return false;

    delete stroke.points[vertex].width;
    commitHistory(drawing);
    redrawDrawing(drawing);
    persistDrawing(drawing);
    renderTimelineViews();
    drawPreview();
    log('Largura do vértice resetada (volta à pressão).', 'ok');
    return true;
  }

  function adjustVertexWidth(delta) {
    var drawing = getSelectedDrawing();
    var index = state.selectedStrokeIndex;
    var vertex = state.selectedVertexIndex;
    if (!drawing || index < 0 || index >= drawing.strokes.length || vertex < 0) return false;

    var stroke = drawing.strokes[index];
    if (!stroke.points || vertex >= stroke.points.length) return false;

    var current = pointWidth(stroke, stroke.points[vertex]);
    return setSelectedVertexWidth(current + delta, true);
  }

  function convertSelectedShapeToPath() {
    var drawing = getSelectedDrawing();
    var index = state.selectedStrokeIndex;
    if (!drawing || index < 0 || index >= drawing.strokes.length) return false;

    var stroke = drawing.strokes[index];
    if (!stroke || stroke.tool !== 'shape' || !stroke.points || stroke.points.length < 2) {
      log('Selecione um shape (line/rect/ellipse) com Edit Points.', 'err');
      return false;
    }

    var from = stroke.points[0];
    var to = stroke.points[stroke.points.length - 1];
    var points = [];
    var closed = stroke.shape !== 'line';

    if (stroke.shape === 'rect') {
      var left = Math.min(from.x, to.x);
      var right = Math.max(from.x, to.x);
      var top = Math.min(from.y, to.y);
      var bottom = Math.max(from.y, to.y);
      points = [
        { x: left, y: top },
        { x: right, y: top },
        { x: right, y: bottom },
        { x: left, y: bottom }
      ];
    } else if (stroke.shape === 'ellipse') {
      var cx = (from.x + to.x) / 2;
      var cy = (from.y + to.y) / 2;
      var rx = Math.abs(to.x - from.x) / 2;
      var ry = Math.abs(to.y - from.y) / 2;
      for (var i = 0; i < 24; i++) {
        var angle = (Math.PI * 2 * i) / 24;
        points.push({ x: cx + Math.cos(angle) * rx, y: cy + Math.sin(angle) * ry });
      }
    } else {
      points = [{ x: from.x, y: from.y }, { x: to.x, y: to.y }];
      closed = false;
    }

    for (var j = 0; j < points.length; j++) {
      points[j].pressure = 0.5;
      points[j].width = Math.max(1, Number(stroke.size) || 2);
    }

    var action = {
      tool: 'polyline',
      engine: 'pixel',
      color: stroke.color,
      size: Math.max(1, Number(stroke.size) || 2),
      opacity: Number(stroke.opacity) || 1,
      brushId: 'round',
      spacing: 25,
      tipAngle: 0,
      roundness: 100,
      closed: closed,
      convertedFrom: stroke.shape,
      points: points
    };

    drawing.strokes[index] = action;
    state.selectedVertexIndex = -1;
    commitHistory(drawing);
    redrawDrawing(drawing);
    persistDrawing(drawing);
    renderTimelineViews();
    drawPreview();
    log('Shape convertido em path editável (' + points.length + ' pontos).', 'ok');
    return true;
  }

  function drawVertexOverlay(ctx) {
    if (state.tool !== 'vertex') return;

    var drawing = getSelectedDrawing();
    var index = state.selectedStrokeIndex;
    if (!drawing || index < 0 || index >= drawing.strokes.length) return;

    var stroke = drawing.strokes[index];
    if (!stroke || !stroke.points || !stroke.points.length) return;
    if (stroke.tool === 'paint' || stroke.tool === 'eraser' || stroke.tool === 'text') return;

    var points = stroke.points;
    ctx.save();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255, 107, 74, 0.85)';
    ctx.setLineDash([4, 4]);

    if (points.length > 1 && stroke.tool !== 'shape') {
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (var i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
      if (stroke.closed) ctx.closePath();
      ctx.stroke();
    }

    ctx.setLineDash([]);
    for (var j = 0; j < points.length; j++) {
      var selected = j === state.selectedVertexIndex;
      var size = selected ? 9 : 7;
      ctx.fillStyle = selected ? '#ff6b4a' : '#ffffff';
      ctx.fillRect(points[j].x - size / 2, points[j].y - size / 2, size, size);
      ctx.strokeStyle = '#ff6b4a';
      ctx.strokeRect(points[j].x - size / 2, points[j].y - size / 2, size, size);
    }

    if (state.selectedVertexIndex >= 0 && stroke.tool !== 'shape') {
      var vertexPoint = points[state.selectedVertexIndex];

      var widthCapable = stroke.tool === 'brush' || stroke.tool === 'pencil' ||
        (stroke.tool === 'polyline' && (stroke.convertedFrom || points.some(function (p) { return Number(p.width) > 0; })));
      if (vertexPoint && widthCapable) {
        var width = pointWidth(stroke, vertexPoint);
        var tangent = defaultTangent(stroke, state.selectedVertexIndex);
        var tangentLength = Math.sqrt(tangent.x * tangent.x + tangent.y * tangent.y) || 1;
        var perpX = -tangent.y / tangentLength;
        var perpY = tangent.x / tangentLength;
        var half = width / 2;

        ctx.save();
        ctx.strokeStyle = '#ff6b4a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(vertexPoint.x + perpX * half, vertexPoint.y + perpY * half);
        ctx.lineTo(vertexPoint.x - perpX * half, vertexPoint.y - perpY * half);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(vertexPoint.x + perpX * half, vertexPoint.y + perpY * half, 3, 0, Math.PI * 2);
        ctx.arc(vertexPoint.x - perpX * half, vertexPoint.y - perpY * half, 3, 0, Math.PI * 2);
        ctx.fillStyle = '#ff6b4a';
        ctx.fill();
        ctx.restore();
      }

      var handles = handlePositions(stroke, state.selectedVertexIndex);
      if (vertexPoint && handles) {
        var pairs = [
          { handle: handles.out, virtual: !handles.hasOut, color: '#ff6b4a' },
          { handle: handles.in, virtual: !handles.hasIn, color: '#4c8dff' }
        ];

        for (var h = 0; h < pairs.length; h++) {
          var item = pairs[h];
          ctx.save();
          ctx.globalAlpha = item.virtual ? 0.5 : 1;
          ctx.strokeStyle = item.color;
          ctx.setLineDash(item.virtual ? [3, 3] : []);
          ctx.beginPath();
          ctx.moveTo(vertexPoint.x, vertexPoint.y);
          ctx.lineTo(item.handle.x, item.handle.y);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.arc(item.handle.x, item.handle.y, 5, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
    }
    ctx.restore();
  }

  function startVertexDrag(drawing, index, pointIndex, point, original) {
    state.vertexDrag = {
      mode: 'vertex',
      index: index,
      pointIndex: pointIndex,
      start: point,
      original: original || JSON.parse(JSON.stringify(drawing.strokes[index])),
      changed: false
    };
    state.selectedVertexIndex = pointIndex;
  }

  function startHandleDrag(drawing, index, pointIndex, handle, point) {
    state.vertexDrag = {
      mode: 'handle',
      handle: handle,
      index: index,
      pointIndex: pointIndex,
      start: point,
      original: JSON.parse(JSON.stringify(drawing.strokes[index])),
      changed: false
    };
    state.selectedVertexIndex = pointIndex;
  }

  function vertexPointerDown(event) {
    var layer = getSelectedLayer();
    var drawing = getSelectedDrawing();
    if (!layer || !drawing || layer.locked) return;

    ensureDrawingCanvas(drawing);
    var point = getCanvasPoint(event);

    if (state.selectedStrokeIndex >= 0 && state.selectedStrokeIndex < drawing.strokes.length) {
      var stroke = drawing.strokes[state.selectedStrokeIndex];

      if (state.selectedVertexIndex >= 0 && stroke.tool !== 'shape') {
        var handles = handlePositions(stroke, state.selectedVertexIndex);
        if (handles) {
          var outDistance = Math.abs(point.x - handles.out.x) + Math.abs(point.y - handles.out.y);
          var inDistance = Math.abs(point.x - handles.in.x) + Math.abs(point.y - handles.in.y);
          if (outDistance <= 11) {
            startHandleDrag(drawing, state.selectedStrokeIndex, state.selectedVertexIndex, 'out', point);
            try { els.preview.setPointerCapture(event.pointerId); } catch (err) { /* ignore */ }
            event.preventDefault();
            return;
          }
          if (inDistance <= 11) {
            startHandleDrag(drawing, state.selectedStrokeIndex, state.selectedVertexIndex, 'in', point);
            try { els.preview.setPointerCapture(event.pointerId); } catch (err) { /* ignore */ }
            event.preventDefault();
            return;
          }
        }
      }

      var vertex = nearestVertex(stroke, point);

      if (vertex >= 0) {
        if (event.altKey) {
          state.selectedVertexIndex = vertex;
          var vertexPoint = stroke.points[vertex];
          if (vertexPoint.in || vertexPoint.out) {
            delete vertexPoint.in;
            delete vertexPoint.out;
            commitHistory(drawing);
            redrawDrawing(drawing);
            persistDrawing(drawing);
            renderTimelineViews();
            drawPreview();
            log('Handles removidos — segmentos retos.', 'ok');
          } else {
            log('Esse vértice não tem handles.', 'err');
          }
          event.preventDefault();
          return;
        }
        startVertexDrag(drawing, state.selectedStrokeIndex, vertex, point);
        try { els.preview.setPointerCapture(event.pointerId); } catch (err) { /* ignore */ }
        event.preventDefault();
        return;
      }

      if ((event.ctrlKey || event.metaKey) && stroke.tool !== 'shape') {
        var segment = nearestSegment(stroke, point);
        if (segment && segment.distance < 14) {
          var original = JSON.parse(JSON.stringify(stroke));
          var newPoint = {
            x: segment.x,
            y: segment.y,
            pressure: segment.pressure
          };
          stroke.points.splice(segment.index + 1, 0, newPoint);
          state.vertexDrag = {
            index: state.selectedStrokeIndex,
            pointIndex: segment.index + 1,
            start: point,
            original: original,
            changed: true
          };
          state.selectedVertexIndex = segment.index + 1;
          redrawDrawing(drawing);
          drawPreview();
          try { els.preview.setPointerCapture(event.pointerId); } catch (err) { /* ignore */ }
          log('Vértice adicionado (Ctrl+click).', 'ok');
          event.preventDefault();
          return;
        }
      }
    }

    var index = findEditableStrokeAt(drawing, point);
    state.selectedStrokeIndex = index;
    state.selectedStrokeIndices = index >= 0 ? [index] : [];
    state.selectedVertexIndex = -1;
    state.vertexDrag = null;
    if (index >= 0) {
      log('Edit Points: ' + drawing.strokes[index].tool + ' selecionado.', 'accent');
    }
    drawPreview();
    event.preventDefault();
  }

  function moveVertex(event) {
    var drag = state.vertexDrag;
    if (!drag) return;

    var drawing = getSelectedDrawing();
    if (!drawing || drag.index >= drawing.strokes.length) return;
    var stroke = drawing.strokes[drag.index];
    if (!stroke || drag.pointIndex >= stroke.points.length) return;

    var point = getCanvasPoint(event);
    var vertexPoint = stroke.points[drag.pointIndex];

    if (drag.mode === 'handle') {
      var dx = point.x - vertexPoint.x;
      var dy = point.y - vertexPoint.y;

      if (drag.handle === 'out') {
        vertexPoint.out = { x: dx, y: dy };
        if (!event.altKey) vertexPoint.in = { x: -dx, y: -dy };
      } else {
        vertexPoint.in = { x: dx, y: dy };
        if (!event.altKey) vertexPoint.out = { x: -dx, y: -dy };
      }
    } else {
      vertexPoint.x = point.x;
      vertexPoint.y = point.y;
    }

    drag.changed = true;
    redrawDrawing(drawing);
    drawPreview();
    event.preventDefault();
  }

  function finishVertexDrag(event) {
    var drag = state.vertexDrag;
    if (!drag) return;

    var drawing = getSelectedDrawing();
    if (drawing && drag.changed) {
      commitHistory(drawing);
      persistDrawing(drawing);
      renderTimelineViews();
      log('Vértices atualizados.', 'ok');
    }
    state.vertexDrag = null;
    if (event) {
      try { els.preview.releasePointerCapture(event.pointerId); } catch (err) { /* ignore */ }
      event.preventDefault();
    }
    drawPreview();
  }

  function cancelVertexDrag() {
    var drag = state.vertexDrag;
    if (!drag) return false;
    var drawing = getSelectedDrawing();
    if (drawing && drag.index < drawing.strokes.length) {
      drawing.strokes[drag.index] = drag.original;
      redrawDrawing(drawing);
      drawPreview();
    }
    state.vertexDrag = null;
    return true;
  }

  function removeSelectedVertex() {
    var drawing = getSelectedDrawing();
    var index = state.selectedStrokeIndex;
    var vertex = state.selectedVertexIndex;
    if (!drawing || index < 0 || index >= drawing.strokes.length || vertex < 0) return false;

    var stroke = drawing.strokes[index];
    if (!stroke.points || stroke.points.length <= 2) {
      log('O traço precisa de pelo menos 2 vértices.', 'err');
      return false;
    }

    stroke.points.splice(vertex, 1);
    state.selectedVertexIndex = -1;
    commitHistory(drawing);
    redrawDrawing(drawing);
    persistDrawing(drawing);
    renderTimelineViews();
    drawPreview();
    log('Vértice removido.', 'ok');
    return true;
  }

  function nudgeSelectedVertex(dx, dy) {
    var drawing = getSelectedDrawing();
    var index = state.selectedStrokeIndex;
    var vertex = state.selectedVertexIndex;
    if (!drawing || index < 0 || index >= drawing.strokes.length || vertex < 0) return false;

    var stroke = drawing.strokes[index];
    if (!stroke.points || vertex >= stroke.points.length) return false;

    stroke.points[vertex].x += dx;
    stroke.points[vertex].y += dy;
    commitHistory(drawing);
    redrawDrawing(drawing);
    persistDrawing(drawing);
    renderTimelineViews();
    drawPreview();
    return true;
  }

  function nudgeWithTool(dx, dy) {
    if (state.tool === 'vertex' && state.selectedVertexIndex >= 0) {
      return nudgeSelectedVertex(dx, dy);
    }
    if ((state.tool === 'select' || state.tool === 'vertex') && state.selectedStrokeIndex >= 0) {
      return nudgeSelectedStroke(dx, dy);
    }
    return false;
  }

  function persistDrawing(drawing) {
    if (!drawing.canvas) return;

    if (!drawing.strokes.length) {
      drawing.path = drawing.originalPath || null;
      drawing.url = drawing.originalUrl || null;
      drawing.image = drawing.baseImage || null;
      return;
    }

    var dataUrl = drawing.canvas.toDataURL('image/png');
    drawing.url = dataUrl;
    drawing.image = drawing.canvas;

    if (!isCEP()) return;

    try {
      var fs = getNode('fs');
      var path = getNode('path');
      var os = getNode('os');
      var BufferCtor = getNode('buffer').Buffer;
      var dir = path.join(os.homedir(), 'Documents', 'AnimationDesk', 'cache', 'drawings');
      fs.mkdirSync(dir, { recursive: true });
      var outPath = path.join(dir, drawing.id + '.png');
      fs.writeFileSync(outPath, BufferCtor.from(dataUrl.split(',')[1], 'base64'));
      drawing.path = outPath;
    } catch (err) {
      log('Falha ao salvar o desenho: ' + err.message, 'err');
    }
  }

  function startStroke(event) {
    if (state.tool !== 'brush' && state.tool !== 'eraser' && state.tool !== 'pencil' &&
        state.tool !== 'gap' && state.tool !== 'stroke') return;

    var layer = getSelectedLayer();
    var drawing = getSelectedDrawing();
    if (!layer || !drawing) {
      log('Selecione um desenho na timeline antes de desenhar.', 'err');
      return;
    }
    if (layer.locked) {
      log('A camada "' + layer.name + '" está travada.', 'err');
      return;
    }

    var active = getActiveDrawing(layer, state.currentFrame);
    if (!active || active.drawing !== drawing) {
      state.currentFrame = drawingStartFrame(layer, state.selectedDrawingIndex);
      renderAll();
    }

    ensureDrawingCanvas(drawing);
    var isBarrier = state.tool === 'gap' || state.tool === 'stroke';
    var point = getCanvasPoint(event);
    if (!isBarrier && event.altKey) {
      var connectStart = nearestStrokePoint(drawing, point, 16);
      if (connectStart) {
        point = { x: connectStart.x, y: connectStart.y, pressure: point.pressure };
      }
    }
    var brush = state.currentBrush || { id: 'round', spacing: 25, angle: 0, roundness: 100 };
    var stroke = {
      tool: state.tool,
      engine: isBarrier ? 'vector' : (state.tool === 'pencil' ? 'vector' : state.brushEngine),
      color: isBarrier ? '#ff2fa0' : state.currentColor,
      size: isBarrier ? 3 : Math.max(1, Number(els.brushSize.value) || 12),
      opacity: isBarrier ? 1 : Math.max(0.01, Math.min(1, (Number(els.brushOpacity.value) || 100) / 100)),
      brushId: isBarrier ? 'round' : (state.tool === 'pencil' ? 'round' : (brush.id || 'round')),
      spacing: isBarrier ? 100 : (brush.spacing || 25),
      tipAngle: isBarrier ? 0 : (state.tool === 'pencil' ? 0 : (brush.angle || 0)),
      roundness: isBarrier ? 100 : (state.tool === 'pencil' ? 100 : (brush.roundness || 100)),
      points: [point],
      _straight: isBarrier ? state.tool === 'gap' : !!event.shiftKey,
      _barrier: isBarrier,
      _angleLock: null,
      _closeShape: isBarrier ? false : !!(event.ctrlKey || event.metaKey)
    };

    if (!isBarrier) beginStabilizer(stroke, point);

    state.currentStroke = stroke;
    state.currentStrokeDrawing = drawing;
    if (!isBarrier && !stroke._straight) {
      if (stroke.engine !== 'vector' && stroke.brushId !== 'round') {
        drawTipStamp(drawing.canvas.getContext('2d'), stroke, point);
      } else {
        drawStrokeDot(drawing.canvas.getContext('2d'), stroke, point);
      }
    }
    if (!isBarrier) drawing.image = drawing.canvas;

    event.preventDefault();
    try { els.preview.setPointerCapture(event.pointerId); } catch (err) { /* ignore */ }
    drawPreview();
  }

  function continueStroke(event) {
    if (!state.currentStroke || !state.currentStrokeDrawing) return;

    var drawing = state.currentStrokeDrawing;
    var stroke = state.currentStroke;
    var isBarrier = stroke.tool === 'gap' || stroke.tool === 'stroke';

    if (isBarrier) {
      if (stroke.tool === 'gap') {
        stroke.points = [stroke.points[0], getCanvasPoint(event)];
      } else {
        var barrierEvents = (typeof event.getCoalescedEvents === 'function')
          ? event.getCoalescedEvents() : [event];
        if (!barrierEvents || !barrierEvents.length) barrierEvents = [event];
        for (var bi = 0; bi < barrierEvents.length; bi++) {
          var barrierPoint = getCanvasPoint(barrierEvents[bi]);
          var barrierLast = stroke.points[stroke.points.length - 1];
          if (!barrierLast ||
              Math.abs(barrierPoint.x - barrierLast.x) + Math.abs(barrierPoint.y - barrierLast.y) > 0.01) {
            stroke.points.push(barrierPoint);
          }
        }
      }
      event.preventDefault();
      drawPreview();
      return;
    }

    if (event.ctrlKey || event.metaKey) {
      stroke._closeShape = true;
    }

    if (!stroke._straight && event.shiftKey) {
      stroke._straight = true;
      stroke._angleLock = null;
    }

    if (stroke._straight) {
      var start = stroke.points[0];
      var end = straightEndpoint(stroke, event);
      stroke.points = [start, end];
      redrawDrawing(drawing);
      stroke._tipCarry = 0;
      drawStrokeSegment(drawing.canvas.getContext('2d'), stroke, start, end);
      drawing.image = drawing.canvas;
      event.preventDefault();
      drawPreview();
      return;
    }

    var events = (typeof event.getCoalescedEvents === 'function') ? event.getCoalescedEvents() : [event];
    if (!events || !events.length) events = [event];

    var ctx = drawing.canvas.getContext('2d');
    for (var i = 0; i < events.length; i++) {
      var raw = getCanvasPoint(events[i]);
      var point = stabilizePoint(stroke, raw);
      var last = stroke.points[stroke.points.length - 1];
      drawStrokeSegment(ctx, stroke, last, point);
      stroke.points.push(point);
    }

    drawing.image = drawing.canvas;
    event.preventDefault();
    drawPreview();
  }

  function finishStroke(event) {
    if (!state.currentStroke || !state.currentStrokeDrawing) return;

    var drawing = state.currentStrokeDrawing;
    var stroke = state.currentStroke;
    var ctx = drawing.canvas.getContext('2d');
    var isBarrier = stroke.tool === 'gap' || stroke.tool === 'stroke';

    if (isBarrier) {
      if (stroke.tool === 'gap') {
        if (event) stroke.points = [stroke.points[0], getCanvasPoint(event)];
      } else if (event) {
        var barrierLast = stroke.points[stroke.points.length - 1];
        var barrierEnd = getCanvasPoint(event);
        if (!barrierLast ||
            Math.abs(barrierEnd.x - barrierLast.x) + Math.abs(barrierEnd.y - barrierLast.y) > 0.01) {
          stroke.points.push(barrierEnd);
        }
      }

      if (stroke.points.length >= 2) {
        drawing.strokes.push(stroke);
        commitHistory(drawing);
        persistDrawing(drawing);
        renderTimelineViews();
        drawPreview();
        log(stroke.tool === 'gap'
          ? 'Close Gap: barreira invisível criada.'
          : 'Invisible Stroke: barreira invisível criada.', 'ok');
      }

      state.currentStroke = null;
      state.currentStrokeDrawing = null;
      try { els.preview.releasePointerCapture(event.pointerId); } catch (err) { /* ignore */ }
      return;
    }

    if (event && (event.ctrlKey || event.metaKey)) {
      stroke._closeShape = true;
    }

    if (stroke._straight) {
      var start = stroke.points[0];
      var end = straightEndpoint(stroke, event);
      if (Math.abs(end.x - start.x) + Math.abs(end.y - start.y) > 0.01) {
        stroke.points = [start, end];
        redrawDrawing(drawing);
        stroke._tipCarry = 0;
        drawStrokeSegment(ctx, stroke, start, end);
      } else {
        stroke.points = [start];
        redrawDrawing(drawing);
        if (stroke.engine !== 'vector' && stroke.brushId !== 'round') {
          drawTipStamp(ctx, stroke, start);
        } else {
          drawStrokeDot(ctx, stroke, start);
        }
      }
      drawing.image = drawing.canvas;
    } else {
      finishStabilized(stroke, ctx, event);
    }

    if (event && event.altKey && stroke.points.length) {
      var lastPoint = stroke.points[stroke.points.length - 1];
      var connectEnd = nearestStrokePoint(drawing, lastPoint, 16);
      if (connectEnd && Math.abs(connectEnd.x - lastPoint.x) + Math.abs(connectEnd.y - lastPoint.y) > 0.01) {
        drawStrokeSegment(ctx, stroke, lastPoint, connectEnd);
        stroke.points.push(connectEnd);
      }
    }

    if (stroke._closeShape && !stroke._straight && stroke.points.length >= 2) {
      var firstPoint = stroke.points[0];
      var closeLast = stroke.points[stroke.points.length - 1];
      if (Math.abs(firstPoint.x - closeLast.x) + Math.abs(firstPoint.y - closeLast.y) > 0.01) {
        drawStrokeSegment(ctx, stroke, closeLast, firstPoint);
        stroke.points.push({ x: firstPoint.x, y: firstPoint.y, pressure: firstPoint.pressure });
      }
    }

    if (stroke.points.length > 0) {
      drawing.strokes.push(stroke);
      commitHistory(drawing);
      persistDrawing(drawing);
      renderTimelineViews();
      drawPreview();
      if (drawing.strokes.length === 1) {
        log('Primeiro traço salvo em "' + drawing.name + '".', 'ok');
      }
    }

    state.currentStroke = null;
    state.currentStrokeDrawing = null;
    stroke._tipCarry = 0;
    try { els.preview.releasePointerCapture(event.pointerId); } catch (err) { /* ignore */ }
  }

  function resetHistory(drawing) {
    drawing.history = [drawing.strokes.map(serializeStroke)];
    drawing.historyIndex = 0;
    drawing.redoStack = [];
  }

  function commitHistory(drawing) {
    if (!drawing.history) resetHistory(drawing);

    var snapshot = drawing.strokes.map(serializeStroke);
    drawing.history = drawing.history.slice(0, drawing.historyIndex + 1);
    drawing.history.push(snapshot);
    drawing.historyIndex = drawing.history.length - 1;

    if (drawing.history.length > 80) {
      drawing.history.shift();
      drawing.historyIndex--;
    }
    drawing.redoStack = [];
  }

  function restoreHistory(drawing) {
    drawing.strokes = normalizeStrokes(drawing.history[drawing.historyIndex] || []);
    drawing.redoStack = [];
    state.selectedStrokeIndices = state.selectedStrokeIndices.filter(function (index) {
      return index < drawing.strokes.length;
    });
    if (state.selectedStrokeIndex >= drawing.strokes.length) {
      state.selectedStrokeIndex = state.selectedStrokeIndices.length
        ? state.selectedStrokeIndices[state.selectedStrokeIndices.length - 1]
        : -1;
    }
    if (state.selectedVertexIndex >= 0 && !drawing.strokes[state.selectedStrokeIndex]) {
      state.selectedVertexIndex = -1;
    }
    redrawDrawing(drawing);
    persistDrawing(drawing);
    renderTimelineViews();
    drawPreview();
  }

  function undoStroke() {
    var layer = getSelectedLayer();
    var drawing = getSelectedDrawing();
    if (!layer || !drawing || layer.locked) return;
    if (!drawing.history) resetHistory(drawing);
    if (drawing.historyIndex <= 0) {
      log('Nada para desfazer neste desenho.', 'err');
      return;
    }

    drawing.historyIndex--;
    restoreHistory(drawing);
    log('Undo: ' + drawing.strokes.length + ' ação(ões) restante(s).', 'accent');
  }

  function redoStroke() {
    var layer = getSelectedLayer();
    var drawing = getSelectedDrawing();
    if (!layer || !drawing || layer.locked) return;
    if (!drawing.history) resetHistory(drawing);
    if (drawing.historyIndex >= drawing.history.length - 1) {
      log('Nada para refazer neste desenho.', 'err');
      return;
    }

    drawing.historyIndex++;
    restoreHistory(drawing);
    log('Redo: ' + drawing.strokes.length + ' ação(ões).', 'accent');
  }

  function hideBrushRing() {
    if (els.brushRing) els.brushRing.hidden = true;
  }

  function updateBrushRing(event) {
    if (!els.brushRing) return;

    var tool = state.tool;
    if (tool !== 'brush' && tool !== 'pencil' && tool !== 'eraser') {
      hideBrushRing();
      return;
    }
    if (state.playing || state.panning || state.zooming) {
      hideBrushRing();
      return;
    }

    var preview = els.preview;
    var stage = els.cameraStage || (preview && preview.parentElement);
    if (!preview || !stage) return;

    var rect = preview.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      hideBrushRing();
      return;
    }
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) {
      hideBrushRing();
      return;
    }

    var stageRect = stage.getBoundingClientRect();
    var scale = rect.width / Math.max(1, state.width);
    var size = Math.max(1, Number(els.brushSize ? els.brushSize.value : 12) || 12);
    var diameter = Math.max(3, size * scale);

    els.brushRing.hidden = false;
    els.brushRing.style.width = diameter + 'px';
    els.brushRing.style.height = diameter + 'px';
    els.brushRing.style.left = (event.clientX - stageRect.left) + 'px';
    els.brushRing.style.top = (event.clientY - stageRect.top) + 'px';
  }

  function setTool(tool, silent) {
    if (tool !== 'select' && tool !== 'vertex' && tool !== 'brush' && tool !== 'pencil' && tool !== 'eraser' &&
        tool !== 'paint' && tool !== 'gap' && tool !== 'stroke' && tool !== 'eyedropper' && tool !== 'cutter' &&
        tool !== 'line' && tool !== 'rect' && tool !== 'ellipse' &&
        tool !== 'polyline' && tool !== 'text' &&
        tool !== 'pan' && tool !== 'zoom') {
      if (!silent) log(tool + ': Fase 2.');
      return;
    }

    if (state.selectionDrag) {
      finishSelection(null);
    }
    if (state.selectionMarquee) {
      state.selectionMarquee = null;
    }
    if (state.selectionLasso) {
      state.selectionLasso = null;
    }
    if (state.vertexDrag) {
      finishVertexDrag(null);
    }
    if (state.cutterLasso) {
      state.cutterLasso = null;
    }

    if (state.polyline.active && tool !== 'polyline') {
      cancelPolyline(true);
    }

    state.tool = tool;
    state.panning = false;
    hideBrushRing();
    if (els.cameraStage) {
      els.cameraStage.classList.remove('panning');
      els.cameraStage.classList.toggle('pan-mode', tool === 'pan');
      els.cameraStage.classList.toggle('zoom-mode', tool === 'zoom');
    }

    var buttons = document.querySelectorAll('.tool[data-tool]');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].classList.toggle('active', buttons[i].dataset.tool === tool);
    }
    var draws = tool === 'brush' || tool === 'pencil' || tool === 'eraser' || tool === 'paint' ||
      tool === 'gap' || tool === 'stroke' ||
      tool === 'eyedropper' || tool === 'line' || tool === 'rect' || tool === 'ellipse' ||
      tool === 'polyline' || tool === 'text' || tool === 'vertex' || tool === 'cutter';
    els.preview.classList.toggle('drawing-mode', draws);
    els.toolLabel.textContent = {
      select: 'Select',
      vertex: 'Points',
      brush: 'Brush',
      pencil: 'Pencil',
      eraser: 'Eraser',
      paint: 'Paint',
      gap: 'Close Gap',
      stroke: 'Invisible Stroke',
      cutter: 'Cutter',
      eyedropper: 'Eyedropper',
      line: 'Line',
      rect: 'Rectangle',
      ellipse: 'Ellipse',
      polyline: 'Polyline',
      text: 'Text',
      pan: 'Pan',
      zoom: 'Zoom'
    }[tool] || 'Select';

    if (els.vertexPanel) {
      els.vertexPanel.classList.toggle('hidden', tool !== 'vertex');
    }
    updateVertexInfo();
    updateSelectionModeUi();

    if (!silent) {
      var messages = {
        brush: 'Brush tool.',
        pencil: 'Pencil tool — linha vetorial com pressão.',
        eraser: 'Eraser tool.',
        paint: 'Paint bucket — clique numa zona fechada.',
        cutter: 'Cutter — desenhe um laço; o interior é removido.',
        eyedropper: 'Colour Eyedropper — clique na arte para pegar a cor.',
        line: 'Line tool — arraste para desenhar.',
        rect: 'Rectangle tool — arraste para desenhar.',
        ellipse: 'Ellipse tool — arraste para desenhar.',
        polyline: 'Polyline — clique para adicionar pontos; Enter/duplo-clique finaliza; Esc cancela.',
        text: 'Text tool — clique no canvas para posicionar o texto.',
        vertex: 'Edit Points — arraste vértices ou alças; Ctrl+click adiciona; Delete remove.',
        pan: 'Pan tool.',
        zoom: 'Zoom tool — click to zoom in, Alt+click to zoom out.',
        select: 'Select tool.'
      };
      log(messages[tool] || 'Select tool.');
    }
  }

  /* ------------------------------------------------------------ playback */

  function startPlayback() {
    var total = sceneDurationFrames();
    if (!total) {
      log('Carregue uma sequência antes de dar play.', 'err');
      return;
    }
    if (state.currentFrame >= total - 1) state.currentFrame = 0;
    state.playing = true;
    hideBrushRing();
    els.play.textContent = '⏸';
    state.lastTime = performance.now();
    state.accumulator = 0;
    state.rafId = requestAnimationFrame(tick);
  }

  function stopPlayback() {
    state.playing = false;
    els.play.textContent = '▶';
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = 0;
    }
  }

  function togglePlay() {
    if (state.playing) stopPlayback();
    else startPlayback();
  }

  function tick(now) {
    if (!state.playing) return;

    var dt = now - state.lastTime;
    state.lastTime = now;
    state.accumulator += dt;

    var frameMs = 1000 / state.fps;
    while (state.accumulator >= frameMs) {
      state.accumulator -= frameMs;
      var total = sceneDurationFrames();
      var next = state.currentFrame + 1;

      if (next >= total) {
        if (state.loop) {
          next = 0;
        } else {
          setCurrentFrame(total - 1, { silent: true });
          stopPlayback();
          break;
        }
      }

      setCurrentFrame(next, { silent: true });
    }

    if (state.playing) state.rafId = requestAnimationFrame(tick);
  }

  /* ------------------------------------------------------------ layers */

  function addLayer() {
    var name = uniqueLayerName('Layer ' + state.layerSeq);
    state.layerSeq++;
    var color = LAYER_COLORS[state.layers.length % LAYER_COLORS.length];
    var drawing = makeBlankDrawing('0001', state.defaultExposure);
    var layer = makeLayer(name, color, [drawing]);

    var index = state.layers.findIndex(function (item) {
      return item.id === state.selectedLayerId;
    });
    if (index < 0) index = 0;
    state.layers.splice(index, 0, layer);

    state.selectedLayerId = layer.id;
    state.selectedDrawingIndex = 0;
    state.currentFrame = 0;
    renderAll();
    log('Layer criada: "' + name + '" (blank).', 'ok');
  }

  function addImageLayer(image, name) {
    var label = String(name || 'Imported Image').replace(/\.[^.]+$/, '') || 'Imported Image';
    var width = Math.max(1, Math.round(image.width || state.width));
    var height = Math.max(1, Math.round(image.height || state.height));
    var total = Math.max(1, Math.round(state.compDurationFrames || 0), sceneDurationFrames());

    var canvas = document.createElement('canvas');
    canvas.width = state.width;
    canvas.height = state.height;
    drawImageFit(canvas.getContext('2d'), image, canvas.width, canvas.height);

    var drawing = makeBlankDrawing('0001', total);
    drawing.path = '';
    drawing.url = image.src || null;
    drawing.image = canvas;
    drawing.baseImage = image;
    drawing.canvas = canvas;
    drawing.originalPath = null;
    drawing.originalUrl = null;
    drawing.basePath = null;
    drawing.width = width;
    drawing.height = height;

    var layer = makeLayer(label, LAYER_COLORS[state.layers.length % LAYER_COLORS.length], [drawing]);
    state.layers.unshift(layer);
    state.selectedLayerId = layer.id;
    state.selectedDrawingIndex = 0;
    renderAll();
    log('Imagem importada: "' + label + '" (' + width + '×' + height + ') como layer "' +
      layer.name + '".', 'ok');
    return layer;
  }

  function importImageFiles(files) {
    var list = Array.prototype.slice.call(files || []);
    if (!list.length) return;

    list.forEach(function (file) {
      if (!file) return;
      if (file.type && !/^image\//.test(file.type)) {
        log('Import Image: "' + file.name + '" não é uma imagem.', 'err');
        return;
      }
      var reader = new FileReader();
      reader.onload = function () {
        var image = new Image();
        image.onload = function () {
          addImageLayer(image, file.name);
        };
        image.onerror = function () {
          log('Import Image: falha ao carregar "' + file.name + '".', 'err');
        };
        image.src = String(reader.result);
      };
      reader.onerror = function () {
        log('Import Image: falha ao ler "' + file.name + '".', 'err');
      };
      reader.readAsDataURL(file);
    });
  }

  function openImagePicker() {
    if (els.importImageFile) els.importImageFile.click();
  }

  function duplicateLayer() {
    var source = getSelectedLayer();
    if (!source) return;

    var copy = {
      id: uid('layer'),
      name: uniqueLayerName(source.name + ' copy'),
      color: source.color,
      visible: source.visible,
      locked: false,
      hideLines: !!source.hideLines,
      opacity: source.opacity === undefined ? 100 : source.opacity,
      blend: source.blend || 'normal',
      drawings: source.drawings.map(function (drawing) {
        return cloneDrawingData(drawing, drawing.name);
      })
    };

    var index = state.layers.findIndex(function (item) { return item.id === source.id; });
    state.layers.splice(index, 0, copy);
    state.selectedLayerId = copy.id;
    state.selectedDrawingIndex = copy.drawings.length ? 0 : -1;
    renderAll();
    log('Layer duplicada: "' + source.name + '" → "' + copy.name + '".', 'ok');
  }

  function deleteLayer() {
    var layer = getSelectedLayer();
    if (!layer) return;
    if (state.layers.length <= 1) {
      log('Não é possível remover a última layer.', 'err');
      return;
    }
    if (!window.confirm('Delete layer "' + layer.name + '"?\n\nOs PNGs originais não serão apagados.')) {
      return;
    }

    var index = state.layers.findIndex(function (item) { return item.id === layer.id; });
    state.layers.splice(index, 1);

    var nextIndex = Math.min(index, state.layers.length - 1);
    var next = state.layers[nextIndex];
    state.selectedLayerId = next.id;
    state.selectedDrawingIndex = next.drawings.length ? 0 : -1;
    state.currentFrame = clamp(state.currentFrame, 0, Math.max(0, sceneDurationFrames() - 1));

    renderAll();
    log('Layer removida: "' + layer.name + '".', 'ok');
  }

  function addDrawing() {
    var layer = getSelectedLayer();
    if (!layer || layer.locked) return;

    var drawing = makeBlankDrawing(nextDrawingName(layer), state.defaultExposure);
    var overwrite = state.exposureMode === 'overwrite' && state.selectedDrawingIndex >= 0;
    var insertAt = state.selectedDrawingIndex >= 0
      ? (overwrite ? state.selectedDrawingIndex : state.selectedDrawingIndex + 1)
      : layer.drawings.length;

    if (overwrite) {
      layer.drawings.splice(insertAt, 1, drawing);
    } else {
      layer.drawings.splice(insertAt, 0, drawing);
    }

    state.selectedDrawingIndex = insertAt;
    state.currentFrame = drawingStartFrame(layer, insertAt);
    renderAll();
    log('Desenho em branco criado: "' + layer.name + '" / ' + drawing.name +
      (overwrite ? ' (overwrite).' : '.'), 'ok');
  }

  function cloneDrawingData(source, name) {
    var hasStrokes = !!(source.strokes && source.strokes.length);
    var baseImage = source.baseImage || null;
    if (!baseImage && !hasStrokes) baseImage = source.image || null;

    var copy = {
      id: uid('draw'),
      name: name,
      path: source.originalPath || source.path || null,
      url: source.originalUrl || source.url || null,
      image: source.image || baseImage,
      baseImage: baseImage,
      originalPath: source.originalPath || null,
      originalUrl: source.originalUrl || null,
      basePath: source.basePath || null,
      strokes: hasStrokes ? source.strokes.map(serializeStroke) : [],
      redoStack: [],
      canvas: null,
      duration: Math.max(1, Number(source.duration) || 1),
      mark: source.mark || '',
      width: source.width,
      height: source.height
    };
    copy.history = [copy.strokes.map(serializeStroke)];
    copy.historyIndex = 0;
    return copy;
  }

  function copySelectedDrawing() {
    var layer = getSelectedLayer();
    var drawing = getSelectedDrawing();
    if (!layer || !drawing) {
      log('Nenhum desenho selecionado para copiar.', 'err');
      return;
    }

    drawingClipboard = cloneDrawingData(drawing, drawing.name);
    log('Desenho copiado: "' + layer.name + '" / ' + drawing.name + ' (' +
      drawingClipboard.strokes.length + ' strokes).', 'ok');
  }

  function pasteDrawing() {
    var layer = getSelectedLayer();
    if (!layer || layer.locked || !drawingClipboard) {
      if (!drawingClipboard) log('Copie um desenho antes de colar.', 'err');
      return;
    }

    var insertAt = state.selectedDrawingIndex >= 0
      ? state.selectedDrawingIndex + 1
      : layer.drawings.length;
    var copy = cloneDrawingData(drawingClipboard, nextDrawingName(layer));

    layer.drawings.splice(insertAt, 0, copy);
    state.selectedDrawingIndex = insertAt;
    state.currentFrame = drawingStartFrame(layer, insertAt);
    renderAll();
    log('Desenho colado: "' + layer.name + '" / ' + copy.name + '.', 'ok');
  }

  function moveSelectedDrawing(delta) {
    var layer = getSelectedLayer();
    var index = state.selectedDrawingIndex;
    if (!layer || layer.locked || index < 0) return;

    var next = clamp(index + delta, 0, layer.drawings.length - 1);
    if (next === index) return;

    var drawing = layer.drawings.splice(index, 1)[0];
    layer.drawings.splice(next, 0, drawing);
    state.selectedDrawingIndex = next;
    state.currentFrame = drawingStartFrame(layer, next);
    renderAll();
    log('Desenho ' + drawing.name + ' movido para a posição ' + (next + 1) + '.', 'ok');
  }

  function moveSelectedLayer(delta) {
    var layer = getSelectedLayer();
    if (!layer) return;

    var index = state.layers.indexOf(layer);
    var next = clamp(index + delta, 0, state.layers.length - 1);
    if (next === index) return;

    state.layers.splice(index, 1);
    state.layers.splice(next, 0, layer);
    renderAll();
    log('Layer "' + layer.name + '" movida para a posição ' + (next + 1) + '.', 'ok');
  }

  function duplicateDrawing() {
    var layer = getSelectedLayer();
    var source = getSelectedDrawing();
    if (!layer || !source || layer.locked) return;

    var insertAt = state.selectedDrawingIndex + 1;
    var copy = cloneDrawingData(source, nextDrawingName(layer));
    layer.drawings.splice(insertAt, 0, copy);

    state.selectedDrawingIndex = insertAt;
    state.currentFrame = drawingStartFrame(layer, insertAt);
    renderAll();
    log('Desenho duplicado: ' + source.name + ' → ' + copy.name + '.', 'ok');
  }

  function deleteDrawing() {
    var layer = getSelectedLayer();
    var drawing = getSelectedDrawing();
    if (!layer || !drawing || layer.locked) return;
    if (!window.confirm('Delete drawing ' + drawing.name + ' from layer "' + layer.name + '"?')) {
      return;
    }

    layer.drawings.splice(state.selectedDrawingIndex, 1);
    state.selectedDrawingIndex = Math.min(state.selectedDrawingIndex, layer.drawings.length - 1);
    if (state.selectedDrawingIndex < 0) {
      state.currentFrame = 0;
    } else {
      state.currentFrame = drawingStartFrame(layer, state.selectedDrawingIndex);
    }
    state.currentFrame = clamp(state.currentFrame, 0, Math.max(0, sceneDurationFrames() - 1));

    renderAll();
    log('Desenho removido: ' + drawing.name + '.', 'ok');
  }

  function holdDrawing() {
    var layer = getSelectedLayer();
    var drawing = getSelectedDrawing();
    if (!layer || !drawing || layer.locked) return;

    drawing.duration += 1;
    renderAll();
    log('Hold: ' + drawing.name + ' agora dura ' + drawing.duration + 'f.', 'ok');
  }

  function setDrawingDuration(value) {
    var layer = getSelectedLayer();
    var drawing = getSelectedDrawing();
    if (!layer || !drawing || layer.locked) return;

    var next = clamp(Number(value) || 1, 1, 120);
    drawing.duration = next;
    if (next <= 3) {
      state.defaultExposure = next;
      els.exposure.value = String(next);
    }
    renderAll();
  }

  function renameSelectedDrawing() {
    var layer = getSelectedLayer();
    var drawing = getSelectedDrawing();
    if (!els.drawingName) return;
    if (!layer || !drawing || layer.locked || layer.reference) {
      els.drawingName.value = drawing ? drawing.name : '';
      return;
    }

    var base = sanitizeField(els.drawingName.value);
    if (!base) {
      els.drawingName.value = drawing.name;
      return;
    }

    var name = base;
    var suffix = 2;
    while (layer.drawings.some(function (item) {
      return item !== drawing && item.name === name;
    })) {
      name = base + '_' + suffix;
      suffix++;
    }

    els.drawingName.value = name;
    if (name === drawing.name) return;

    var oldName = drawing.name;
    drawing.name = name;
    renderAll();
    log('Drawing renomeado: "' + oldName + '" → "' + name + '".', 'ok');
  }

  function setDrawingMark(drawing, mark) {
    if (!drawing) return;
    var allowed = ['', 'key', 'breakdown', 'in-between'];
    drawing.mark = allowed.indexOf(mark) >= 0 ? mark : '';
    if (els.drawingMark) els.drawingMark.value = drawing.mark;
    renderTimelineViews();
    drawPreview();
    log('Mark: ' + (drawing.mark || 'none') + ' em ' + drawing.name + '.', 'accent');
  }

  function cycleDrawingMark() {
    var drawing = getSelectedDrawing();
    if (!drawing) return;
    var order = ['', 'key', 'breakdown', 'in-between'];
    var current = order.indexOf(drawing.mark || '');
    setDrawingMark(drawing, order[(current + 1) % order.length]);
  }

  function keySelectedDrawing() {
    var layer = getSelectedLayer();
    var drawing = getSelectedDrawing();
    if (!layer || !drawing || layer.locked || layer.reference) return;
    setDrawingMark(drawing, drawing.mark === 'key' ? '' : 'key');
  }

  function clearExposure(skipConfirm) {
    var layer = getSelectedLayer();
    var drawing = getSelectedDrawing();
    if (!layer || !drawing || layer.locked || layer.reference) return false;

    if (!skipConfirm && !window.confirm(
      'Clear exposure of "' + drawing.name + '"?\n\nThe cell stays in the timeline but its artwork is removed.'
    )) {
      return false;
    }

    drawing.strokes = [];
    drawing.redoStack = [];
    drawing.history = [[]];
    drawing.historyIndex = 0;
    drawing.baseImage = null;
    drawing.image = null;
    drawing.canvas = null;
    drawing.path = '';
    drawing.url = '';
    drawing.originalPath = null;
    drawing.originalUrl = null;
    drawing.basePath = null;

    clearSelection();
    redrawDrawing(drawing);
    renderAll();
    log('Exposure limpa: ' + drawing.name + ' (célula vazia).', 'ok');
    return true;
  }

  function setExposure(value) {
    var next = clamp(Number(value) || 1, 1, 3);
    state.defaultExposure = next;

    var layer = getSelectedLayer();
    var drawing = getSelectedDrawing();
    if (layer && drawing && !layer.locked) {
      drawing.duration = next;
    }
    renderAll();
  }

  function setExposurePreset(value) {
    var layer = getSelectedLayer();
    var drawing = getSelectedDrawing();
    if (!layer || !drawing || layer.locked) return;

    var next = clamp(Number(value) || 1, 1, 120);
    drawing.duration = next;
    if (next <= 3) {
      state.defaultExposure = next;
      if (els.exposure) els.exposure.value = String(next);
    }
    renderAll();
    log('Exposure: ' + drawing.name + ' → ' + next + 'f.', 'ok');
  }

  function toggleExposureMode() {
    state.exposureMode = state.exposureMode === 'overwrite' ? 'insert' : 'overwrite';
    try { localStorage.setItem('ad.exposureMode', state.exposureMode); } catch (err) { /* ignore */ }
    updateExposureModeButton();
    log(state.exposureMode === 'overwrite'
      ? 'Exposure mode: Overwrite (novo desenho substitui o atual).'
      : 'Exposure mode: Insert (novo desenho empurra os seguintes).');
  }

  function updateExposureModeButton() {
    if (!els.exposureMode) return;
    var overwrite = state.exposureMode === 'overwrite';
    els.exposureMode.textContent = overwrite ? 'Overwrite' : 'Insert';
    els.exposureMode.title = overwrite
      ? 'Novo desenho substitui o desenho selecionado'
      : 'Novo desenho é inserido depois do selecionado';
    els.exposureMode.classList.toggle('mode-overwrite', overwrite);
  }

  function renameSelectedLayer(value) {
    var layer = getSelectedLayer();
    if (!layer) return;

    var clean = sanitizeField(value);
    if (!clean) {
      els.layerName.value = layer.name;
      return;
    }

    layer.name = uniqueLayerName(clean, layer.id);
    renderLayerList();
    renderTimelineViews();
    renderProperties();
    updateLabels();
  }

  function setLayerColor(value) {
    var layer = getSelectedLayer();
    if (!layer) return;
    layer.color = value;
    renderLayerList();
    renderTimelineViews();
    renderProperties();
  }

  function toggleLayerVisible(layerId) {
    var layer = null;
    for (var i = 0; i < state.layers.length; i++) {
      if (state.layers[i].id === layerId) { layer = state.layers[i]; break; }
    }
    if (!layer) return;

    layer.visible = !layer.visible;
    renderLayerList();
    renderTimelineViews();
    renderProperties();
    drawPreview();
    log('Layer "' + layer.name + '": ' + (layer.visible ? 'visível' : 'oculta') + '.');
  }

  function toggleLayerLocked(layerId) {
    var layer = null;
    for (var i = 0; i < state.layers.length; i++) {
      if (state.layers[i].id === layerId) { layer = state.layers[i]; break; }
    }
    if (!layer) return;

    layer.locked = !layer.locked;
    renderLayerList();
    renderProperties();
    log('Layer "' + layer.name + '": ' + (layer.locked ? 'travada' : 'destravada') + '.');
  }

  function toggleLayerHideLines(layerId) {
    var layer = null;
    for (var i = 0; i < state.layers.length; i++) {
      if (state.layers[i].id === layerId) { layer = state.layers[i]; break; }
    }
    if (!layer) return;

    layer.hideLines = !layer.hideLines;
    renderLayerList();
    renderProperties();
    drawPreview();
    log('Layer "' + layer.name + '": linhas ' + (layer.hideLines ? 'ocultas (só fills)' : 'visíveis') + '.');
  }

  /* ------------------------------------------------------------ colour */

  function isPaletteColor(value) {
    return /^#[0-9a-f]{6}$/i.test(String(value || ''));
  }

  function savePaletteState() {
    try { localStorage.setItem('ad.palette', JSON.stringify(state.palette)); } catch (err) { /* ignore */ }
  }

  function loadPaletteState() {
    try {
      var saved = JSON.parse(localStorage.getItem('ad.palette') || 'null');
      if (Array.isArray(saved) && saved.length) {
        var clean = saved.filter(isPaletteColor).slice(0, 48);
        if (clean.length) state.palette = clean;
      }
    } catch (err) { /* ignore */ }

    if (!state.palette.length) state.palette = PALETTE.slice();
    state.paletteIndex = clamp(state.paletteIndex, 0, state.palette.length - 1);

    try {
      var savedColor = localStorage.getItem('ad.currentColor');
      if (isPaletteColor(savedColor)) state.currentColor = savedColor;
    } catch (err) { /* ignore */ }
  }

  function addPaletteSwatch() {
    var color = String(state.currentColor || '').toLowerCase();
    if (!isPaletteColor(color)) return;

    var existing = state.palette.indexOf(color);
    if (existing >= 0) {
      state.paletteIndex = existing;
    } else {
      if (state.palette.length >= 48) state.palette.shift();
      state.palette.push(color);
      state.paletteIndex = state.palette.length - 1;
    }
    savePaletteState();
    renderPalette();
    log('Palette: ' + color.toUpperCase() + ' adicionada.', 'ok');
  }

  function removePaletteSwatch() {
    if (state.palette.length <= 1) {
      log('Palette: mantenha pelo menos uma cor.', 'accent');
      return;
    }
    var index = clamp(state.paletteIndex, 0, state.palette.length - 1);
    var removed = state.palette[index];
    state.palette.splice(index, 1);
    state.paletteIndex = clamp(index, 0, state.palette.length - 1);
    savePaletteState();
    renderPalette();
    log('Palette: ' + removed.toUpperCase() + ' removida.', 'ok');
  }

  function resetPalette() {
    state.palette = PALETTE.slice();
    state.paletteIndex = 0;
    savePaletteState();
    renderPalette();
    log('Palette restaurada.', 'ok');
  }

  function setCurrentColor(color) {
    var value = String(color || '').toLowerCase();
    if (!isPaletteColor(value)) return;
    state.currentColor = value;
    els.currentColorSwatch.style.background = value;
    els.currentColorValue.textContent = value.toUpperCase();
    if (els.currentColorInput) els.currentColorInput.value = value;

    try { localStorage.setItem('ad.currentColor', value); } catch (err) { /* ignore */ }

    var buttons = els.palette.querySelectorAll('.swatch-btn');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].classList.toggle('active', buttons[i].dataset.color === value);
    }
  }

  function renderPalette() {
    els.palette.innerHTML = '';

    state.palette.forEach(function (color, index) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'swatch-btn' +
        (color === state.currentColor ? ' active' : '') +
        (index === state.paletteIndex ? ' selected' : '');
      button.style.background = color;
      button.dataset.color = color;
      button.title = color.toUpperCase() + ' (clique para usar)';
      button.addEventListener('click', function () {
        state.paletteIndex = index;
        setCurrentColor(color);
        renderPalette();
      });
      els.palette.appendChild(button);
    });

    setCurrentColor(state.currentColor);
  }

  /* ------------------------------------------------------------ AE bridge */

  function evalScript(script) {
    return new Promise(function (resolve, reject) {
      if (!isCEP()) {
        reject(new Error('CEP indisponível.'));
        return;
      }
      window.__adobe_cep__.evalScript(script, function (result) {
        resolve(result);
      });
    });
  }

  function escapeForJsx(value) {
    return String(value)
      .replace(/\\/g, '\\\\')
      .replace(/"/g, '\\"')
      .replace(/\r?\n/g, ' ');
  }

  function pingAE() {
    if (!isCEP()) {
      els.aeStatus.textContent = 'Browser (no AE)';
      return;
    }
    evalScript('ad_ping()').then(function (result) {
      var text = String(result);
      if (text.indexOf('OK|') === 0) {
        var parts = text.split('|');
        els.aeStatus.textContent = 'AE ' + parts[1] + ' · ' + parts[2];
        log('Ping AE: ' + text, 'ok');
      } else {
        els.aeStatus.textContent = 'AE: erro';
        log('Ping AE: ' + text, 'err');
      }
    }).catch(function (err) {
      els.aeStatus.textContent = 'AE: sem resposta';
      log('Ping AE falhou: ' + err.message, 'err');
    });
  }

  function buildManifest() {
    var total = sceneDurationFrames();
    if (total <= 0) {
      throw new Error('A sequência está vazia.');
    }

    var lines = ['V1'];
    lines.push([
      'C',
      Math.round(state.width),
      Math.round(state.height),
      state.fps,
      total,
      sanitizeField(state.sceneName)
    ].join('\t'));

    state.layers.forEach(function (layer) {
      if (layer.reference) return;
      lines.push([
        'L',
        layer.id,
        sanitizeField(layer.name),
        layer.color,
        layer.visible ? 1 : 0,
        layer.locked ? 1 : 0,
        Math.round(layer.opacity === undefined ? 100 : layer.opacity),
        layer.blend || 'normal',
        layer.hideLines ? 1 : 0
      ].join('\t'));

      layer.drawings.forEach(function (drawing) {
        if (drawing.path && /[\t\r\n]/.test(drawing.path)) {
          throw new Error('Caminho inválido (tab/newline): ' + drawing.path);
        }
        lines.push([
          'D',
          layer.id,
          sanitizeField(drawing.name),
          drawing.path || '',
          Math.max(1, Math.round(drawing.duration))
        ].join('\t'));
      });
    });

    return lines.join('\n');
  }

  function roundCoord(value) {
    return Math.round((Number(value) || 0) * 100) / 100;
  }

  function serializeStroke(stroke) {
    var points = [];
    for (var i = 0; i < (stroke.points || []).length; i++) {
      var point = stroke.points[i];
      var savedPoint = {
        x: roundCoord(point.x),
        y: roundCoord(point.y),
        pressure: roundCoord(point.pressure)
      };
      if (point.in) {
        savedPoint.in = { x: roundCoord(point.in.x), y: roundCoord(point.in.y) };
      }
      if (point.out) {
        savedPoint.out = { x: roundCoord(point.out.x), y: roundCoord(point.out.y) };
      }
      if (Number(point.width) > 0) {
        savedPoint.width = roundCoord(point.width);
      }
      points.push(savedPoint);
    }

    return {
      tool: stroke.tool || 'brush',
      action: stroke.action || '',
      shape: stroke.shape || '',
      engine: stroke.engine || 'pixel',
      color: stroke.color || '#111111',
      size: Number(stroke.size) || 12,
      opacity: Number(stroke.opacity) || 1,
      brushId: stroke.brushId || 'round',
      spacing: Number(stroke.spacing) || 25,
      tipAngle: Number(stroke.tipAngle) || 0,
      roundness: Number(stroke.roundness) || 100,
      tolerance: Number(stroke.tolerance) || 0,
      gapClose: Number(stroke.gapClose) || 0,
      closed: !!stroke.closed,
      convertedFrom: stroke.convertedFrom || '',
      text: typeof stroke.text === 'string' ? stroke.text : '',
      fontSize: Math.max(8, Number(stroke.fontSize) || 48),
      rotation: Number(stroke.rotation) || 0,
      patchUrl: typeof stroke.patchUrl === 'string' ? stroke.patchUrl : '',
      bounds: stroke.bounds ? {
        x: roundCoord(stroke.bounds.x),
        y: roundCoord(stroke.bounds.y),
        w: roundCoord(stroke.bounds.w),
        h: roundCoord(stroke.bounds.h)
      } : null,
      points: points
    };
  }

  function normalizeStrokes(raw) {
    if (!Array.isArray(raw)) return [];

    return raw.filter(function (stroke) {
      return stroke && Array.isArray(stroke.points) && stroke.points.length;
    }).map(function (stroke) {
      var points = stroke.points.filter(function (point) {
        return point && isFinite(point.x) && isFinite(point.y);
      }).map(function (point) {
        var saved = {
          x: Number(point.x) || 0,
          y: Number(point.y) || 0,
          pressure: clamp(Number(point.pressure) || 0.5, 0.02, 1)
        };
        if (point.in && isFinite(point.in.x) && isFinite(point.in.y)) {
          saved.in = { x: Number(point.in.x), y: Number(point.in.y) };
        }
        if (point.out && isFinite(point.out.x) && isFinite(point.out.y)) {
          saved.out = { x: Number(point.out.x), y: Number(point.out.y) };
        }
        if (Number(point.width) > 0) {
          saved.width = Number(point.width);
        }
        return saved;
      });

      return {
        tool: (stroke.tool === 'eraser' || stroke.tool === 'paint' ||
          stroke.tool === 'shape' || stroke.tool === 'pencil' ||
          stroke.tool === 'gap' || stroke.tool === 'stroke' ||
          stroke.tool === 'polyline' || stroke.tool === 'text')
          ? stroke.tool
          : 'brush',
        action: stroke.action === 'fill' ? 'fill' : '',
        shape: (stroke.shape === 'line' || stroke.shape === 'rect' || stroke.shape === 'ellipse')
          ? stroke.shape
          : '',
        engine: stroke.engine === 'vector' ? 'vector' : 'pixel',
        color: stroke.color || '#111111',
        size: Math.max(1, Number(stroke.size) || 12),
        opacity: clamp(Number(stroke.opacity) || 1, 0.01, 1),
        brushId: stroke.brushId || 'round',
        spacing: Math.max(1, Number(stroke.spacing) || 25),
        tipAngle: Number(stroke.tipAngle) || 0,
        roundness: clamp(Number(stroke.roundness) || 100, 1, 100),
        tolerance: clamp(Number(stroke.tolerance) || 0, 0, 128),
        gapClose: clamp(Number(stroke.gapClose) || 0, 0, 3),
        closed: !!stroke.closed,
        convertedFrom: typeof stroke.convertedFrom === 'string' ? stroke.convertedFrom : '',
        text: typeof stroke.text === 'string' ? stroke.text : '',
        fontSize: Math.max(8, Number(stroke.fontSize) || 48),
        rotation: Number(stroke.rotation) || 0,
        patchUrl: typeof stroke.patchUrl === 'string' ? stroke.patchUrl : '',
        bounds: stroke.bounds ? {
          x: Number(stroke.bounds.x) || 0,
          y: Number(stroke.bounds.y) || 0,
          w: Math.max(1, Number(stroke.bounds.w) || 1),
          h: Math.max(1, Number(stroke.bounds.h) || 1)
        } : null,
        points: points
      };
    }).filter(function (stroke) {
      return stroke.points.length > 0;
    });
  }

  function buildStrokeData(baseMap) {
    var usedBrushes = {};

    var layers = state.layers.map(function (layer) {
      if (layer.reference) return null;
      return {
        id: layer.id,
        name: layer.name,
        drawings: layer.drawings.map(function (drawing) {
          var strokes = (drawing.strokes || []).map(function (stroke) {
            if (stroke.brushId && stroke.brushId !== 'round') {
              var tip = getBrushTip(stroke.brushId);
              if (tip && tip.dataUrl) {
                usedBrushes[tip.id] = {
                  id: tip.id,
                  name: tip.name,
                  width: tip.width,
                  height: tip.height,
                  spacing: tip.spacing,
                  angle: tip.angle,
                  roundness: tip.roundness,
                  dataUrl: tip.dataUrl
                };
              }
            }
            return serializeStroke(stroke);
          });

          return {
            name: drawing.name,
            duration: Math.max(1, Math.round(drawing.duration || 1)),
            mark: drawing.mark || '',
            base: (baseMap && baseMap[drawing.id]) || '',
            strokes: strokes
          };
        })
      };
    }).filter(Boolean);

    var brushes = Object.keys(usedBrushes).map(function (key) {
      return usedBrushes[key];
    });

    return {
      version: 1,
      sceneName: state.sceneName,
      width: Math.round(state.width),
      height: Math.round(state.height),
      fps: state.fps,
      layers: layers,
      brushes: brushes
    };
  }

  function variantPath(path, outPath) {
    var ext = path.extname(outPath);
    var base = path.basename(outPath, ext);
    var suffix = '__' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 1000);
    return path.join(path.dirname(outPath), base + suffix + ext);
  }

  function writeFileWithFallback(fs, path, outPath, data) {
    try {
      fs.writeFileSync(outPath, data);
      return outPath;
    } catch (err) {
      if (err.code !== 'EPERM' && err.code !== 'EACCES') throw err;
      var fallback = variantPath(path, outPath);
      fs.writeFileSync(fallback, data);
      return fallback;
    }
  }

  function writeBaseImage(drawing, baseDir, fileName, fs, path, BufferCtor) {
    var outPath = path.join(baseDir, fileName);
    var sourcePath = '';

    if (drawing.basePath && fs.existsSync(drawing.basePath)) {
      sourcePath = drawing.basePath;
    } else if (drawing.originalPath && fs.existsSync(drawing.originalPath)) {
      sourcePath = drawing.originalPath;
    }

    if (sourcePath) {
      if (path.resolve(sourcePath) === path.resolve(outPath)) {
        drawing.basePath = outPath;
        return 'base/' + fileName;
      }

      try {
        fs.copyFileSync(sourcePath, outPath);
        drawing.basePath = outPath;
        return 'base/' + fileName;
      } catch (err) {
        if (err.code !== 'EPERM' && err.code !== 'EACCES') throw err;

        // Avast/Norton pode bloquear sobrescrita de arquivos existentes.
        // Tenta um novo nome (criação é permitida) antes de desistir.
        try {
          var fallback = variantPath(path, outPath);
          fs.copyFileSync(sourcePath, fallback);
          drawing.basePath = fallback;
          return path.relative(path.dirname(baseDir), fallback).replace(/\\/g, '/');
        } catch (fallbackErr) {
          drawing.basePath = sourcePath;
          return sourcePath;
        }
      }
    }

    if (drawing.baseImage) {
      var canvas = document.createElement('canvas');
      canvas.width = state.width;
      canvas.height = state.height;
      drawImageFit(canvas.getContext('2d'), drawing.baseImage, canvas.width, canvas.height);
      var dataUrl = canvas.toDataURL('image/png');
      var png = BufferCtor.from(dataUrl.split(',')[1], 'base64');
      var written = writeFileWithFallback(fs, path, outPath, png);
      drawing.basePath = written;
      return path.relative(path.dirname(baseDir), written).replace(/\\/g, '/');
    }

    return '';
  }

  function readCompSettings(projectDir) {
    if (!hasNodeFs() || !projectDir) return null;
    try {
      var fs = getNode('fs');
      var path = getNode('path');
      var file = path.join(projectDir, 'comp.json');
      if (!fs.existsSync(file)) return null;
      var raw = String(fs.readFileSync(file, 'utf8')).replace(/^\uFEFF/, '');
      var data = JSON.parse(raw);
      var width = Math.round(Number(data.width));
      var height = Math.round(Number(data.height));
      var fps = Number(data.fps);
      if (!(width > 0) || !(height > 0) || !(fps > 0)) return null;
      return {
        width: width,
        height: height,
        fps: Math.round(fps * 1000) / 1000,
        durationFrames: Math.max(0, Math.round(Number(data.durationFrames) || 0))
      };
    } catch (err) {
      return null;
    }
  }

  function setFpsLocked(locked, settings) {
    if (!els.fps) return;
    els.fps.disabled = !!locked;
    els.fps.title = locked && settings
      ? 'Sincronizado com a comp do After Effects (' +
        settings.width + '×' + settings.height + ' @ ' + settings.fps + ' fps)'
      : '';
  }

  function applyCompSettings(settings, options) {
    options = options || {};
    if (!settings) return false;

    var changed = state.width !== settings.width ||
      state.height !== settings.height ||
      Math.abs(state.fps - settings.fps) > 0.001;

    state.width = settings.width;
    state.height = settings.height;
    state.fps = settings.fps;
    state.compDurationFrames = settings.durationFrames || 0;

    if (els.fps) {
      els.fps.value = String(Math.round(settings.fps * 1000) / 1000);
    }
    setFpsLocked(true, settings);

    if (changed) {
      setPreviewSize(state.width, state.height);
    }

    if (!options.silent) {
      if (changed) {
        renderAll();
      } else {
        updateLabels();
      }
    }

    return changed;
  }

  function startCompSyncPolling() {
    if (!hasNodeFs()) return;
    setInterval(function () {
      if (!window.__AD_APP_READY__) return;
      var dir = state.sourceFolder || getProjectDir();
      var settings = readCompSettings(dir);
      if (!settings) return;
      var changed = state.width !== settings.width ||
        state.height !== settings.height ||
        Math.abs(state.fps - settings.fps) > 0.001;
      if (!changed) return;
      applyCompSettings(settings, {});
      log('Settings sincronizadas com a comp do AE: ' +
        settings.width + '×' + settings.height + ' @ ' + settings.fps + ' fps.', 'accent');
    }, 3000);
  }

  var previewMetaMtime = 0;

  function removeCompPreviewLayer() {
    for (var i = state.layers.length - 1; i >= 0; i--) {
      if (state.layers[i].reference) {
        state.layers.splice(i, 1);
      }
    }
  }

  function loadCompPreviewLayer(projectDir, options) {
    options = options || {};
    if (!hasNodeFs() || !projectDir) return false;

    var fs;
    var path;
    try {
      fs = getNode('fs');
      path = getNode('path');
    } catch (err) {
      return false;
    }

    var metaPath = path.join(projectDir, 'preview', 'preview.json');
    if (!fs.existsSync(metaPath)) return false;

    var meta;
    try {
      meta = JSON.parse(String(fs.readFileSync(metaPath, 'utf8')).replace(/^\uFEFF/, ''));
      previewMetaMtime = fs.statSync(metaPath).mtimeMs;
    } catch (err) {
      return false;
    }
    if (!meta || !(meta.width > 0) || !(meta.height > 0)) return false;

    var frames = Array.isArray(meta.frames) && meta.frames.length ? meta.frames : null;
    if (!frames) {
      frames = [];
      var count = Math.max(0, Math.round(Number(meta.frameCount) || 0));
      for (var i = 0; i < count; i++) {
        frames.push({ file: 'frame_' + pad4(i + 1) + '.png', duration: 1 });
      }
    }

    removeCompPreviewLayer();

    var drawings = [];
    frames.forEach(function (entry, index) {
      var file = typeof entry === 'string' ? entry : entry.file;
      if (!file) return;
      var full = path.join(projectDir, 'preview', file);
      if (!fs.existsSync(full)) return;

      drawings.push({
        id: 'ref-' + index,
        name: pad4(index + 1),
        path: full,
        url: 'file:///' + full.replace(/\\/g, '/'),
        image: null,
        baseImage: null,
        originalPath: null,
        originalUrl: null,
        basePath: null,
        strokes: [],
        redoStack: [],
        history: [[]],
        historyIndex: 0,
        duration: Math.max(1, Math.round(Number(entry.duration) || 1)),
        mark: '',
        reference: true,
        canvas: null,
        width: meta.width,
        height: meta.height
      });
    });

    if (!drawings.length) return false;

    var layer = {
      id: 'ae-comp-preview',
      name: 'AE Comp Preview',
      color: '#7c8cff',
      visible: options.visible !== undefined ? !!options.visible : true,
      locked: true,
      opacity: options.opacity !== undefined ? options.opacity : 55,
      blend: 'normal',
      reference: true,
      drawings: drawings
    };
    state.layers.push(layer);

    drawings.forEach(function (drawing) {
      var image = new Image();
      image.onload = function () {
        drawing.image = image;
        drawPreview();
      };
      image.src = drawing.url;
    });

    if (!options.silent) {
      renderAll();
      log('Preview da comp: ' + drawings.length + ' frames (' + meta.width + '×' + meta.height +
        (meta.fps ? ' @ ' + meta.fps + ' fps' : '') + ').', 'accent');
    }

    return true;
  }

  function requestCompPreviewCapture() {
    if (!hasNodeFs()) return;
    try {
      var fs = getNode('fs');
      var path = getNode('path');
      var os = getNode('os');
      var dir = path.join(os.homedir(), 'AppData', 'Local', 'AnimationDesk');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(
        path.join(dir, 'preview-request.json'),
        JSON.stringify({
          token: Date.now(),
          projectDir: state.sourceFolder || getProjectDir()
        }),
        'utf8'
      );
      return true;
    } catch (err) {
      return false;
    }
  }

  function startCompPreviewPolling() {
    if (!hasNodeFs()) return;
    setInterval(function () {
      if (!window.__AD_APP_READY__) return;
      var dir = state.sourceFolder || getProjectDir();
      if (!dir) return;
      try {
        var fs = getNode('fs');
        var path = getNode('path');
        var metaPath = path.join(dir, 'preview', 'preview.json');
        if (!fs.existsSync(metaPath)) return;
        var mtime = fs.statSync(metaPath).mtimeMs;
        if (mtime === previewMetaMtime) return;
        loadCompPreviewLayer(dir, {});
      } catch (err) { /* ignore */ }
    }, 4000);
  }

  function captureCompPreviewNow(projectDir) {
    if (!isCEP()) {
      requestCompPreviewCapture();
      return;
    }

    var dir = projectDir || state.sourceFolder || getProjectDir();
    if (!dir) {
      log('Sem pasta de projeto para capturar o preview.', 'err');
      return;
    }

    log('Capturando preview da comp…', 'accent');
    evalScript('AD_captureCompPreview("' + escapeForJsx(dir) + '", 120)').then(function (result) {
      var text = String(result || '');
      if (text.indexOf('ok:') === 0) {
        loadCompPreviewLayer(dir, {});
        log('Preview capturado: ' + text.split(':')[1] + ' frame(s).', 'ok');
      } else {
        log('Falha no preview: ' + text, 'err');
      }
    });
  }

  function startBridgePolling() {
    if (!isCEP() || !hasNodeFs()) return;

    var fs;
    var path;
    var os;
    try {
      fs = getNode('fs');
      path = getNode('path');
      os = getNode('os');
    } catch (err) {
      return;
    }

    var tokenDir = path.join(os.homedir(), 'AppData', 'Local', 'AnimationDesk');
    var refreshPath = path.join(tokenDir, 'refresh.json');
    var requestPath = path.join(tokenDir, 'preview-request.json');
    var lastRefreshToken = null;
    var lastPreviewToken = null;

    setInterval(function () {
      try {
        if (fs.existsSync(refreshPath)) {
          var data = JSON.parse(String(fs.readFileSync(refreshPath, 'utf8')).replace(/^\uFEFF/, ''));
          if (data && data.token !== undefined) {
            if (lastRefreshToken === null) {
              lastRefreshToken = data.token;
            } else if (data.token !== lastRefreshToken) {
              lastRefreshToken = data.token;
              evalScript('AD_refreshEffects()').then(function (result) {
                log('Auto-refresh: ' + result + ' efeito(s) atualizado(s).', 'accent');
              });
            }
          }
        }

        if (fs.existsSync(requestPath)) {
          var request = JSON.parse(String(fs.readFileSync(requestPath, 'utf8')).replace(/^\uFEFF/, ''));
          if (request && request.token !== undefined) {
            if (lastPreviewToken === null) {
              lastPreviewToken = request.token;
            } else if (request.token !== lastPreviewToken) {
              lastPreviewToken = request.token;
              if (request.projectDir) captureCompPreviewNow(request.projectDir);
            }
          }
        }
      } catch (err2) { /* ignore */ }
    }, 900);
  }

  function saveProject() {
    if (!isDesktop()) {
      log('Save Project só funciona no companion app.', 'err');
      return null;
    }

    try {
      var fs = getNode('fs');
      var path = getNode('path');
      var os = getNode('os');
      var BufferCtor = getNode('buffer').Buffer;
      var projectDir = getProjectDir() || path.join(os.homedir(), 'Documents', 'AnimationDesk', 'project');
      var framesDir = path.join(projectDir, 'frames');
      var baseDir = path.join(projectDir, 'base');
      fs.mkdirSync(framesDir, { recursive: true });
      fs.mkdirSync(baseDir, { recursive: true });

      var cacheFrames = false;
      var firstLayer = state.layers[0];
      var firstDrawing = firstLayer && firstLayer.drawings[0];
      var firstStem = firstLayer && firstDrawing
        ? sanitizeFileName(firstLayer.name) + '_' + sanitizeFileName(firstDrawing.name) + '.png'
        : '';
      var probePath = firstStem ? path.join(framesDir, firstStem) : '';

      if (probePath && fs.existsSync(probePath)) {
        var probeFd = null;
        try {
          probeFd = fs.openSync(probePath, 'r+');
          fs.closeSync(probeFd);
          probeFd = null;
        } catch (probeErr) {
          if (probeErr.code === 'EPERM' || probeErr.code === 'EACCES') {
            cacheFrames = true;
          } else {
            throw probeErr;
          }
        } finally {
          if (probeFd !== null) {
            try { fs.closeSync(probeFd); } catch (closeErr) { /* ignore */ }
          }
        }
      }

      if (cacheFrames) {
        framesDir = path.join(
          os.homedir(),
          'AppData',
          'Local',
          'AnimationDesk',
          'frames-cache',
          hashString(projectDir)
        );
        fs.mkdirSync(framesDir, { recursive: true });
        log('Antivírus bloqueou a pasta do projeto; frames serão gravados em cache: ' + framesDir, 'accent');
      }

      var saved = [];
      var baseMap = {};
      var fallbackFrames = 0;
      state.layers.forEach(function (layer) {
        if (layer.reference) return;
        layer.drawings.forEach(function (drawing) {
          var fileStem = sanitizeFileName(layer.name) + '_' + sanitizeFileName(drawing.name) + '.png';
          var outPath = path.join(framesDir, fileStem);
          var baseRel = writeBaseImage(
            drawing,
            baseDir,
            fileStem,
            fs,
            path,
            BufferCtor
          );
          if (baseRel) baseMap[drawing.id] = baseRel;

          var sourcePath = drawing.path;
          if (sourcePath && /^file:\/\//i.test(sourcePath)) {
            sourcePath = fileUrlToPath(sourcePath);
          }

          if (!drawing.canvas && (drawing.strokes.length > 0 || drawing.baseImage)) {
            redrawDrawing(drawing);
          }

          if (drawing.canvas && (drawing.strokes.length > 0 || drawing.baseImage)) {
            var dataUrl = drawing.canvas.toDataURL('image/png');
            var written = writeFileWithFallback(
              fs,
              path,
              outPath,
              BufferCtor.from(dataUrl.split(',')[1], 'base64')
            );
            if (path.resolve(written) !== path.resolve(outPath)) fallbackFrames++;
            drawing.path = written;
            drawing.url = dataUrl;
            drawing.image = drawing.canvas;
            saved.push(written);
          } else if (sourcePath && fs.existsSync(sourcePath)) {
            if (path.resolve(sourcePath) !== path.resolve(outPath)) {
              try {
                fs.copyFileSync(sourcePath, outPath);
                drawing.path = outPath;
              } catch (err) {
                if (err.code !== 'EPERM' && err.code !== 'EACCES') throw err;
                var fallback = variantPath(path, outPath);
                fs.copyFileSync(sourcePath, fallback);
                drawing.path = fallback;
                fallbackFrames++;
              }
            } else {
              drawing.path = outPath;
            }
            saved.push(drawing.path);
          } else {
            drawing.path = '';
          }
        });
      });

      // The AE comp is the source of truth for width/height/fps.
      var compSettings = readCompSettings(projectDir);
      if (compSettings) {
        applyCompSettings(compSettings, { silent: true });
      } else {
        setFpsLocked(false);
      }

      var manifestPath = path.join(projectDir, 'project.tsv');
      fs.writeFileSync(manifestPath, buildManifest(), 'utf8');

      // Notify the After Effects CEP bridge (auto-refresh).
      try {
        var tokenDir = path.join(os.homedir(), 'AppData', 'Local', 'AnimationDesk');
        fs.mkdirSync(tokenDir, { recursive: true });
        fs.writeFileSync(
          path.join(tokenDir, 'refresh.json'),
          JSON.stringify({
            token: Date.now(),
            projectDir: projectDir,
            manifest: manifestPath
          }),
          'utf8'
        );
      } catch (tokenErr) {
        log('Aviso: não foi possível gravar o token de auto-refresh: ' + tokenErr.message, 'accent');
      }

      var strokesPath = path.join(projectDir, 'strokes.json');
      var strokeData = buildStrokeData(baseMap);
      fs.writeFileSync(strokesPath, JSON.stringify(strokeData, null, 2), 'utf8');

      state.sourceFolder = projectDir;

      updateLabels();

      log('Projeto salvo: ' + manifestPath, 'ok');
      log('Frames: ' + saved.length + ' em ' + framesDir, 'ok');
      if (fallbackFrames > 0) {
        log(fallbackFrames + ' frame(s) gravados com nome alternativo por bloqueio do antivírus. O manifest aponta para os novos arquivos.', 'accent');
      }
      log('Strokes: ' + strokesPath + ' (' + strokeData.brushes.length + ' brushes usados)', 'ok');
      window.__AD_APP_READY__ = true;

      // Mocha-like flow: close this UI and bring After Effects forward after saving.
      if (isDesktop() && window.process && Array.isArray(window.process.argv)) {
        var isTestRun = window.process.argv.some(function (arg) {
          return String(arg).indexOf('--test') === 0 || arg === '--open-xsheet';
        });
        if (!isTestRun) {
          try {
            getNode('electron').ipcRenderer.send('ad:finish-save');
          } catch (errIpc) { /* ignore */ }
        }
      }

      return {
        projectDir: projectDir,
        manifestPath: manifestPath,
        strokesPath: strokesPath,
        frames: saved.length,
        fallbackFrames: fallbackFrames,
        cacheFrames: cacheFrames,
        brushes: strokeData.brushes.length
      };
    } catch (err) {
      var hint = '';
      if (err && (err.code === 'EPERM' || err.code === 'EACCES')) {
        hint = ' Permissão negada: antivírus/Ransomware Shield (Avast/Norton) pode estar bloqueando o AnimationDesk.exe. Permita o executável ou use uma pasta fora de Documentos.';
      }
      log('Falha ao salvar o projeto: ' + err.message + hint, 'err');
      return { error: err.message, code: err.code };
    }
  }

  function loadProject() {
    return new Promise(function (resolve, reject) {
      if (!isDesktop()) {
        reject(new Error('not desktop'));
        return;
      }

      try {
        var fs = getNode('fs');
        var path = getNode('path');
        var projectDir = getProjectDir();
        var manifestPath = path.join(projectDir, 'project.tsv');

        if (!fs.existsSync(manifestPath)) {
          reject(new Error('project.tsv não encontrado'));
          return;
        }

        var text = fs.readFileSync(manifestPath, 'utf8');
        var lines = text.split(/\r?\n/);
        if (lines.length && lines[0].charCodeAt(0) === 0xFEFF) {
          lines[0] = lines[0].substring(1);
        }

        var manifest = {
          width: 1280,
          height: 720,
          fps: 24,
          sceneName: 'Animation Desk',
          layers: []
        };
        var byId = {};

        lines.forEach(function (line) {
          if (!line) return;
          var parts = line.split('\t');
          if (parts[0] === 'C' && parts.length >= 6) {
            manifest.width = Number(parts[1]) || 1280;
            manifest.height = Number(parts[2]) || 720;
            manifest.fps = Number(parts[3]) || 24;
            manifest.sceneName = parts[5] || 'Animation Desk';
          } else if (parts[0] === 'L' && parts.length >= 6) {
            var layer = {
              id: parts[1] || uid('layer'),
              name: parts[2] || 'Layer',
              color: parts[3] || '#ff6b4a',
              visible: parts[4] === '1',
              locked: parts[5] === '1',
              hideLines: parts[8] === '1',
              opacity: clamp(Number(parts[6]) || 100, 0, 100),
              blend: parts[7] || 'normal',
              drawings: []
            };
            manifest.layers.push(layer);
            byId[layer.id] = layer;
          } else if (parts[0] === 'D' && parts.length >= 5) {
            var owner = byId[parts[1]];
            if (owner) {
              owner.drawings.push({
                name: parts[2] || '0001',
                path: parts[3] || '',
                duration: Math.max(1, Number(parts[4]) || 1)
              });
            }
          }
        });

        if (!manifest.layers.length) {
          reject(new Error('manifest sem layers'));
          return;
        }

        var strokeMap = {};
        var projectBrushDefs = [];
        var strokesPath = path.join(projectDir, 'strokes.json');
        if (fs.existsSync(strokesPath)) {
          try {
            var strokeManifest = JSON.parse(fs.readFileSync(strokesPath, 'utf8'));
            (strokeManifest.layers || []).forEach(function (savedLayer) {
              (savedLayer.drawings || []).forEach(function (savedDrawing) {
                strokeMap[savedLayer.id + '/' + savedDrawing.name] = savedDrawing;
              });
            });
            projectBrushDefs = Array.isArray(strokeManifest.brushes) ? strokeManifest.brushes : [];
          } catch (err) {
            log('strokes.json inválido: ' + err.message + ' — carregando só os PNGs.', 'err');
          }
        }

        var loadPromises = [];
        var loadedProjectBrushes = [];

        projectBrushDefs.forEach(function (brush) {
          if (!brush || !brush.dataUrl) return;
          loadPromises.push(loadImage(brush.dataUrl).then(function (img) {
            loadedProjectBrushes.push({
              id: brush.id,
              name: brush.name || 'Project Brush',
              width: Number(brush.width) || img.naturalWidth,
              height: Number(brush.height) || img.naturalHeight,
              spacing: Math.max(1, Number(brush.spacing) || 25),
              angle: Number(brush.angle) || 0,
              roundness: clamp(Number(brush.roundness) || 100, 1, 100),
              dataUrl: brush.dataUrl,
              image: img
            });
          }).catch(function () {
            log('Brush do projeto não carregado: ' + (brush.name || brush.id), 'err');
          }));
        });

        manifest.layers.forEach(function (layer) {
          layer.drawings.forEach(function (drawing) {
            drawing.id = uid('draw');
            drawing.strokes = [];
            drawing.redoStack = [];
            drawing.canvas = null;
            drawing.image = null;
            drawing.url = null;
            drawing.baseImage = null;
            drawing.basePath = null;
            drawing.width = manifest.width;
            drawing.height = manifest.height;
            drawing.hasStrokeData = false;
            drawing.mark = '';

            var saved = strokeMap[layer.id + '/' + drawing.name] || null;
            if (saved && (saved.mark === 'key' || saved.mark === 'breakdown' || saved.mark === 'in-between')) {
              drawing.mark = saved.mark;
            }

            var rawPath = drawing.path || '';
            if (/^file:\/\//i.test(rawPath)) {
              rawPath = fileUrlToPath(rawPath);
            }
            var filePath = rawPath
              ? (path.isAbsolute(rawPath) ? rawPath : path.join(projectDir, rawPath))
              : '';

            drawing.originalPath = filePath || null;
            drawing.originalUrl = null;
            drawing.path = filePath || '';

            if (filePath && fs.existsSync(filePath)) {
              var buffer = fs.readFileSync(filePath);
              var dataUrl = 'data:image/png;base64,' + buffer.toString('base64');
              drawing.url = dataUrl;
              drawing.originalUrl = dataUrl;

              loadPromises.push(loadImage(dataUrl).then(function (img) {
                drawing.image = img;
                drawing.width = img.naturalWidth;
                drawing.height = img.naturalHeight;
                if (!saved) drawing.baseImage = img;
              }));
            }

            if (saved) {
              drawing.hasStrokeData = true;
              drawing.strokes = normalizeStrokes(saved.strokes);

              drawing.strokes.forEach(function (stroke) {
                if (stroke.tool === 'paint' && stroke.patchUrl && !patchImageCache[stroke.patchUrl]) {
                  loadPromises.push(loadImage(stroke.patchUrl).then(function (img) {
                    patchImageCache[stroke.patchUrl] = img;
                  }).catch(function () {
                    log('Patch de paint não carregado.', 'err');
                  }));
                }
              });

              if (saved.base) {
                var basePath = path.isAbsolute(saved.base)
                  ? saved.base
                  : path.join(projectDir, saved.base);

                if (fs.existsSync(basePath)) {
                  drawing.basePath = basePath;
                  var baseBuffer = fs.readFileSync(basePath);
                  var baseUrl = 'data:image/png;base64,' + baseBuffer.toString('base64');
                  loadPromises.push(loadImage(baseUrl).then(function (img) {
                    drawing.baseImage = img;
                    drawing.width = img.naturalWidth;
                    drawing.height = img.naturalHeight;
                  }));
                } else {
                  log('Base do desenho ausente: ' + basePath, 'err');
                  // Evita gravar o PNG composto (que já contém os strokes) como base
                  // e duplicar o desenho no próximo load.
                  if (drawing.strokes.length) drawing.originalPath = null;
                }
              }
            }
          });
        });

        Promise.all(loadPromises).then(function () {
          state.layers = manifest.layers;
          state.sceneName = manifest.sceneName;
          state.width = manifest.width;
          state.height = manifest.height;
          state.fps = manifest.fps;
          state.compDurationFrames = 0;

          var loadedCompSettings = readCompSettings(projectDir);
          if (loadedCompSettings) {
            state.width = loadedCompSettings.width;
            state.height = loadedCompSettings.height;
            state.fps = loadedCompSettings.fps;
            state.compDurationFrames = loadedCompSettings.durationFrames;
          }
          if (els.fps) {
            els.fps.value = String(Math.round(state.fps * 1000) / 1000);
            setFpsLocked(!!loadedCompSettings, loadedCompSettings);
          }
          state.sourceFolder = projectDir;
          state.selectedLayerId = state.layers[0].id;
          state.selectedDrawingIndex = state.layers[0].drawings.length ? 0 : -1;
          state.currentFrame = 0;
          state.layerSeq = state.layers.length + 1;

          loadCompPreviewLayer(projectDir, { silent: true });

          if (loadedProjectBrushes.length) {
            loadedProjectBrushes.forEach(function (brush) {
              var exists = state.brushLibrary.brushes.some(function (item) {
                return item.id === brush.id;
              });
              if (!exists) state.brushLibrary.brushes.push(brush);
            });
            state.brushLibrary.fileName = 'Project brushes';
            if (els.brushFileName) {
              els.brushFileName.textContent = 'Project brushes · ' +
                state.brushLibrary.brushes.length + ' brushes';
            }
          }

          state.layers.forEach(function (layer) {
            layer.drawings.forEach(function (drawing) {
              if (!drawing.hasStrokeData) {
                resetHistory(drawing);
                return;
              }
              if (drawing.strokes.length || drawing.baseImage) {
                redrawDrawing(drawing);
              } else {
                drawing.image = null;
              }
              resetHistory(drawing);
            });
          });

          setPreviewSize(state.width, state.height);
          resetView();
          els.emptyState.classList.add('hidden');
          updateLabels();
          renderBrushGrid(els.brushFilter ? els.brushFilter.value : '');
          updateBrushUi();
          renderAll();
          log('Projeto carregado: ' + manifestPath, 'ok');
          if (Object.keys(strokeMap).length) {
            log('Strokes restaurados: ' + Object.keys(strokeMap).length + ' desenhos.', 'ok');
          }
          window.__AD_APP_READY__ = true;
          resolve();
        }).catch(reject);
      } catch (err) {
        reject(err);
      }
    });
  }

  function createComp() {
    if (!isCEP()) {
      log('Create Comp só funciona dentro do After Effects.', 'err');
      return;
    }
    if (!state.layers.length || sceneDurationFrames() <= 0) {
      log('Carregue uma sequência antes de criar a comp.', 'err');
      return;
    }

    if (!window.confirm(
      'Isso vai criar uma comp no projeto ABERTO no After Effects.\n\n' +
      'Use um projeto de teste, não o de produção. Continuar?'
    )) {
      log('Criação de comp cancelada.');
      return;
    }

    var manifestPath;
    try {
      var fs = getNode('fs');
      var path = getNode('path');
      var os = getNode('os');
      var dir = path.join(os.homedir(), 'Documents', 'AnimationDesk', 'cache');
      fs.mkdirSync(dir, { recursive: true });
      manifestPath = path.join(dir, 'manifest-' + Date.now() + '.tsv');
      fs.writeFileSync(manifestPath, buildManifest(), 'utf8');
      log('Manifest: ' + manifestPath);
    } catch (err) {
      log('Falha ao gerar o manifest: ' + err.message, 'err');
      return;
    }

    els.createComp.disabled = true;
    log('Criando comp no AE...', 'accent');

    evalScript('ad_createScene("' + escapeForJsx(manifestPath) + '")').then(function (result) {
      var text = String(result);
      var ok = text.indexOf('OK|') === 0;
      log('Comp: ' + text, ok ? 'ok' : 'err');
    }).catch(function (err) {
      log('Create Comp falhou: ' + err.message, 'err');
    }).then(function () {
      els.createComp.disabled = false;
    });
  }

  /* ------------------------------------------------------------ UI events */

  function closeMenus() {
    var menus = document.querySelectorAll('.menu[open]');
    for (var i = 0; i < menus.length; i++) {
      menus[i].open = false;
    }
  }

  function handleAction(action) {
    switch (action) {
      case 'load-example': applyExample(); break;
      case 'load-folder': loadFolder(); break;
      case 'import-image': openImagePicker(); break;
      case 'create-comp':
        if (isDesktop()) saveProject();
        else createComp();
        break;
      case 'save-project': saveProject(); break;
      case 'reload': location.reload(); break;
      case 'add-layer': addLayer(); break;
      case 'duplicate-layer': duplicateLayer(); break;
      case 'delete-layer': deleteLayer(); break;
      case 'add-drawing': addDrawing(); break;
      case 'duplicate-drawing': duplicateDrawing(); break;
      case 'delete-drawing': deleteDrawing(); break;
      case 'copy-drawing': copySelectedDrawing(); break;
      case 'paste-drawing': pasteDrawing(); break;
      case 'move-drawing-left': moveSelectedDrawing(-1); break;
      case 'move-drawing-right': moveSelectedDrawing(1); break;
      case 'add-vertex': addVertexToSelectedStroke(); break;
      case 'remove-vertex': removeSelectedVertex(); break;
      case 'toggle-handles': toggleSelectedHandles(); break;
      case 'convert-path': convertSelectedShapeToPath(); break;
      case 'select-all': selectAllArtwork(); break;
      case 'edit-text': editSelectedText(); break;
      case 'move-layer-up': moveSelectedLayer(-1); break;
      case 'move-layer-down': moveSelectedLayer(1); break;
      case 'hold': holdDrawing(); break;
      case 'undo-stroke': undoStroke(); break;
      case 'redo-stroke': redoStroke(); break;
      case 'toggle-onion': toggleOnion(); break;
      case 'fit-camera': fitCamera(); break;
      case 'reset-layout': resetLayout(); break;
      case 'refresh-preview':
        if (isCEP()) {
          captureCompPreviewNow();
        } else {
          requestCompPreviewCapture();
          log('Preview da comp solicitado ao After Effects (painel Animation Desk aberto no AE).', 'accent');
        }
        break;
      case 'play': togglePlay(); break;
      case 'first': setCurrentFrame(0); break;
      case 'prev': setCurrentFrame(state.currentFrame - 1); break;
      case 'next': setCurrentFrame(state.currentFrame + 1); break;
      case 'last': setCurrentFrame(sceneDurationFrames() - 1); break;
      case 'shortcuts': openShortcuts(); break;
      case 'close-shortcuts': closeShortcuts(); break;
      case 'brushes': openBrushDialog(); break;
      case 'close-brushes': closeBrushDialog(); break;
      case 'close-text': closeTextDialog(); break;
      case 'about':
        log('Animation Desk 0.3 — prototype. Timeline, layers, onion skin, playback, comp builder.', 'accent');
        break;
      default: break;
    }
    closeMenus();
  }

  function persistOnion() {
    try {
      localStorage.setItem('ad.onion', JSON.stringify(state.onion));
    } catch (err) { /* ignore */ }
  }

  function updateOnionUi() {
    if (els.onionButton) {
      els.onionButton.classList.toggle('on', state.onion.enabled);
      els.onionButton.setAttribute('aria-label', state.onion.enabled ? 'Onion Skin: ON' : 'Onion Skin: OFF');
    }
    if (els.onionBefore) els.onionBefore.value = String(state.onion.before);
    if (els.onionAfter) els.onionAfter.value = String(state.onion.after);
    if (els.onionOpacity) els.onionOpacity.value = String(Math.round(state.onion.opacity * 100));
    if (els.onionBeforeOut) els.onionBeforeOut.textContent = String(state.onion.before);
    if (els.onionAfterOut) els.onionAfterOut.textContent = String(state.onion.after);
    if (els.onionOpacityOut) els.onionOpacityOut.textContent = Math.round(state.onion.opacity * 100) + '%';
    if (els.onionMode) els.onionMode.value = state.onion.mode;
    if (els.onionMarkedOnly) els.onionMarkedOnly.checked = !!state.onion.markedOnly;
    if (els.onionBeforeColor) els.onionBeforeColor.value = state.onion.beforeColor;
    if (els.onionAfterColor) els.onionAfterColor.value = state.onion.afterColor;
    if (els.onionBeforeSwatch) els.onionBeforeSwatch.style.background = state.onion.beforeColor;
    if (els.onionAfterSwatch) els.onionAfterSwatch.style.background = state.onion.afterColor;
  }

  function persistGuides() {
    try {
      localStorage.setItem('ad.guides', JSON.stringify(state.guides));
    } catch (err) { /* ignore */ }
  }

  function updateGuidesUi() {
    if (els.guideGrid) els.guideGrid.checked = !!state.guides.grid;
    if (els.guideSpacing) els.guideSpacing.value = String(state.guides.spacing);
    if (els.guideSpacingOut) els.guideSpacingOut.textContent = String(state.guides.spacing);
    if (els.guideThirds) els.guideThirds.checked = !!state.guides.thirds;
    if (els.guideCenter) els.guideCenter.checked = !!state.guides.center;
    if (els.guideSafe) els.guideSafe.checked = !!state.guides.safe;
    if (els.guidePerspective) els.guidePerspective.checked = !!state.guides.perspective;
    if (els.guideHorizon) els.guideHorizon.value = String(Math.round(state.guides.horizon * 100));
    if (els.guideHorizonOut) els.guideHorizonOut.textContent = Math.round(state.guides.horizon * 100) + '%';
    if (els.guideVp1) els.guideVp1.value = String(Math.round(state.guides.vp1 * 100));
    if (els.guideVp1Out) els.guideVp1Out.textContent = Math.round(state.guides.vp1 * 100) + '%';
    if (els.guideVp2) els.guideVp2.value = String(Math.round(state.guides.vp2 * 100));
    if (els.guideVp2Out) els.guideVp2Out.textContent = Math.round(state.guides.vp2 * 100) + '%';
  }

  function updateFlipUi() {
    if (els.flipButton) {
      els.flipButton.classList.toggle('on', state.flipView);
      els.flipButton.setAttribute('aria-pressed', state.flipView ? 'true' : 'false');
    }
    if (els.preview) {
      els.preview.classList.toggle('flipped', state.flipView);
    }
  }

  function toggleFlipView() {
    state.flipView = !state.flipView;
    updateFlipUi();
    drawPreview();
    log('Flip view: ' + (state.flipView ? 'ON' : 'OFF') + '.', 'accent');
  }

  function toggleOnion() {
    state.onion.enabled = !state.onion.enabled;
    updateOnionUi();
    persistOnion();
    drawPreview();
    log('Onion skin: ' + (state.onion.enabled ? 'ON' : 'OFF') + '.');
  }

  function openShortcuts() {
    var dialog = document.getElementById('shortcuts-dialog');
    if (dialog && typeof dialog.showModal === 'function') {
      dialog.showModal();
    }
  }

  function closeShortcuts() {
    var dialog = document.getElementById('shortcuts-dialog');
    if (dialog && dialog.open) dialog.close();
  }

  function goToAdjacentDrawing(direction) {
    var layer = getSelectedLayer();
    if (!layer || !layer.drawings.length) return;

    var index = state.selectedDrawingIndex;
    if (index < 0) {
      var active = getActiveDrawing(layer, state.currentFrame);
      index = active ? active.index : 0;
    }

    var next = clamp(index + direction, 0, layer.drawings.length - 1);
    if (next === index) {
      log('Drawing: ' + (direction > 0 ? 'last' : 'first') + '.');
      return;
    }

    selectDrawing(layer.id, next);
  }

  function changeExposure(delta) {
    var layer = getSelectedLayer();
    var drawing = getSelectedDrawing();
    if (!layer || !drawing || layer.locked) return;

    var next = clamp(drawing.duration + delta, 1, 120);
    if (next === drawing.duration) return;

    drawing.duration = next;
    renderAll();
    log('Exposure: ' + drawing.name + ' = ' + next + 'f.', 'ok');
  }

  function setSelectedLayerVisible(visible) {
    var layer = getSelectedLayer();
    if (!layer) return;

    layer.visible = visible;
    renderLayerList();
    renderTimelineViews();
    renderProperties();
    drawPreview();
    log('Layer "' + layer.name + '": ' + (visible ? 'visible' : 'hidden') + '.');
  }

  function toggleSelectedLayerLock() {
    var layer = getSelectedLayer();
    if (!layer) return;
    if (layer.reference) {
      log('Layer de preview é somente referência (não edita).', 'accent');
      return;
    }

    layer.locked = !layer.locked;
    renderLayerList();
    renderProperties();
    log('Layer "' + layer.name + '": ' + (layer.locked ? 'locked' : 'unlocked') + '.');
  }

  function centerOnSelection() {
    var body = els.timelineBody;
    var layerWidth = 172;
    var x = state.currentFrame * CELL_W;
    body.scrollLeft = Math.max(0, layerWidth + x - body.clientWidth / 2);
    log('Centred on selection.');
  }

  function adjustBrushSize(delta) {
    var current = Number(els.brushSize.value) || 12;
    var next = clamp(current + delta, 1, 120);
    els.brushSize.value = String(next);
    updateBrushUi();
    log('Brush size: ' + next + 'px.');
  }

  function setOnionBefore(value) {
    state.onion.before = clamp(Number(value) || 0, 0, 3);
    updateOnionUi();
    persistOnion();
    drawPreview();
    log('Onion skin before: ' + state.onion.before + '.');
  }

  function setOnionAfter(value) {
    state.onion.after = clamp(Number(value) || 0, 0, 3);
    updateOnionUi();
    persistOnion();
    drawPreview();
    log('Onion skin after: ' + state.onion.after + '.');
  }

  var tempTool = null;
  var toolBeforeTemp = 'select';

  function startTemporaryTool(key) {
    if (tempTool) return;
    var tool = key === 'b' ? 'brush' : (key === 'e' ? 'eraser' : 'select');
    tempTool = key;
    toolBeforeTemp = state.tool;
    setTool(tool, true);
    log('Temporary tool: ' + tool + ' (release ' + key.toUpperCase() + ' to return).');
  }

  function endTemporaryTool(key) {
    if (tempTool !== key) return;
    setTool(toolBeforeTemp || 'select', true);
    tempTool = null;
    log('Tool restored: ' + (toolBeforeTemp || 'select') + '.');
  }

  /* ------------------------------------------------------------ layout/dock */

  var LAYOUT_KEY = 'ad.layout';

  var layoutState = {
    sidebarWidth: 300,
    dockHeight: 248,
    toolsWidth: 46,
    sidebarCollapsed: false,
    userToggled: false,
    panelOrder: null,
    toolsFloating: null,
    floats: {}
  };

  function loadLayoutState() {
    try {
      var saved = JSON.parse(localStorage.getItem(LAYOUT_KEY) || 'null');
      if (!saved || typeof saved !== 'object') return;
      layoutState.sidebarWidth = clamp(Number(saved.sidebarWidth) || 300, 220, 560);
      layoutState.dockHeight = clamp(Number(saved.dockHeight) || 248, 140, 900);
      layoutState.toolsWidth = clamp(Number(saved.toolsWidth) || 46, 40, 120);
      layoutState.sidebarCollapsed = !!saved.sidebarCollapsed;
      layoutState.floats = saved.floats && typeof saved.floats === 'object' ? saved.floats : {};
      layoutState.panelOrder = Array.isArray(saved.panelOrder) ? saved.panelOrder : null;
      layoutState.toolsFloating = saved.toolsFloating && typeof saved.toolsFloating === 'object'
        ? saved.toolsFloating
        : null;
    } catch (err) { /* ignore */ }
  }

  function saveLayoutState() {
    try {
      localStorage.setItem(LAYOUT_KEY, JSON.stringify(layoutState));
    } catch (err) { /* ignore */ }
  }

  function updateSidebarButton() {
    var button = $('btn-toggle-sidebar');
    if (!button) return;
    button.textContent = layoutState.sidebarCollapsed ? 'Panels' : 'Hide Panels';
    button.classList.toggle('active', !layoutState.sidebarCollapsed);
  }

  function effectiveSidebarWidth() {
    var max = Math.max(260, window.innerWidth - 46 - 360);
    return clamp(layoutState.sidebarWidth, 220, max);
  }

  function effectiveDockHeight() {
    var max = Math.max(180, window.innerHeight - 220);
    return clamp(layoutState.dockHeight, 140, max);
  }

  function effectiveToolsWidth() {
    return clamp(layoutState.toolsWidth, 40, 120);
  }

  function applyLayoutState() {
    document.documentElement.style.setProperty('--sidebar-w', Math.round(effectiveSidebarWidth()) + 'px');
    document.documentElement.style.setProperty('--dock-h', Math.round(effectiveDockHeight()) + 'px');
    document.documentElement.style.setProperty('--tools-w', Math.round(effectiveToolsWidth()) + 'px');
    document.body.classList.toggle('sidebar-collapsed', !!layoutState.sidebarCollapsed);
    updateSidebarButton();
  }

  function setSidebarWidth(value) {
    layoutState.sidebarWidth = clamp(Number(value) || 300, 220, 560);
    document.documentElement.style.setProperty('--sidebar-w', Math.round(effectiveSidebarWidth()) + 'px');
  }

  function setDockHeight(value) {
    layoutState.dockHeight = clamp(Number(value) || 248, 140, 900);
    document.documentElement.style.setProperty('--dock-h', Math.round(effectiveDockHeight()) + 'px');
  }

  function setToolsWidth(value) {
    layoutState.toolsWidth = clamp(Number(value) || 46, 40, 120);
    document.documentElement.style.setProperty('--tools-w', Math.round(effectiveToolsWidth()) + 'px');
    applyToolsFit();
  }

  function applyToolsFit() {
    var workspace = document.querySelector('.workspace');
    var bar = toolPalette();
    if (!workspace || !bar) return;

    if (bar.classList.contains('floating')) {
      bar.classList.remove('tools-multi', 'tools-tight');
      bar.style.removeProperty('--tool-size');
      return;
    }

    var buttons = bar.querySelectorAll('.tool').length;
    if (!buttons) return;

    var available = Math.max(140, workspace.clientHeight - 18);
    var pref = effectiveToolsWidth();

    // Columns are driven only by the width the user dragged (minimum 1).
    var cols = Math.min(3, Math.max(1, Math.floor((pref - 6) / 36)));
    var rows = Math.ceil(buttons / cols);
    var gap = 4;
    var chrome = 24;
    var availableForRows = Math.max(40, available - chrome);
    var size = Math.floor((availableForRows - (rows - 1) * gap) / rows);
    size = clamp(size, 20, 32);

    var needed = rows * size + (rows - 1) * gap + chrome;
    var width = Math.max(pref, cols * size + (cols - 1) * gap + 10);

    document.documentElement.style.setProperty('--tools-effective', Math.round(width) + 'px');
    bar.style.setProperty('--tool-size', size + 'px');
    bar.style.setProperty('--tool-cols', String(cols));
    bar.classList.toggle('tools-multi', cols > 1);
    bar.classList.toggle('tools-tight', needed > available);
  }

  function toggleSidebar(force) {
    layoutState.sidebarCollapsed = typeof force === 'boolean' ? force : !layoutState.sidebarCollapsed;
    layoutState.userToggled = true;
    applyLayoutState();
    saveLayoutState();
    ensureXsheetVisible();
    ensurePlayheadVisible();
  }

  function initSplitter(element, axis, setter, invert) {
    if (!element) return;

    element.addEventListener('pointerdown', function (event) {
      if (event.button !== 0) return;
      event.preventDefault();
      element.setPointerCapture(event.pointerId);
      element.classList.add('dragging');
      document.body.classList.add('resizing', axis === 'x' ? 'resizing-x' : 'resizing-y');

      var start = axis === 'x' ? event.clientX : event.clientY;
      var initial = axis === 'x'
        ? (invert ? effectiveToolsWidth() : layoutState.sidebarWidth)
        : layoutState.dockHeight;

      function move(ev) {
        var delta = (axis === 'x' ? ev.clientX : ev.clientY) - start;
        setter(invert ? initial + delta : initial - delta);
      }

      function finish() {
        try { element.releasePointerCapture(event.pointerId); } catch (err) { /* ignore */ }
        element.classList.remove('dragging');
        document.body.classList.remove('resizing', 'resizing-x', 'resizing-y');
        element.removeEventListener('pointermove', move);
        element.removeEventListener('pointerup', finish);
        element.removeEventListener('pointercancel', finish);
        saveLayoutState();
        ensureXsheetVisible();
        ensurePlayheadVisible();
        applyToolsFit();
      }

      element.addEventListener('pointermove', move);
      element.addEventListener('pointerup', finish);
      element.addEventListener('pointercancel', finish);
    });

    element.addEventListener('dblclick', function () {
      setter(axis === 'x' ? (invert ? 46 : 300) : 248);
      saveLayoutState();
    });
  }

  function getDockPanels() {
    var dock = $('right-dock');
    if (!dock) return [];
    return Array.prototype.slice.call(dock.querySelectorAll('.panel[data-panel]'));
  }

  function savePanelOrder() {
    layoutState.panelOrder = getDockPanels().map(function (panel) {
      return panel.dataset.panel;
    });
    saveLayoutState();
  }

  function applyPanelOrder() {
    var dock = $('right-dock');
    if (!dock || !layoutState.panelOrder) return;
    layoutState.panelOrder.forEach(function (id) {
      var panel = dock.querySelector('.panel[data-panel="' + id + '"]');
      if (panel) dock.appendChild(panel);
    });
  }

  function panelTitle(panel) {
    return panel.dataset.title || (panel.querySelector('.panel-head') ? panel.querySelector('.panel-head').textContent.trim() : 'Panel');
  }

  function saveFloatGeometry(panel) {
    if (!panel.classList.contains('floating')) return;
    var id = panel.dataset.panel;
    if (!id) return;
    var rect = panel.getBoundingClientRect();
    layoutState.floats[id] = {
      x: Math.round(rect.left),
      y: Math.round(rect.top),
      w: Math.round(rect.width),
      h: Math.round(rect.height)
    };
  }

  function ensureFloatResizeGrip(panel) {
    if (!panel.classList.contains('floating')) return;
    if (panel.querySelector('.float-resize')) return;

    var grip = document.createElement('div');
    grip.className = 'float-resize';
    grip.title = 'Resize';
    grip.addEventListener('pointerdown', function (event) {
      if (event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      grip.setPointerCapture(event.pointerId);
      var startX = event.clientX;
      var startY = event.clientY;
      var rect = panel.getBoundingClientRect();

      function move(ev) {
        var width = Math.max(220, rect.width + (ev.clientX - startX));
        var height = Math.max(140, rect.height + (ev.clientY - startY));
        panel.style.width = Math.round(width) + 'px';
        panel.style.height = Math.round(height) + 'px';
        saveFloatGeometry(panel);
      }

      function finish() {
        try { grip.releasePointerCapture(event.pointerId); } catch (err) { /* ignore */ }
        grip.removeEventListener('pointermove', move);
        grip.removeEventListener('pointerup', finish);
        saveLayoutState();
      }

      grip.addEventListener('pointermove', move);
      grip.addEventListener('pointerup', finish);
    });
    panel.appendChild(grip);
  }

  function ensureFloatButton(panel) {
    var head = panel.querySelector('.panel-head');
    if (!head || head.querySelector('.panel-float-btn')) return;

    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'panel-float-btn';
    button.textContent = '⧉';
    button.title = 'Dock / float this panel (or double-click the header)';
    button.addEventListener('click', function (event) {
      event.stopPropagation();
      if (panel.classList.contains('floating')) dockPanel(panel);
      else floatPanel(panel);
    });
    head.appendChild(button);
  }

  function floatPanel(panel, geometry) {
    var id = panel.dataset.panel;
    if (!id || panel.classList.contains('floating')) return;

    var rect = panel.getBoundingClientRect();
    var box = geometry || {
      x: Math.max(16, rect.left),
      y: Math.max(56, rect.top),
      w: Math.max(260, rect.width),
      h: Math.max(200, rect.height)
    };

    var dock = $('right-dock');
    var placeholder = document.createElement('div');
    placeholder.className = 'dock-placeholder';
    placeholder.dataset.for = id;
    var label = document.createElement('span');
    label.textContent = panelTitle(panel) + ' · floating';
    var dockButton = document.createElement('button');
    dockButton.type = 'button';
    dockButton.textContent = 'Dock';
    dockButton.addEventListener('click', function () { dockPanel(panel); });
    placeholder.appendChild(label);
    placeholder.appendChild(dockButton);
    if (dock) dock.insertBefore(placeholder, panel);

    panel.classList.add('floating');
    panel.style.left = Math.round(box.x) + 'px';
    panel.style.top = Math.round(box.y) + 'px';
    panel.style.width = Math.round(box.w) + 'px';
    panel.style.height = Math.round(box.h) + 'px';

    ensureFloatButton(panel);
    ensureFloatResizeGrip(panel);

    layoutState.floats[id] = {
      x: Math.round(box.x), y: Math.round(box.y),
      w: Math.round(box.w), h: Math.round(box.h)
    };
    saveLayoutState();
  }

  function dockPanel(panel) {
    if (!panel.classList.contains('floating')) return;
    var id = panel.dataset.panel;

    panel.classList.remove('floating');
    panel.style.left = '';
    panel.style.top = '';
    panel.style.width = '';
    panel.style.height = '';

    var grip = panel.querySelector('.float-resize');
    if (grip) grip.remove();

    var placeholder = document.querySelector('.dock-placeholder[data-for="' + id + '"]');
    if (placeholder) {
      if (placeholder.parentNode) placeholder.parentNode.insertBefore(panel, placeholder);
      placeholder.remove();
    }

    if (layoutState.floats[id]) delete layoutState.floats[id];
    saveLayoutState();
    savePanelOrder();
  }

  function dockPanelAt(panel, clientY) {
    var dock = $('right-dock');
    if (!dock) return dockPanel(panel);

    var siblings = getDockPanels().filter(function (item) { return item !== panel; });
    var index = siblings.length;
    for (var i = 0; i < siblings.length; i++) {
      var rect = siblings[i].getBoundingClientRect();
      if (clientY < rect.top + rect.height / 2) {
        index = i;
        break;
      }
    }

    dockPanel(panel);

    var placeholders = dock.querySelectorAll('.dock-placeholder');
    for (var p = 0; p < placeholders.length; p++) {
      if (placeholders[p].dataset.for === panel.dataset.panel) {
        placeholders[p].remove();
        break;
      }
    }

    if (index < siblings.length) dock.insertBefore(panel, siblings[index]);
    else dock.appendChild(panel);

    savePanelOrder();
  }

  function restoreFloatingPanels() {
    getDockPanels().forEach(function (panel) {
      var id = panel.dataset.panel;
      var saved = layoutState.floats[id];
      if (!saved) return;
      var box = {
        x: clamp(Number(saved.x) || 40, 0, Math.max(0, window.innerWidth - 240)),
        y: clamp(Number(saved.y) || 60, 0, Math.max(0, window.innerHeight - 160)),
        w: Math.max(220, Number(saved.w) || 300),
        h: Math.max(140, Number(saved.h) || 220)
      };
      floatPanel(panel, box);
    });
  }

  function startPanelDrag(event, panel) {
    if (event.button !== 0) return;
    if (event.target && event.target.closest && event.target.closest('.panel-float-btn')) return;

    var startX = event.clientX;
    var startY = event.clientY;
    var dragging = false;
    var offsetX = 0;
    var offsetY = 0;

    function move(ev) {
      if (!dragging) {
        if (Math.abs(ev.clientX - startX) + Math.abs(ev.clientY - startY) < 6) return;
        var rect = panel.getBoundingClientRect();
        offsetX = startX - rect.left;
        offsetY = startY - rect.top;
        floatPanel(panel);
        dragging = true;
      }
      panel.style.left = clamp(ev.clientX - offsetX, 0, window.innerWidth - 120) + 'px';
      panel.style.top = clamp(ev.clientY - offsetY, 0, window.innerHeight - 60) + 'px';
    }

    function finish(ev) {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', finish);
      if (!dragging) return;

      var dock = $('right-dock');
      if (dock) {
        var dr = dock.getBoundingClientRect();
        var overDock = dock.offsetParent !== null &&
          ev.clientX >= dr.left && ev.clientX <= dr.right &&
          ev.clientY >= dr.top && ev.clientY <= dr.bottom;
        if (overDock) dockPanelAt(panel, ev.clientY);
      }

      saveFloatGeometry(panel);
      saveLayoutState();
    }

    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', finish);
  }

  function resetLayout() {
    getDockPanels().forEach(function (panel) {
      if (panel.classList.contains('floating')) dockPanel(panel);
    });
    dockToolPalette();
    layoutState.floats = {};
    layoutState.sidebarWidth = 300;
    layoutState.dockHeight = 248;
    layoutState.toolsWidth = 46;
    layoutState.sidebarCollapsed = false;
    layoutState.userToggled = false;
    layoutState.panelOrder = ['properties', 'colour', 'onion', 'guides', 'log'];
    applyPanelOrder();
    applyLayoutState();
    applyToolsFit();
    saveLayoutState();
    log('Layout restaurado (painéis dockados, 300 px de sidebar, 248 px de timeline).', 'accent');
  }

  function toolPalette() {
    return $('tool-palette');
  }

  function floatToolPalette(geometry) {
    var bar = toolPalette();
    if (!bar || bar.classList.contains('floating')) return;
    var rect = bar.getBoundingClientRect();
    var box = geometry || { x: Math.max(8, rect.left), y: Math.max(56, rect.top) };
    bar.classList.add('floating');
    bar.style.left = Math.round(box.x) + 'px';
    bar.style.top = Math.round(box.y) + 'px';
    document.body.classList.add('tools-floating');
    layoutState.toolsFloating = { x: Math.round(box.x), y: Math.round(box.y) };
    applyToolsFit();
    saveLayoutState();
  }

  function dockToolPalette() {
    var bar = toolPalette();
    if (!bar || !bar.classList.contains('floating')) return;
    bar.classList.remove('floating');
    bar.style.left = '';
    bar.style.top = '';
    document.body.classList.remove('tools-floating');
    layoutState.toolsFloating = null;
    applyToolsFit();
    saveLayoutState();
  }

  function restoreToolsFloating() {
    if (!layoutState.toolsFloating) return;
    var box = {
      x: clamp(Number(layoutState.toolsFloating.x) || 16, 0, Math.max(0, window.innerWidth - 60)),
      y: clamp(Number(layoutState.toolsFloating.y) || 80, 0, Math.max(0, window.innerHeight - 120))
    };
    floatToolPalette(box);
  }

  function startToolbarDrag(event) {
    var bar = toolPalette();
    if (!bar || event.button !== 0) return;
    if (event.target && event.target.closest && event.target.closest('.toolbar-dock')) return;

    var startX = event.clientX;
    var startY = event.clientY;
    var dragging = false;
    var offsetX = 0;
    var offsetY = 0;

    function move(ev) {
      if (!dragging) {
        if (Math.abs(ev.clientX - startX) + Math.abs(ev.clientY - startY) < 6) return;
        var rect = bar.getBoundingClientRect();
        offsetX = startX - rect.left;
        offsetY = startY - rect.top;
        floatToolPalette();
        dragging = true;
      }
      bar.style.left = clamp(ev.clientX - offsetX, 0, window.innerWidth - 50) + 'px';
      bar.style.top = clamp(ev.clientY - offsetY, 0, window.innerHeight - 80) + 'px';
    }

    function finish(ev) {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', finish);
      if (!dragging) return;

      var workspace = document.querySelector('.workspace');
      if (workspace) {
        var wr = workspace.getBoundingClientRect();
        if (ev.clientX <= wr.left + 70) {
          dockToolPalette();
          return;
        }
      }

      var rect = bar.getBoundingClientRect();
      layoutState.toolsFloating = { x: Math.round(rect.left), y: Math.round(rect.top) };
      saveLayoutState();
    }

    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', finish);
  }

  function initLayout() {
    loadLayoutState();
    applyLayoutState();
    applyPanelOrder();

    initSplitter($('splitter-tools'), 'x', setToolsWidth, true);
    initSplitter($('splitter-sidebar'), 'x', setSidebarWidth);
    initSplitter($('splitter-timeline'), 'y', setDockHeight);

    var toggle = $('btn-toggle-sidebar');
    if (toggle) {
      toggle.addEventListener('click', function () { toggleSidebar(); });
    }

    var toolsBar = toolPalette();
    var toolsGrip = $('toolbar-grip');
    var toolsDock = $('btn-dock-tools');
    if (toolsGrip) {
      toolsGrip.addEventListener('pointerdown', startToolbarDrag);
      toolsGrip.addEventListener('dblclick', function () {
        if (toolsBar && toolsBar.classList.contains('floating')) dockToolPalette();
        else floatToolPalette();
      });
    }
    if (toolsDock) {
      toolsDock.addEventListener('click', function () { dockToolPalette(); });
    }
    restoreToolsFloating();

    getDockPanels().forEach(function (panel) {
      var head = panel.querySelector('.panel-head');
      if (!head) return;
      panel.dataset.title = head.textContent.trim();
      if (!head.querySelector('.panel-grip')) {
        var grip = document.createElement('span');
        grip.className = 'panel-grip';
        grip.textContent = '⠿';
        grip.title = 'Drag to float / dock';
        head.insertBefore(grip, head.firstChild);
      }
      head.addEventListener('pointerdown', function (event) {
        startPanelDrag(event, panel);
      });
      head.addEventListener('dblclick', function () {
        if (panel.classList.contains('floating')) dockPanel(panel);
        else floatPanel(panel);
      });
      ensureFloatButton(panel);
    });

    restoreFloatingPanels();
    restoreToolsFloating();

    window.addEventListener('resize', function () {
      setSidebarWidth(layoutState.sidebarWidth);
      setDockHeight(layoutState.dockHeight);
      applyToolsFit();
      if (window.innerWidth < 1000 && !layoutState.userToggled && !layoutState.sidebarCollapsed) {
        layoutState.sidebarCollapsed = true;
        applyLayoutState();
      }
      saveLayoutState();
      ensureXsheetVisible();
    });

    applyToolsFit();
  }

  function init() {
    els = {
      preview: $('preview'),
      cameraStage: document.querySelector('.camera-stage'),
      brushRing: $('brush-ring'),
      cameraFrame: document.querySelector('.camera-frame'),
      emptyState: $('empty-state'),
      layerRows: $('layer-rows'),
      frameHeader: $('frame-header'),
      frameGrid: $('frame-grid'),
      frameArea: document.querySelector('.frame-area'),
      timelineBody: document.querySelector('.timeline-body'),
      timelineInfo: $('timeline-info'),
      frameLabel: $('frame-label'),
      playheadLabel: $('playhead-label'),
      cameraInfo: $('camera-info'),
      sceneLabel: $('scene-label'),
      sceneInfo: $('scene-info'),
      toolLabel: $('tool-label'),
      play: $('btn-play'),
      fps: $('fps'),
      exposure: $('exposure'),
      loop: $('loop'),
      log: $('log'),
      toolTooltip: $('tool-tooltip'),
      aeStatus: $('ae-status'),
      onionButton: $('btn-onion'),
      flipButton: $('btn-flip'),
      createComp: $('btn-create-comp'),
      onionBefore: $('onion-before'),
      onionAfter: $('onion-after'),
      onionOpacity: $('onion-opacity'),
      onionBeforeOut: $('onion-before-out'),
      onionAfterOut: $('onion-after-out'),
      onionOpacityOut: $('onion-opacity-out'),
      onionMode: $('onion-mode'),
      onionMarkedOnly: $('onion-marked-only'),
      onionBeforeColor: $('onion-before-color'),
      onionAfterColor: $('onion-after-color'),
      onionBeforeSwatch: $('onion-before-swatch'),
      onionAfterSwatch: $('onion-after-swatch'),
      guideGrid: $('guide-grid'),
      guideSpacing: $('guide-spacing'),
      guideSpacingOut: $('guide-spacing-out'),
      guideThirds: $('guide-thirds'),
      guideCenter: $('guide-center'),
      guideSafe: $('guide-safe'),
      guidePerspective: $('guide-perspective'),
      guideHorizon: $('guide-horizon'),
      guideHorizonOut: $('guide-horizon-out'),
      guideVp1: $('guide-vp1'),
      guideVp1Out: $('guide-vp1-out'),
      guideVp2: $('guide-vp2'),
      guideVp2Out: $('guide-vp2-out'),
      layerName: $('layer-name'),
      layerColor: $('layer-color'),
      layerOpacity: $('layer-opacity'),
      layerOpacityOut: $('layer-opacity-out'),
      layerBlend: $('layer-blend'),
      layerVisible: $('layer-visible'),
      layerLocked: $('layer-locked'),
      layerHideLines: $('layer-hide-lines'),
      lightTableEnabled: $('lighttable-enabled'),
      lightTableLayer: $('lighttable-layer'),
      lightTableDrawing: $('lighttable-drawing'),
      lightTableOpacity: $('lighttable-opacity'),
      lightTableOpacityOut: $('lighttable-opacity-out'),
      pinLightTable: $('btn-lighttable-pin'),
      importImageFile: $('import-image-file'),
      drawingInfo: $('drawing-info'),
      drawingName: $('drawing-name'),
      drawingDuration: $('drawing-duration'),
      drawingMark: $('drawing-mark'),
      brushSize: $('brush-size'),
      brushOpacity: $('brush-opacity'),
      paintTolerance: $('paint-tolerance'),
      paintToleranceOut: $('paint-tolerance-out'),
      paintGap: $('paint-gap'),
      paintGapOut: $('paint-gap-out'),
      paintMode: $('paint-mode'),
      textValue: $('text-value'),
      textSize: $('text-size'),
      textOk: $('btn-text-ok'),
      vertexPanel: $('vertex-panel'),
      vertexInfo: $('vertex-info'),
      addVertex: $('btn-add-vertex'),
      removeVertex: $('btn-remove-vertex'),
      toggleHandles: $('btn-toggle-handles'),
      smoothStroke: $('btn-smooth-stroke'),
      simplifyStroke: $('btn-simplify-stroke'),
      vertexWidthRow: $('vertex-width-row'),
      vertexWidth: $('vertex-width'),
      vertexWidthOut: $('vertex-width-out'),
      resetWidth: $('btn-reset-width'),
      convertPath: $('btn-convert-path'),
      selectModeRow: $('select-mode-row'),
      selectNote: $('select-note'),
      selectModeSwitch: $('select-mode-switch'),
      brushPicker: $('btn-brush-library'),
      brushGrid: $('brush-grid'),
      brushFilter: $('brush-filter'),
      brushFileName: $('brush-file-name'),
      brushEngineNote: $('brush-engine-note'),
      brushSizeOut: $('brush-size-out'),
      brushNote: $('brush-note'),
      brushStabilizer: $('brush-stabilizer'),
      brushStabilizerAmount: $('brush-stabilizer-amount'),
      brushStabilizerOut: $('brush-stabilizer-out'),
      loadAbr: $('btn-load-abr'),
      palette: $('palette'),
      currentColorSwatch: $('current-color-swatch'),
      currentColorValue: $('current-color-value'),
      currentColorInput: $('current-color-input'),
      addSwatch: $('btn-add-swatch'),
      removeSwatch: $('btn-remove-swatch'),
      resetPalette: $('btn-reset-palette'),
      addLayer: $('btn-add-layer'),
      dupLayer: $('btn-dup-layer'),
      delLayer: $('btn-del-layer'),
      moveLayerUp: $('btn-move-layer-up'),
      moveLayerDown: $('btn-move-layer-down'),
      addDrawing: $('btn-add-drawing'),
      dupDrawing: $('btn-dup-drawing'),
      delDrawing: $('btn-del-drawing'),
      hold: $('btn-hold'),
      keyButton: $('btn-key'),
      clearButton: $('btn-clear'),
      exposureMinus: $('btn-exposure-minus'),
      exposurePlus: $('btn-exposure-plus'),
      exposureMode: $('btn-exposure-mode'),
      exposurePresets: document.querySelectorAll('[data-set-exposure]'),
      viewTimeline: $('view-timeline'),
      viewXsheet: $('view-xsheet'),
      xsheetArea: $('xsheet-area'),
      xsheetScroll: $('xsheet-scroll'),
      xsheetTable: $('xsheet-table'),
      moveDrawingLeft: $('btn-move-drawing-left'),
      moveDrawingRight: $('btn-move-drawing-right')
    };

    els.fps.value = String(state.fps);
    els.exposure.value = String(state.defaultExposure);
    els.loop.checked = state.loop;
    if (els.paintToleranceOut) els.paintToleranceOut.textContent = els.paintTolerance.value;
    if (els.paintGapOut) els.paintGapOut.textContent = els.paintGap.value;
    els.onionBefore.value = String(state.onion.before);
    els.onionAfter.value = String(state.onion.after);
    els.onionOpacity.value = String(Math.round(state.onion.opacity * 100));
    els.onionBeforeOut.textContent = String(state.onion.before);
    els.onionAfterOut.textContent = String(state.onion.after);
    els.onionOpacityOut.textContent = Math.round(state.onion.opacity * 100) + '%';

    if (isDesktop()) {
      els.createComp.textContent = 'Save Project';
      els.createComp.title = 'Salvar o projeto para o efeito Animation Desk';
      els.createComp.disabled = false;
      els.aeStatus.textContent = 'Desktop app';
    } else if (!isCEP()) {
      els.createComp.disabled = true;
      els.createComp.title = 'Disponível apenas dentro do After Effects';
      els.aeStatus.textContent = 'Browser (no AE)';
    }

    els.createComp.addEventListener('click', function () {
      if (isDesktop()) saveProject();
      else createComp();
    });

    document.addEventListener('click', function (event) {
      var actionEl = event.target.closest('[data-action]');
      if (actionEl) {
        event.preventDefault();
        handleAction(actionEl.dataset.action);
        return;
      }
      if (!event.target.closest('.menu')) closeMenus();
    });

    document.querySelectorAll('.tool[data-tool]').forEach(function (button) {
      button.addEventListener('click', function () {
        setTool(button.dataset.tool);
      });
    });

    document.querySelectorAll('.tool[data-tool]').forEach(function (button) {
      attachToolTooltip(button, TOOL_INFO[button.dataset.tool]);
    });
    attachToolTooltip(els.onionButton, TOOL_INFO.onion);
    attachToolTooltip(els.flipButton, TOOL_INFO.flip);
    window.addEventListener('scroll', hideToolTooltip, true);

    document.querySelectorAll('[data-engine]').forEach(function (button) {
      button.addEventListener('click', function () {
        setBrushEngine(button.dataset.engine);
      });
    });

    document.querySelectorAll('[data-select-mode]').forEach(function (button) {
      button.addEventListener('click', function () {
        setSelectionMode(button.dataset.selectMode);
      });
    });

    if (els.brushPicker) {
      els.brushPicker.addEventListener('click', openBrushDialog);
    }
    if (els.loadAbr) {
      els.loadAbr.addEventListener('click', openBrushes);
    }
    if (els.brushFilter) {
      els.brushFilter.addEventListener('input', function () {
        renderBrushGrid(els.brushFilter.value);
      });
    }
    if (els.brushSize) {
      els.brushSize.addEventListener('input', updateBrushUi);
    }
    if (els.brushStabilizer) {
      els.brushStabilizer.addEventListener('change', function () {
        setStabilizer(els.brushStabilizer.value, state.stabilizer.amount);
      });
    }
    if (els.brushStabilizerAmount) {
      els.brushStabilizerAmount.addEventListener('input', function () {
        state.stabilizer.amount = clamp(Number(els.brushStabilizerAmount.value) || 6, 1, 24);
        updateStabilizerUi();
      });
      els.brushStabilizerAmount.addEventListener('change', function () {
        persistStabilizer();
        log('Stabilizer amount: ' + state.stabilizer.amount + '.', 'accent');
      });
    }
    if (els.paintTolerance) {
      els.paintTolerance.addEventListener('input', function () {
        els.paintToleranceOut.textContent = els.paintTolerance.value;
      });
    }
    if (els.paintGap) {
      els.paintGap.addEventListener('input', function () {
        els.paintGapOut.textContent = els.paintGap.value;
      });
    }
    if (els.paintMode) {
      els.paintMode.addEventListener('change', function () {
        state.paintMode = els.paintMode.value === 'unpainted'
          ? 'unpainted'
          : (els.paintMode.value === 'unpaint'
            ? 'unpaint'
            : (els.paintMode.value === 'ink' ? 'ink' : 'paint'));
        try { localStorage.setItem('ad.paintMode', state.paintMode); } catch (err) { /* ignore */ }
        log('Paint mode: ' + (state.paintMode === 'unpainted'
          ? 'Paint Unpainted'
          : (state.paintMode === 'unpaint'
            ? 'Unpaint'
            : (state.paintMode === 'ink' ? 'Ink' : 'Paint'))) + '.', 'accent');
      });
    }
    if (els.textOk) {
      els.textOk.addEventListener('click', placeText);
    }
    if (els.addVertex) {
      els.addVertex.addEventListener('click', addVertexToSelectedStroke);
    }
    if (els.removeVertex) {
      els.removeVertex.addEventListener('click', removeSelectedVertex);
    }
    if (els.smoothStroke) {
      els.smoothStroke.addEventListener('click', smoothSelectedStrokes);
    }
    if (els.simplifyStroke) {
      els.simplifyStroke.addEventListener('click', simplifySelectedStrokes);
    }
    if (els.toggleHandles) {
      els.toggleHandles.addEventListener('click', toggleSelectedHandles);
    }
    if (els.vertexWidth) {
      els.vertexWidth.addEventListener('input', function () {
        setSelectedVertexWidth(els.vertexWidth.value, false);
      });
      els.vertexWidth.addEventListener('change', function () {
        setSelectedVertexWidth(els.vertexWidth.value, true);
      });
    }
    if (els.resetWidth) {
      els.resetWidth.addEventListener('click', resetSelectedVertexWidth);
    }
    if (els.convertPath) {
      els.convertPath.addEventListener('click', convertSelectedShapeToPath);
    }
    var textDialog = document.getElementById('text-dialog');
    if (textDialog) {
      textDialog.addEventListener('close', function () {
        state.textPoint = null;
      });
    }

    els.preview.addEventListener('auxclick', function (event) {
      if (event.button === 1) event.preventDefault();
    });

    els.preview.addEventListener('pointerdown', function (event) {
      if (state.tool === 'zoom') {
        zoomAt(event, event.altKey ? 0.8 : 1.25);
        event.preventDefault();
        return;
      }
      if (startCtrlMiddleZoom(event)) return;
      if (startMiddlePan(event)) return;
      if (startPan(event)) return;

      if (state.tool === 'cutter') {
        startCutter(event);
        return;
      }

      if (state.tool === 'paint') {
        paintAt(event);
        return;
      }
      if (state.tool === 'eyedropper') {
        sampleColorAt(event);
        return;
      }
      if (state.tool === 'line' || state.tool === 'rect' || state.tool === 'ellipse') {
        startShape(event);
        return;
      }
      if (state.tool === 'polyline') {
        startPolyline(event);
        return;
      }
      if (state.tool === 'text') {
        openTextDialog(event);
        return;
      }
      if (state.tool === 'select') {
        selectStrokeAt(event);
        return;
      }
      if (state.tool === 'vertex') {
        vertexPointerDown(event);
        return;
      }

      startStroke(event);
    });
    els.preview.addEventListener('pointermove', function (event) {
      if (moveCtrlMiddleZoom(event)) return;
      if (movePan(event)) return;
      if (state.cutterLasso) {
        moveCutter(event);
        return;
      }
      if (state.vertexDrag) {
        moveVertex(event);
        return;
      }
      if (state.selectionMarquee) {
        moveSelection(event);
        return;
      }
      if (state.selectionLasso) {
        moveSelection(event);
        return;
      }
      if (state.selectionDrag) {
        moveSelection(event);
        return;
      }
      if (state.polyline.active) {
        movePolyline(event);
        return;
      }
      if (state.currentStroke && state.currentStroke.tool === 'shape') {
        continueShape(event);
        return;
      }
      if (state.tool === 'select') {
        var hoverPoint = getCanvasPoint(event);
        els.preview.style.cursor = selectionCursorAt(hoverPoint) || '';
      }
      continueStroke(event);
    });
    els.preview.addEventListener('pointerup', function (event) {
      if (endCtrlMiddleZoom(event)) return;
      if (endPan(event)) return;
      if (state.cutterLasso) {
        finishCutter(event);
        return;
      }
      if (state.selectionLasso) {
        finishSelectionLasso();
        event.preventDefault();
        return;
      }
      if (state.selectionMarquee) {
        finishSelectionMarquee();
        event.preventDefault();
        return;
      }
      if (state.vertexDrag) {
        finishVertexDrag(event);
        return;
      }
      if (state.selectionDrag) {
        finishSelection(event);
        return;
      }
      if (state.polyline.active) {
        event.preventDefault();
        return;
      }
      if (state.currentStroke && state.currentStroke.tool === 'shape') {
        finishShape(event);
        return;
      }
      finishStroke(event);
    });
    els.preview.addEventListener('pointercancel', function (event) {
      if (endCtrlMiddleZoom(event)) return;
      if (endPan(event)) return;
      if (state.cutterLasso) {
        cancelCutter();
        return;
      }
      if (state.selectionLasso) {
        state.selectionLasso = null;
        drawPreview();
        return;
      }
      if (state.selectionMarquee) {
        state.selectionMarquee = null;
        drawPreview();
        return;
      }
      if (state.vertexDrag) {
        finishVertexDrag(event);
        return;
      }
      if (state.selectionDrag) {
        finishSelection(event);
        return;
      }
      if (state.polyline.active) return;
      if (state.currentStroke && state.currentStroke.tool === 'shape') {
        finishShape(event);
        return;
      }
      finishStroke(event);
    });
    els.preview.addEventListener('dblclick', function (event) {
      if (state.polyline.active) {
        finishPolyline(false);
        event.preventDefault();
        return;
      }

      if (state.tool === 'vertex' || state.tool === 'select') {
        var drawing = getSelectedDrawing();
        if (drawing) {
          var point = getCanvasPoint(event);
          var textIndex = findStrokeAt(drawing, point);
          if (textIndex >= 0 && drawing.strokes[textIndex].tool === 'text') {
            setSelectedStrokes([textIndex]);
            openTextDialog(event, textIndex);
            event.preventDefault();
            return;
          }
        }
      }

      if (state.tool === 'vertex') {
        var drawing = getSelectedDrawing();
        if (!drawing) return;
        var point = getCanvasPoint(event);
        var index = state.selectedStrokeIndex;

        if (index < 0 || index >= drawing.strokes.length) {
          index = findEditableStrokeAt(drawing, point);
          state.selectedStrokeIndex = index;
        }
        if (index >= 0 && index < drawing.strokes.length) {
          var vertex = nearestVertex(drawing.strokes[index], point);
          if (vertex >= 0) {
            state.selectedVertexIndex = vertex;
            toggleSelectedHandles();
          }
        }
        event.preventDefault();
      }
    });
    els.preview.addEventListener('wheel', function (event) {
      event.preventDefault();
      hideBrushRing();
      zoomAt(event, event.deltaY < 0 ? 1.1 : 0.9);
    }, { passive: false });
    els.preview.addEventListener('pointercancel', finishStroke);
    els.preview.addEventListener('contextmenu', function (event) {
      event.preventDefault();
    });
    els.preview.addEventListener('pointermove', updateBrushRing);
    els.preview.addEventListener('pointerdown', updateBrushRing);
    els.preview.addEventListener('pointerleave', hideBrushRing);

    els.frameArea.addEventListener('pointerdown', startScrub);
    els.frameArea.addEventListener('pointermove', moveScrub);
    els.frameArea.addEventListener('pointerup', endScrub);
    els.frameArea.addEventListener('pointercancel', endScrub);
    els.frameArea.addEventListener('click', function (event) {
      if (state.suppressNextClick) {
        state.suppressNextClick = false;
        event.stopPropagation();
        event.preventDefault();
      }
    }, true);

    els.onionButton.addEventListener('click', toggleOnion);
    if (els.flipButton) {
      els.flipButton.addEventListener('click', toggleFlipView);
    }

    $('btn-first').addEventListener('click', function () { setCurrentFrame(0); });
    $('btn-prev').addEventListener('click', function () { setCurrentFrame(state.currentFrame - 1); });
    $('btn-next').addEventListener('click', function () { setCurrentFrame(state.currentFrame + 1); });
    $('btn-last').addEventListener('click', function () { setCurrentFrame(sceneDurationFrames() - 1); });
    els.play.addEventListener('click', togglePlay);

    els.addLayer.addEventListener('click', addLayer);
    els.dupLayer.addEventListener('click', duplicateLayer);
    els.delLayer.addEventListener('click', deleteLayer);
    els.moveLayerUp.addEventListener('click', function () { moveSelectedLayer(-1); });
    els.moveLayerDown.addEventListener('click', function () { moveSelectedLayer(1); });
    els.addDrawing.addEventListener('click', addDrawing);
    els.dupDrawing.addEventListener('click', duplicateDrawing);
    els.delDrawing.addEventListener('click', deleteDrawing);
    els.hold.addEventListener('click', holdDrawing);
    if (els.keyButton) els.keyButton.addEventListener('click', keySelectedDrawing);
    if (els.clearButton) els.clearButton.addEventListener('click', function () { clearExposure(); });
    if (els.exposureMinus) {
      els.exposureMinus.addEventListener('click', function () { changeExposure(-1); });
    }
    if (els.exposurePlus) {
      els.exposurePlus.addEventListener('click', function () { changeExposure(1); });
    }
    if (els.exposureMode) {
      els.exposureMode.addEventListener('click', toggleExposureMode);
    }
    if (els.exposurePresets) {
      for (var presetIndex = 0; presetIndex < els.exposurePresets.length; presetIndex++) {
        (function (button) {
          button.addEventListener('click', function () {
            setExposurePreset(button.dataset.setExposure);
          });
        })(els.exposurePresets[presetIndex]);
      }
    }
    if (els.viewTimeline) {
      els.viewTimeline.addEventListener('click', function () { setTimelineView('timeline'); });
    }
    if (els.viewXsheet) {
      els.viewXsheet.addEventListener('click', function () { setTimelineView('xsheet'); });
    }
    els.moveDrawingLeft.addEventListener('click', function () { moveSelectedDrawing(-1); });
    els.moveDrawingRight.addEventListener('click', function () { moveSelectedDrawing(1); });

    els.fps.addEventListener('change', function () {
      state.fps = clamp(Number(els.fps.value) || 24, 1, 60);
      els.fps.value = String(state.fps);
      updateLabels();
      drawPreview();
      if (!state.playing) renderTimelineHeader();
    });

    els.exposure.addEventListener('change', function () {
      setExposure(els.exposure.value);
    });

    els.loop.addEventListener('change', function () {
      state.loop = els.loop.checked;
    });

    els.layerName.addEventListener('change', function () {
      renameSelectedLayer(els.layerName.value);
    });

    els.layerColor.addEventListener('input', function () {
      setLayerColor(els.layerColor.value);
    });

    els.layerOpacity.addEventListener('input', function () {
      var layer = getSelectedLayer();
      if (!layer) return;
      layer.opacity = clamp(Number(els.layerOpacity.value) || 0, 0, 100);
      if (els.layerOpacityOut) els.layerOpacityOut.textContent = Math.round(layer.opacity) + '%';
      drawPreview();
    });

    els.layerOpacity.addEventListener('change', function () {
      var layer = getSelectedLayer();
      if (layer) log('Layer "' + layer.name + '" opacity: ' + Math.round(layer.opacity) + '%.', 'ok');
    });

    els.layerBlend.addEventListener('change', function () {
      var layer = getSelectedLayer();
      if (!layer) return;
      layer.blend = els.layerBlend.value || 'normal';
      drawPreview();
      log('Layer "' + layer.name + '" blend: ' + layer.blend + '.', 'ok');
    });

    els.layerVisible.addEventListener('change', function () {
      var layer = getSelectedLayer();
      if (layer) {
        layer.visible = els.layerVisible.checked;
        renderLayerList();
        renderTimelineViews();
        drawPreview();
      }
    });

    els.layerLocked.addEventListener('change', function () {
      var layer = getSelectedLayer();
      if (layer) {
        layer.locked = els.layerLocked.checked;
        renderLayerList();
        renderProperties();
      }
    });

    if (els.layerHideLines) {
      els.layerHideLines.addEventListener('change', function () {
        var layer = getSelectedLayer();
        if (layer) {
          layer.hideLines = els.layerHideLines.checked;
          renderLayerList();
          drawPreview();
        }
      });
    }

    els.drawingDuration.addEventListener('change', function () {
      setDrawingDuration(els.drawingDuration.value);
    });

    if (els.drawingName) {
      els.drawingName.addEventListener('change', renameSelectedDrawing);
      els.drawingName.addEventListener('blur', function () {
        var drawing = getSelectedDrawing();
        if (drawing && els.drawingName.value !== drawing.name) {
          renameSelectedDrawing();
        }
      });
    }

    if (els.drawingMark) {
      els.drawingMark.addEventListener('change', function () {
        setDrawingMark(getSelectedDrawing(), els.drawingMark.value);
      });
    }

    els.onionBefore.addEventListener('input', function () {
      state.onion.before = Number(els.onionBefore.value) || 0;
      els.onionBeforeOut.textContent = String(state.onion.before);
      persistOnion();
      drawPreview();
    });

    els.onionAfter.addEventListener('input', function () {
      state.onion.after = Number(els.onionAfter.value) || 0;
      els.onionAfterOut.textContent = String(state.onion.after);
      persistOnion();
      drawPreview();
    });

    els.onionOpacity.addEventListener('input', function () {
      state.onion.opacity = (Number(els.onionOpacity.value) || 30) / 100;
      els.onionOpacityOut.textContent = Math.round(state.onion.opacity * 100) + '%';
      persistOnion();
      drawPreview();
    });

    if (els.onionMode) {
      els.onionMode.addEventListener('change', function () {
        state.onion.mode = els.onionMode.value === 'frame' ? 'frame' : 'drawing';
        persistOnion();
        drawPreview();
        log('Onion skin: por ' + (state.onion.mode === 'frame' ? 'frame' : 'desenho') + '.');
      });
    }

    if (els.onionMarkedOnly) {
      els.onionMarkedOnly.addEventListener('change', function () {
        state.onion.markedOnly = !!els.onionMarkedOnly.checked;
        persistOnion();
        drawPreview();
        log('Onion skin: ' + (state.onion.markedOnly ? 'somente marked drawings' : 'todos os desenhos') + '.', 'accent');
      });
    }

    if (els.onionBeforeColor) {
      els.onionBeforeColor.addEventListener('input', function () {
        state.onion.beforeColor = els.onionBeforeColor.value;
        if (els.onionBeforeSwatch) els.onionBeforeSwatch.style.background = state.onion.beforeColor;
        persistOnion();
        drawPreview();
      });
    }

    if (els.onionAfterColor) {
      els.onionAfterColor.addEventListener('input', function () {
        state.onion.afterColor = els.onionAfterColor.value;
        if (els.onionAfterSwatch) els.onionAfterSwatch.style.background = state.onion.afterColor;
        persistOnion();
        drawPreview();
      });
    }

    if (els.guideGrid) {
      els.guideGrid.addEventListener('change', function () {
        state.guides.grid = !!els.guideGrid.checked;
        persistGuides();
        drawPreview();
        log('Grid: ' + (state.guides.grid ? 'ON' : 'OFF') + '.');
      });
    }
    if (els.guideSpacing) {
      els.guideSpacing.addEventListener('input', function () {
        state.guides.spacing = clamp(Number(els.guideSpacing.value) || 64, 8, 512);
        updateGuidesUi();
        persistGuides();
        drawPreview();
      });
    }
    if (els.guideThirds) {
      els.guideThirds.addEventListener('change', function () {
        state.guides.thirds = !!els.guideThirds.checked;
        persistGuides();
        drawPreview();
        log('Guides thirds: ' + (state.guides.thirds ? 'ON' : 'OFF') + '.');
      });
    }
    if (els.guideCenter) {
      els.guideCenter.addEventListener('change', function () {
        state.guides.center = !!els.guideCenter.checked;
        persistGuides();
        drawPreview();
        log('Guide center: ' + (state.guides.center ? 'ON' : 'OFF') + '.');
      });
    }
    if (els.guideSafe) {
      els.guideSafe.addEventListener('change', function () {
        state.guides.safe = !!els.guideSafe.checked;
        persistGuides();
        drawPreview();
        log('Safe area: ' + (state.guides.safe ? 'ON' : 'OFF') + '.');
      });
    }
    if (els.guidePerspective) {
      els.guidePerspective.addEventListener('change', function () {
        state.guides.perspective = !!els.guidePerspective.checked;
        persistGuides();
        drawPreview();
        log('Perspective: ' + (state.guides.perspective ? 'ON' : 'OFF') + '.');
      });
    }
    if (els.guideHorizon) {
      els.guideHorizon.addEventListener('input', function () {
        state.guides.horizon = clamp((Number(els.guideHorizon.value) || 50) / 100, 0, 1);
        updateGuidesUi();
        persistGuides();
        drawPreview();
      });
    }
    if (els.guideVp1) {
      els.guideVp1.addEventListener('input', function () {
        state.guides.vp1 = clamp((Number(els.guideVp1.value) || 25) / 100, 0, 1);
        updateGuidesUi();
        persistGuides();
        drawPreview();
      });
    }
    if (els.guideVp2) {
      els.guideVp2.addEventListener('input', function () {
        state.guides.vp2 = clamp((Number(els.guideVp2.value) || 75) / 100, 0, 1);
        updateGuidesUi();
        persistGuides();
        drawPreview();
      });
    }

    function isEditableTarget(event) {
      var tag = (event.target && event.target.tagName) || '';
      return /INPUT|SELECT|TEXTAREA/.test(tag) || (event.target && event.target.isContentEditable);
    }

    /* Toon Boom-inspired preset. Only active while this window has focus. */
    document.addEventListener('keydown', function (event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (isDesktop()) saveProject();
        return;
      }

      if (isEditableTarget(event)) return;

      var key = event.key;
      var lower = key.toLowerCase();

      if (state.polyline.active && key === 'Enter' && !event.ctrlKey && !event.altKey) {
        event.preventDefault();
        finishPolyline(false);
        return;
      }

      if (event.ctrlKey || event.metaKey) {
        if (lower === 'a' && (state.tool === 'select' || state.tool === 'vertex')) {
          event.preventDefault();
          selectAllArtwork();
          return;
        }
        if (lower === 'z') {
          event.preventDefault();
          if (event.shiftKey) redoStroke(); else undoStroke();
        } else if (lower === 'y') {
          event.preventDefault();
          redoStroke();
        } else if (lower === 'c') {
          event.preventDefault();
          copySelectedDrawing();
        } else if (lower === 'v') {
          event.preventDefault();
          pasteDrawing();
        } else if (lower === 'r' && !event.altKey) {
          event.preventDefault();
          addLayer();
        } else if (lower === 'l' && event.altKey) {
          event.preventDefault();
          toggleSelectedLayerLock();
        } else if (key === '1' || key === '2' || key === '3') {
          event.preventDefault();
          setOnionAfter(Number(key));
        }
        return;
      }

      if (event.altKey) {
        if (lower === 's') {
          event.preventDefault();
          setTool('select');
        } else if (lower === 'b') {
          event.preventDefault();
          setTool('brush');
        } else if (lower === 'e') {
          event.preventDefault();
          setTool('eraser');
        } else if (lower === 't') {
          event.preventDefault();
          setTool('cutter');
        } else if (key === '/') {
          event.preventDefault();
          setTool('pencil');
        } else if (lower === 'q') {
          event.preventDefault();
          setTool('vertex');
        } else if (lower === 'o') {
          event.preventDefault();
          toggleOnion();
        } else if (lower === 'r' && event.shiftKey) {
          event.preventDefault();
          addDrawing();
        } else if (lower === 'i') {
          event.preventDefault();
          setTool('paint');
        } else if (lower === 'c') {
          event.preventDefault();
          setTool('gap');
        } else if (lower === 'v') {
          event.preventDefault();
          setTool('stroke');
        } else if (lower === 'd' && event.shiftKey) {
          event.preventDefault();
          duplicateDrawing();
        } else if (lower === 'd') {
          event.preventDefault();
          setTool('eyedropper');
        }
        return;
      }

      if (event.shiftKey) {
        if (key === 'Enter') {
          event.preventDefault();
          togglePlay();
        } else if (lower === 'l') {
          event.preventDefault();
          toggleOnion();
        } else if (lower === 'm') {
          event.preventDefault();
          fitCamera();
        } else if (lower === 'g') {
          event.preventDefault();
          state.guides.grid = !state.guides.grid;
          updateGuidesUi();
          persistGuides();
          drawPreview();
          log('Grid: ' + (state.guides.grid ? 'ON' : 'OFF') + '.');
        } else if (lower === 'f') {
          event.preventDefault();
          if (!state.currentStroke) {
            toggleFlipView();
          }
        } else if (lower === 'n') {
          event.preventDefault();
          addLayer();
        } else if (key === '1' || key === '2' || key === '3') {
          event.preventDefault();
          setOnionBefore(Number(key));
        }
        return;
      }

      switch (key) {
        case 'ArrowLeft':
          event.preventDefault();
          if (nudgeWithTool(event.shiftKey ? -10 : -1, 0)) {
            return;
          }
          setCurrentFrame(state.currentFrame - 1);
          return;
        case 'ArrowRight':
          event.preventDefault();
          if (nudgeWithTool(event.shiftKey ? 10 : 1, 0)) {
            return;
          }
          setCurrentFrame(state.currentFrame + 1);
          return;
        case 'ArrowUp':
          if (nudgeWithTool(0, event.shiftKey ? -10 : -1)) {
            event.preventDefault();
          }
          return;
        case 'ArrowDown':
          if (nudgeWithTool(0, event.shiftKey ? 10 : 1)) {
            event.preventDefault();
          }
          return;
        case 'Home':
          event.preventDefault();
          setCurrentFrame(0);
          return;
        case 'End':
          event.preventDefault();
          setCurrentFrame(sceneDurationFrames() - 1);
          return;
        case 'Delete':
        case 'Backspace':
          event.preventDefault();
          if (state.tool === 'vertex' && state.selectedVertexIndex >= 0) {
            removeSelectedVertex();
          } else if ((state.tool === 'select' || state.tool === 'vertex') && state.selectedStrokeIndex >= 0) {
            deleteSelectedStroke();
          } else {
            deleteDrawing();
          }
          return;
        case 'F5':
          event.preventDefault();
          holdDrawing();
          return;
        case 'F6':
          event.preventDefault();
          addDrawing();
          return;
        case 'F7':
          event.preventDefault();
          deleteDrawing();
          return;
        case 'x':
        case 'X':
          event.preventDefault();
          setTimelineView(state.timelineView === 'xsheet' ? 'timeline' : 'xsheet');
          return;
        case 'Escape':
          event.preventDefault();
          cancelVertexDrag();
          cancelSelectionDrag();
          clearSelection();
          setTool('select', true);
          closeMenus();
          closeShortcuts();
          closeBrushDialog();
          closeTextDialog();
          return;
        default:
          break;
      }

      if (event.code === 'Space') {
        event.preventDefault();
        if (state.currentStroke) {
          if (!event.repeat && state.currentStroke._straight && state.currentStroke.points.length >= 2) {
            var a = state.currentStroke.points[0];
            var b = state.currentStroke.points[state.currentStroke.points.length - 1];
            var dx = b.x - a.x;
            var dy = b.y - a.y;
            if (Math.abs(dx) + Math.abs(dy) > 0.01) {
              state.currentStroke._angleLock = Math.atan2(dy, dx);
              log('Ângulo travado; solte Space para liberar.', 'accent');
            }
          }
          return;
        }
        togglePlay();
        return;
      }
      if (key === '[') {
        event.preventDefault();
        if (state.tool === 'vertex' && state.selectedVertexIndex >= 0) {
          adjustVertexWidth(-2);
        } else {
          adjustBrushSize(-2);
        }
        return;
      }
      if (key === ']') {
        event.preventDefault();
        if (state.tool === 'vertex' && state.selectedVertexIndex >= 0) {
          adjustVertexWidth(2);
        } else {
          adjustBrushSize(2);
        }
        return;
      }
      if (key === ',') {
        event.preventDefault();
        setCurrentFrame(state.currentFrame - 1);
        return;
      }
      if (key === '.') {
        event.preventDefault();
        setCurrentFrame(state.currentFrame + 1);
        return;
      }
      if (key === '+' || key === '=') {
        event.preventDefault();
        changeExposure(1);
        return;
      }
      if (key === '-' || key === '_') {
        event.preventDefault();
        changeExposure(-1);
        return;
      }
      if (key === '1' || key === '2' || key === '3') {
        event.preventDefault();
        els.exposure.value = key;
        setExposure(key);
        return;
      }

      if (lower === 'h' && !event.shiftKey) {
        event.preventDefault();
        setTool('pan');
        return;
      }
      if (lower === 'l' && state.tool === 'select') {
        event.preventDefault();
        setSelectionMode(state.selectionMode === 'marquee' ? 'lasso' : 'marquee');
        return;
      }
      if (lower === 'f') {
        event.preventDefault();
        goToAdjacentDrawing(-1);
        return;
      }
      if (lower === 'g') {
        event.preventDefault();
        goToAdjacentDrawing(1);
        return;
      }
      if (lower === 'm') {
        event.preventDefault();
        cycleDrawingMark();
        return;
      }
      if (lower === 'o') {
        event.preventDefault();
        centerOnSelection();
        return;
      }
      if (lower === 'a') {
        event.preventDefault();
        setSelectedLayerVisible(true);
        return;
      }
      if (lower === 'd') {
        event.preventDefault();
        setSelectedLayerVisible(false);
        return;
      }
      if (lower === 's' || lower === 'b' || lower === 'e') {
        if (!event.repeat) startTemporaryTool(lower);
      }
    });

    document.addEventListener('keyup', function (event) {
      if (event.code === 'Space' && state.currentStroke && state.currentStroke._angleLock != null) {
        state.currentStroke._angleLock = null;
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      var lower = event.key.toLowerCase();
      if (lower === 's' || lower === 'b' || lower === 'e') {
        endTemporaryTool(lower);
      }
    });

    loadPaletteState();
    loadLightTableState();
    renderPalette();

    if (els.currentColorInput) {
      els.currentColorInput.addEventListener('input', function () {
        setCurrentColor(els.currentColorInput.value);
      });
    }
    if (els.addSwatch) els.addSwatch.addEventListener('click', addPaletteSwatch);
    if (els.removeSwatch) els.removeSwatch.addEventListener('click', removePaletteSwatch);
    if (els.resetPalette) els.resetPalette.addEventListener('click', resetPalette);

    if (els.lightTableLayer) {
      els.lightTableLayer.addEventListener('change', function () {
        state.lightTable.layerId = els.lightTableLayer.value;
        state.lightTable.drawingName = '';
        saveLightTableState();
        renderLightTableUi();
        drawPreview();
      });
    }
    if (els.lightTableDrawing) {
      els.lightTableDrawing.addEventListener('change', function () {
        state.lightTable.drawingName = els.lightTableDrawing.value;
        saveLightTableState();
        drawPreview();
      });
    }
    if (els.lightTableEnabled) {
      els.lightTableEnabled.addEventListener('change', function () {
        state.lightTable.enabled = els.lightTableEnabled.checked;
        saveLightTableState();
        drawPreview();
      });
    }
    if (els.lightTableOpacity) {
      els.lightTableOpacity.addEventListener('input', function () {
        state.lightTable.opacity = clamp(Number(els.lightTableOpacity.value) / 100, 0.05, 0.8);
        if (els.lightTableOpacityOut) {
          els.lightTableOpacityOut.textContent = Math.round(state.lightTable.opacity * 100) + '%';
        }
        saveLightTableState();
        drawPreview();
      });
    }
    if (els.pinLightTable) {
      els.pinLightTable.addEventListener('click', function () {
        var layer = getSelectedLayer();
        var drawing = getSelectedDrawing();
        if (!layer || !drawing || layer.reference) {
          log('Light Table: selecione um desenho antes de fixar.', 'err');
          return;
        }
        state.lightTable.enabled = true;
        state.lightTable.layerId = layer.id;
        state.lightTable.drawingName = drawing.name;
        saveLightTableState();
        renderLightTableUi();
        drawPreview();
        log('Light Table: "' + drawing.name + '" fixado como referência.', 'ok');
      });
    }

    if (els.importImageFile) {
      els.importImageFile.addEventListener('change', function () {
        importImageFiles(els.importImageFile.files);
        els.importImageFile.value = '';
      });
    }

    document.addEventListener('dragover', function (event) {
      if (!event.dataTransfer) return;
      var types = event.dataTransfer.types || [];
      for (var i = 0; i < types.length; i++) {
        if (types[i] === 'Files') {
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
          return;
        }
      }
    });

    document.addEventListener('drop', function (event) {
      if (!event.dataTransfer) return;
      var files = event.dataTransfer.files;
      if (!files || !files.length) return;
      event.preventDefault();

      var images = Array.prototype.filter.call(files, function (file) {
        return file && (!file.type || /^image\//.test(file.type));
      });
      if (images.length) {
        importImageFiles(images);
      } else {
        log('Drop: solte arquivos de imagem (PNG/JPG).', 'err');
      }
    });

    try {
      var savedEngine = localStorage.getItem('ad.brushEngine');
      if (savedEngine === 'pixel' || savedEngine === 'vector') {
        state.brushEngine = savedEngine;
      }
    } catch (err) { /* ignore */ }

    try {
      var savedPaintMode = localStorage.getItem('ad.paintMode');
      if (savedPaintMode === 'unpainted') {
        state.paintMode = 'unpainted';
      } else if (savedPaintMode === 'unpaint') {
        state.paintMode = 'unpaint';
      } else if (savedPaintMode === 'ink') {
        state.paintMode = 'ink';
      }
    } catch (err) { /* ignore */ }

    try {
      var savedStabilizer = JSON.parse(localStorage.getItem('ad.stabilizer') || 'null');
      if (savedStabilizer && (savedStabilizer.mode === 'off' || savedStabilizer.mode === 'average' || savedStabilizer.mode === 'pulled')) {
        state.stabilizer.mode = savedStabilizer.mode;
        state.stabilizer.amount = clamp(Number(savedStabilizer.amount) || 6, 1, 24);
      }
    } catch (err) { /* ignore */ }

    try {
      var savedOnion = JSON.parse(localStorage.getItem('ad.onion') || 'null');
      if (savedOnion) {
        if (typeof savedOnion.enabled === 'boolean') {
          state.onion.enabled = savedOnion.enabled;
        }
        state.onion.before = clamp(Number(savedOnion.before) || 0, 0, 3);
        state.onion.after = clamp(Number(savedOnion.after) || 0, 0, 3);
        state.onion.opacity = clamp(Number(savedOnion.opacity) || 0.3, 0.05, 0.6);
        if (savedOnion.mode === 'frame' || savedOnion.mode === 'drawing') {
          state.onion.mode = savedOnion.mode;
        }
        if (typeof savedOnion.markedOnly === 'boolean') {
          state.onion.markedOnly = savedOnion.markedOnly;
        }
        if (/^#[0-9a-f]{6}$/i.test(savedOnion.beforeColor)) {
          state.onion.beforeColor = savedOnion.beforeColor;
        }
        if (/^#[0-9a-f]{6}$/i.test(savedOnion.afterColor)) {
          state.onion.afterColor = savedOnion.afterColor;
        }
      }
    } catch (err) { /* ignore */ }

    try {
      var savedGuides = JSON.parse(localStorage.getItem('ad.guides') || 'null');
      if (savedGuides) {
        state.guides.grid = !!savedGuides.grid;
        state.guides.spacing = clamp(Number(savedGuides.spacing) || 64, 8, 512);
        state.guides.thirds = !!savedGuides.thirds;
        state.guides.center = !!savedGuides.center;
        state.guides.safe = !!savedGuides.safe;
        state.guides.perspective = !!savedGuides.perspective;
        state.guides.horizon = isFinite(Number(savedGuides.horizon))
          ? clamp(Number(savedGuides.horizon), 0, 1)
          : 0.5;
        state.guides.vp1 = isFinite(Number(savedGuides.vp1))
          ? clamp(Number(savedGuides.vp1), 0, 1)
          : 0.25;
        state.guides.vp2 = isFinite(Number(savedGuides.vp2))
          ? clamp(Number(savedGuides.vp2), 0, 1)
          : 0.75;
      }
    } catch (err) { /* ignore */ }

    try {
      var savedView = localStorage.getItem('ad.timelineView');
      if (savedView === 'timeline' || savedView === 'xsheet') {
        state.timelineView = savedView;
      }
      var savedExposureMode = localStorage.getItem('ad.exposureMode');
      if (savedExposureMode === 'insert' || savedExposureMode === 'overwrite') {
        state.exposureMode = savedExposureMode;
      }
    } catch (err) { /* ignore */ }

    setBrushEngine(state.brushEngine, true);
    updateStabilizerUi();
    updateOnionUi();
    updateGuidesUi();
    updateFlipUi();
    initLayout();
    applyTimelineView();
    updateExposureModeButton();
    startCompSyncPolling();
    startCompPreviewPolling();
    startBridgePolling();
    if (els.paintMode) els.paintMode.value = state.paintMode;
    updateSelectionModeUi();
    renderBrushGrid('');
    els.toolLabel.textContent = 'Select';
    log('Animation Desk 0.3 — prototype', 'accent');
    log('Atalhos (preset Toon Boom): Alt+S/B/E ferramentas, F/G desenho anterior/próximo, ,/. frame, F5/F6/F7 exposição/novo/deletar, Alt+O onion. Help → Keyboard Shortcuts.');
    log('Timeline: clique e arraste para scrubbar o playhead.');
    log('Desenho: selecione um desenho, clique no pincel (✎) e desenhe na Camera View. Ctrl+Z desfaz o traço.');

    // Debug hook para inspecionar o manifest sem criar a comp.
    window.__AD_SAVE_PROJECT__ = saveProject;
    window.__AD_RELOAD_PROJECT__ = loadProject;
    window.__AD_OPEN_BRUSHES__ = openBrushes;
    window.__AD_LOAD_ABR_PATH__ = loadAbrFromPath;
    window.__AD_SELECT_BRUSH__ = selectBrush;
    window.__AD_SET_ENGINE__ = setBrushEngine;
    window.__AD_DEBUG__ = {
      state: state,
      buildManifest: buildManifest,
      buildStrokeData: buildStrokeData,
      sceneDurationFrames: sceneDurationFrames,
      renderBrushGrid: renderBrushGrid,
      updateBrushUi: updateBrushUi,
      patchImageCache: patchImageCache,
      beginStabilizer: beginStabilizer,
      stabilizePoint: stabilizePoint,
      setStabilizer: setStabilizer,
      updateStabilizerUi: updateStabilizerUi,
      updateOnionUi: updateOnionUi,
      drawPreview: drawPreview,
      setDrawingMark: setDrawingMark,
      smoothStrokePoints: smoothStrokePoints,
      floodFill: floodFill,
      drawRasterPatch: drawRasterPatch,
      drawBarrierHelpers: drawBarrierHelpers,
      barrierStrokes: barrierStrokes,
      applyInk: applyInk,
      linesHiddenImage: linesHiddenImage,
      setCurrentColor: setCurrentColor,
      addPaletteSwatch: addPaletteSwatch,
      removePaletteSwatch: removePaletteSwatch,
      resetPalette: resetPalette,
      savePaletteState: savePaletteState,
      loadPaletteState: loadPaletteState,
      renderPalette: renderPalette,
      drawLightTable: drawLightTable,
      lightTableTarget: lightTableTarget,
      renderLightTableUi: renderLightTableUi,
      saveLightTableState: saveLightTableState,
      loadLightTableState: loadLightTableState,
      addImageLayer: addImageLayer,
      updateBrushRing: updateBrushRing,
      hideBrushRing: hideBrushRing,
      simplifyStrokePoints: simplifyStrokePoints,
      cutStrokeWithPolygon: cutStrokeWithPolygon,
      updateGuidesUi: updateGuidesUi,
      toggleFlipView: toggleFlipView,
      resetView: resetView,
      selectionBounds: selectionBounds,
      selectionHandleAt: selectionHandleAt,
      selectionCursorAt: selectionCursorAt,
      setTimelineView: setTimelineView,
      renderXsheet: renderXsheet,
      setExposurePreset: setExposurePreset,
      layout: layoutState,
      setSidebarWidth: setSidebarWidth,
      setDockHeight: setDockHeight,
      setToolsWidth: setToolsWidth,
      applyToolsFit: applyToolsFit,
      toggleSidebar: toggleSidebar,
      floatPanel: floatPanel,
      dockPanel: dockPanel,
      floatToolPalette: floatToolPalette,
      dockToolPalette: dockToolPalette,
      readCompSettings: readCompSettings,
      applyCompSettings: applyCompSettings,
      loadCompPreviewLayer: loadCompPreviewLayer,
      removeCompPreviewLayer: removeCompPreviewLayer,
      requestCompPreviewCapture: requestCompPreviewCapture,
      resetLayout: resetLayout,
      saveLayoutState: saveLayoutState
    };

    if (isCEP()) pingAE();

    if (hasNodeFs()) {
      log('Projeto: ' + getProjectDir());
      loadProject().then(function () {
        checkProjectWritable();
      }).catch(function (err) {
        log('Projeto não carregado (' + err.message + '). Carregando exemplo.', 'accent');
        applyExample();
      });
    } else {
      applyExample();
    }
  }

  init();
}());
