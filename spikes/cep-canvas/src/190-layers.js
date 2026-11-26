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

