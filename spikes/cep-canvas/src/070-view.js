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

