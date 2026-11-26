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

