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

