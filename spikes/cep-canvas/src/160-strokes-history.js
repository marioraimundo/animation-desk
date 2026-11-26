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
    var restoredStroke = drawing.strokes[state.selectedStrokeIndex];
    if (!restoredStroke) {
      state.selectedVertexIndex = -1;
      state.selectedVertexIndices = [];
    } else {
      var restoredPoints = restoredStroke.points || [];
      state.selectedVertexIndices = (state.selectedVertexIndices || []).filter(function (index) {
        return index < restoredPoints.length;
      });
      if (state.selectedVertexIndex >= restoredPoints.length) {
        state.selectedVertexIndex = state.selectedVertexIndices.length
          ? state.selectedVertexIndices[state.selectedVertexIndices.length - 1]
          : -1;
      }
      if (state.selectedVertexIndex >= 0 &&
          state.selectedVertexIndices.indexOf(state.selectedVertexIndex) < 0) {
        state.selectedVertexIndex = state.selectedVertexIndices.length
          ? state.selectedVertexIndices[state.selectedVertexIndices.length - 1]
          : -1;
      }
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

