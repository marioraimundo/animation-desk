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

