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

  function currentVertexStroke() {
    var drawing = getSelectedDrawing();
    var index = state.selectedStrokeIndex;
    if (!drawing || index < 0 || index >= drawing.strokes.length) return null;
    return drawing.strokes[index];
  }

  function selectedVertexIndicesFor(stroke) {
    var target = stroke || currentVertexStroke();
    var indices = state.selectedVertexIndices || [];
    if (!target || !target.points) return [];

    var clean = [];
    for (var i = 0; i < indices.length; i++) {
      var index = Number(indices[i]);
      if (index >= 0 && index < target.points.length && clean.indexOf(index) < 0) {
        clean.push(index);
      }
    }
    clean.sort(function (a, b) { return a - b; });
    return clean;
  }

  function setSelectedVertices(indices, stroke) {
    var target = stroke || currentVertexStroke();
    var clean = [];
    if (target && target.points) {
      for (var i = 0; i < (indices || []).length; i++) {
        var index = Number(indices[i]);
        if (index >= 0 && index < target.points.length && clean.indexOf(index) < 0) {
          clean.push(index);
        }
      }
    }
    clean.sort(function (a, b) { return a - b; });
    state.selectedVertexIndices = clean;
    state.selectedVertexIndex = clean.length ? clean[clean.length - 1] : -1;
    updateVertexInfo();
    return clean;
  }

  function toggleSelectedVertex(index, stroke) {
    var target = stroke || currentVertexStroke();
    if (!target || !target.points || index < 0 || index >= target.points.length) return [];

    var list = selectedVertexIndicesFor(target);
    var position = list.indexOf(index);
    if (position >= 0) list.splice(position, 1);
    else list.push(index);

    setSelectedVertices(list, target);
    if (state.selectedVertexIndices.indexOf(index) >= 0) {
      state.selectedVertexIndex = index;
    }
    updateVertexInfo();
    return state.selectedVertexIndices;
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
    var selectedVertices = selectedVertexIndicesFor(stroke);
    var selectionLabel = selectedVertices.length > 1
      ? ' · ' + selectedVertices.length + ' vértices'
      : (vertex >= 0 ? ' · v' + (vertex + 1) : '');
    els.vertexInfo.textContent = (stroke.tool || 'stroke') + ' · ' +
      (stroke.points ? stroke.points.length : 0) + ' pts' + selectionLabel;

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
    setSelectedVertices([segment + 1], stroke);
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

    var indices = selectedVertexIndicesFor(stroke);
    if (!indices.length) indices = [vertex];
    var shouldAdd = !indices.some(function (item) {
      var point = stroke.points[item];
      return point && (point.in || point.out);
    });

    for (var i = 0; i < indices.length; i++) {
      var point = stroke.points[indices[i]];
      if (!point) continue;
      if (shouldAdd) {
        var tangent = defaultTangent(stroke, indices[i]);
        point.out = { x: tangent.x, y: tangent.y };
        point.in = { x: -tangent.x, y: -tangent.y };
      } else {
        delete point.in;
        delete point.out;
      }
    }

    if (shouldAdd) {
      log(indices.length > 1
        ? 'Handles Bézier criados em ' + indices.length + ' vértices.'
        : 'Handles Bézier criados.', 'ok');
    } else {
      log(indices.length > 1
        ? 'Handles removidos em ' + indices.length + ' vértices — segmentos retos.'
        : 'Handles removidos — segmentos retos.', 'ok');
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
    if (!drawing || index < 0 || index >= drawing.strokes.length) return false;

    var stroke = drawing.strokes[index];
    var polylineWidth = stroke.tool === 'polyline' &&
      (stroke.convertedFrom || (stroke.points || []).some(function (p) { return Number(p.width) > 0; }));
    if ((stroke.tool !== 'brush' && stroke.tool !== 'pencil' && !polylineWidth) ||
        !stroke.points) {
      return false;
    }

    var indices = selectedVertexIndicesFor(stroke);
    if (!indices.length && state.selectedVertexIndex >= 0 &&
        state.selectedVertexIndex < stroke.points.length) {
      indices = [state.selectedVertexIndex];
    }
    if (!indices.length) return false;

    var width = clamp(Number(value) || 1, 1, 200);
    for (var i = 0; i < indices.length; i++) {
      stroke.points[indices[i]].width = width;
    }

    if (commit) {
      commitHistory(drawing);
      persistDrawing(drawing);
      renderTimelineViews();
      log('Largura de ' + indices.length + ' vértice(s): ' + Math.round(width) + ' px.', 'ok');
    }
    redrawDrawing(drawing);
    drawPreview();
    if (els.vertexWidthOut) els.vertexWidthOut.textContent = String(Math.round(width));
    updateVertexInfo();
    return true;
  }

  function resetSelectedVertexWidth() {
    var drawing = getSelectedDrawing();
    var index = state.selectedStrokeIndex;
    if (!drawing || index < 0 || index >= drawing.strokes.length) return false;

    var stroke = drawing.strokes[index];
    if (!stroke.points) return false;
    var indices = selectedVertexIndicesFor(stroke);
    if (!indices.length) return false;

    for (var i = 0; i < indices.length; i++) {
      delete stroke.points[indices[i]].width;
    }
    commitHistory(drawing);
    redrawDrawing(drawing);
    persistDrawing(drawing);
    renderTimelineViews();
    drawPreview();
    log('Largura resetada em ' + indices.length + ' vértice(s) (volta à pressão).', 'ok');
    return true;
  }

  function adjustVertexWidth(delta) {
    var drawing = getSelectedDrawing();
    var index = state.selectedStrokeIndex;
    if (!drawing || index < 0 || index >= drawing.strokes.length) return false;

    var stroke = drawing.strokes[index];
    if (!stroke.points) return false;
    var indices = selectedVertexIndicesFor(stroke);
    if (!indices.length) return false;

    for (var i = 0; i < indices.length; i++) {
      var point = stroke.points[indices[i]];
      point.width = clamp(pointWidth(stroke, point) + delta, 1, 200);
    }
    commitHistory(drawing);
    redrawDrawing(drawing);
    persistDrawing(drawing);
    renderTimelineViews();
    drawPreview();
    updateVertexInfo();
    return true;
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
    state.selectedVertexIndices = [];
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
    var selectedVertices = selectedVertexIndicesFor(stroke);
    for (var j = 0; j < points.length; j++) {
      var active = j === state.selectedVertexIndex;
      var selected = active || selectedVertices.indexOf(j) >= 0;
      var size = active ? 10 : (selected ? 9 : 7);
      ctx.fillStyle = active ? '#ff6b4a' : (selected ? '#ffd166' : '#ffffff');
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

  function startVertexDrag(drawing, index, pointIndex, point, original, pointIndices) {
    var stroke = drawing.strokes[index];
    if (!stroke || !stroke.points) return;

    var indices = (pointIndices && pointIndices.length ? pointIndices.slice() : [pointIndex]);
    if (indices.indexOf(pointIndex) < 0) indices.push(pointIndex);
    indices = indices.filter(function (vertex) {
      return vertex >= 0 && vertex < stroke.points.length;
    }).sort(function (a, b) { return a - b; });
    if (!indices.length) return;

    var origins = indices.map(function (vertex) {
      return { x: stroke.points[vertex].x, y: stroke.points[vertex].y };
    });

    state.vertexDrag = {
      mode: 'vertex',
      index: index,
      pointIndex: pointIndex,
      pointIndices: indices,
      origins: origins,
      start: point,
      original: original || JSON.parse(JSON.stringify(stroke)),
      changed: false
    };
    state.selectedVertexIndices = indices.slice();
    state.selectedVertexIndex = pointIndex;
    updateVertexInfo();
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
    state.selectedVertexIndices = [pointIndex];
    state.selectedVertexIndex = pointIndex;
    updateVertexInfo();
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
          setSelectedVertices([vertex], stroke);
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

        if (event.shiftKey) {
          toggleSelectedVertex(vertex, stroke);
          if (state.selectedVertexIndices.indexOf(vertex) >= 0) {
            startVertexDrag(
              drawing,
              state.selectedStrokeIndex,
              vertex,
              point,
              null,
              selectedVertexIndicesFor(stroke)
            );
            try { els.preview.setPointerCapture(event.pointerId); } catch (err) { /* ignore */ }
          } else {
            log('Vértices selecionados: ' + state.selectedVertexIndices.length + '.', 'accent');
            drawPreview();
          }
          event.preventDefault();
          return;
        }

        var selectedVertices = selectedVertexIndicesFor(stroke);
        if (selectedVertices.indexOf(vertex) < 0) {
          selectedVertices = [vertex];
          setSelectedVertices(selectedVertices, stroke);
        } else {
          state.selectedVertexIndex = vertex;
          state.selectedVertexIndices = selectedVertices.slice();
        }
        startVertexDrag(drawing, state.selectedStrokeIndex, vertex, point, null, selectedVertices);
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
          setSelectedVertices([segment.index + 1], stroke);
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
    state.selectedVertexIndices = [];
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
    } else if (drag.pointIndices && drag.origins && drag.pointIndices.length) {
      var offsetX = point.x - drag.start.x;
      var offsetY = point.y - drag.start.y;
      for (var i = 0; i < drag.pointIndices.length; i++) {
        var targetIndex = drag.pointIndices[i];
        var origin = drag.origins[i];
        if (!origin || !stroke.points[targetIndex]) continue;
        stroke.points[targetIndex].x = origin.x + offsetX;
        stroke.points[targetIndex].y = origin.y + offsetY;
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
      var count = drag.pointIndices ? drag.pointIndices.length : 1;
      log('Vértices atualizados (' + count + ').', 'ok');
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
    state.selectedVertexIndex = -1;
    state.selectedVertexIndices = [];
    state.vertexDrag = null;
    updateVertexInfo();
    return true;
  }

  function removeSelectedVertex() {
    var drawing = getSelectedDrawing();
    var index = state.selectedStrokeIndex;
    if (!drawing || index < 0 || index >= drawing.strokes.length) return false;

    var stroke = drawing.strokes[index];
    if (!stroke.points) return false;

    var indices = selectedVertexIndicesFor(stroke);
    if (!indices.length && state.selectedVertexIndex >= 0 &&
        state.selectedVertexIndex < stroke.points.length) {
      indices = [state.selectedVertexIndex];
    }
    if (!indices.length) return false;

    if (stroke.points.length - indices.length < 2) {
      log('O traço precisa de pelo menos 2 vértices.', 'err');
      return false;
    }

    for (var i = indices.length - 1; i >= 0; i--) {
      stroke.points.splice(indices[i], 1);
    }
    state.selectedVertexIndex = -1;
    state.selectedVertexIndices = [];
    commitHistory(drawing);
    redrawDrawing(drawing);
    persistDrawing(drawing);
    renderTimelineViews();
    drawPreview();
    updateVertexInfo();
    log(indices.length + ' vértice(s) removido(s).', 'ok');
    return true;
  }

  function nudgeSelectedVertex(dx, dy) {
    var drawing = getSelectedDrawing();
    var index = state.selectedStrokeIndex;
    if (!drawing || index < 0 || index >= drawing.strokes.length) return false;

    var stroke = drawing.strokes[index];
    if (!stroke.points) return false;
    var indices = selectedVertexIndicesFor(stroke);
    if (!indices.length && state.selectedVertexIndex >= 0 &&
        state.selectedVertexIndex < stroke.points.length) {
      indices = [state.selectedVertexIndex];
    }
    if (!indices.length) return false;

    for (var i = 0; i < indices.length; i++) {
      stroke.points[indices[i]].x += dx;
      stroke.points[indices[i]].y += dy;
    }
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

