  /* ------------------------------------------------------------ selection */

  function clearSelection() {
    state.selectedStrokeIndex = -1;
    state.selectedStrokeIndices = [];
    state.selectionMarquee = null;
    state.selectionLasso = null;
    state.selectionDrag = null;
    state.selectedVertexIndex = -1;
    state.selectedVertexIndices = [];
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

