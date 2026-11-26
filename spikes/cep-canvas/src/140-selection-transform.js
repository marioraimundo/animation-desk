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

