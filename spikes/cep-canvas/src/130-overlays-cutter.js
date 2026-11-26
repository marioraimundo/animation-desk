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
    state.selectedVertexIndices = [];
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
      state.selectedVertexIndices = [];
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

