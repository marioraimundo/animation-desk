  /* ------------------------------------------------------- light table */

  function saveLightTableState() {
    try {
      localStorage.setItem('ad.lightTable', JSON.stringify(state.lightTable));
    } catch (err) { /* ignore */ }
  }

  function loadLightTableState() {
    try {
      var saved = JSON.parse(localStorage.getItem('ad.lightTable') || 'null');
      if (saved && typeof saved === 'object') {
        state.lightTable.enabled = !!saved.enabled;
        state.lightTable.layerId = typeof saved.layerId === 'string' ? saved.layerId : '';
        state.lightTable.drawingName = typeof saved.drawingName === 'string' ? saved.drawingName : '';
        state.lightTable.opacity = clamp(Number(saved.opacity) || 0.35, 0.05, 0.8);
      }
    } catch (err) { /* ignore */ }

    // Layers load after init; only validate when the scene is available.
    if (!state.layers.length) return;

    var layer = getLayerById(state.lightTable.layerId);
    if (!layer || layer.reference || !layer.drawings.length) {
      state.lightTable.layerId = '';
      state.lightTable.drawingName = '';
    }
  }

  function lightTableTarget() {
    var layer = getLayerById(state.lightTable.layerId);
    if (!layer || layer.reference) return null;
    for (var i = 0; i < layer.drawings.length; i++) {
      if (layer.drawings[i].name === state.lightTable.drawingName) {
        return { layer: layer, drawing: layer.drawings[i] };
      }
    }
    return null;
  }

  function drawLightTable() {
    if (!state.lightTable.enabled) return;
    var target = lightTableTarget();
    if (!target || !target.drawing.image) return;
    drawGhost(target.drawing, 'lighttable', state.lightTable.opacity, '#4cc9f0');
  }

  function renderLightTableUi() {
    if (!els.lightTableLayer) return;

    var layers = state.layers.filter(function (layer) { return !layer.reference; });
    els.lightTableLayer.innerHTML = '';
    layers.forEach(function (layer) {
      var option = document.createElement('option');
      option.value = layer.id;
      option.textContent = layer.name;
      els.lightTableLayer.appendChild(option);
    });

    if (!getLayerById(state.lightTable.layerId) || getLayerById(state.lightTable.layerId).reference) {
      state.lightTable.layerId = layers.length ? layers[0].id : '';
      state.lightTable.drawingName = '';
    }
    els.lightTableLayer.value = state.lightTable.layerId;
    els.lightTableLayer.disabled = !layers.length;

    var layer = getLayerById(state.lightTable.layerId);
    var drawings = layer ? layer.drawings : [];
    els.lightTableDrawing.innerHTML = '';

    if (!drawings.length) {
      var empty = document.createElement('option');
      empty.value = '';
      empty.textContent = '(sem desenhos)';
      els.lightTableDrawing.appendChild(empty);
      state.lightTable.drawingName = '';
    } else {
      drawings.forEach(function (drawing) {
        var option = document.createElement('option');
        option.value = drawing.name;
        option.textContent = drawing.name + ' · ' + Math.max(1, drawing.duration || 1) + 'f';
        els.lightTableDrawing.appendChild(option);
      });

      var valid = drawings.some(function (drawing) {
        return drawing.name === state.lightTable.drawingName;
      });
      if (!valid) {
        var active = getActiveDrawing(layer, state.currentFrame);
        state.lightTable.drawingName = active && active.drawing
          ? active.drawing.name
          : drawings[0].name;
      }
      els.lightTableDrawing.value = state.lightTable.drawingName;
    }
    els.lightTableDrawing.disabled = !drawings.length;

    if (els.lightTableEnabled) els.lightTableEnabled.checked = state.lightTable.enabled;
    if (els.lightTableOpacity) {
      els.lightTableOpacity.value = String(Math.round(state.lightTable.opacity * 100));
    }
    if (els.lightTableOpacityOut) {
      els.lightTableOpacityOut.textContent = Math.round(state.lightTable.opacity * 100) + '%';
    }
  }

  function linesHiddenImage(drawing) {
    var width = drawing.canvas ? drawing.canvas.width : state.width;
    var height = drawing.canvas ? drawing.canvas.height : state.height;
    var canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    var ctx = canvas.getContext('2d');

    if (drawing.baseImage) {
      drawImageFit(ctx, drawing.baseImage, width, height);
    }

    var strokes = drawing.strokes || [];
    for (var i = 0; i < strokes.length; i++) {
      var stroke = strokes[i];
      if (!stroke) continue;
      if (stroke.tool === 'paint' || stroke.tool === 'eraser') {
        drawStrokePath(ctx, stroke);
      }
    }
    return canvas;
  }

  function drawBarrierHelpers(ctx, drawing) {
    var barriers = barrierStrokes(drawing);
    if (!barriers.length) return;

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 47, 160, 0.92)';
    ctx.fillStyle = 'rgba(255, 47, 160, 0.92)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash([7, 5]);

    for (var i = 0; i < barriers.length; i++) {
      var points = flattenStrokePoints(barriers[i]);
      if (!points.length) continue;
      if (points.length === 1) {
        ctx.beginPath();
        ctx.arc(points[0].x, points[0].y, 2, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (var j = 1; j < points.length; j++) {
        ctx.lineTo(points[j].x, points[j].y);
      }
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawPreview() {
    var canvas = els.preview;
    var ctx = canvas.getContext('2d');

    ctx.save();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();

    var total = sceneDurationFrames();
    if (!total) return;

    drawLightTable();

    var selected = getSelectedLayer();
    if (selected && state.onion.enabled) {
      var active = getActiveDrawing(selected, state.currentFrame);
      var baseIndex = active ? active.index : state.selectedDrawingIndex;

      if (state.onion.mode === 'frame') {
        drawFrameOnion(selected, baseIndex, total);
      } else if (baseIndex >= 0) {
        for (var before = state.onion.before; before >= 1; before--) {
          var beforeIndex = baseIndex - before;
          if (beforeIndex >= 0) {
            var beforeDrawing = selected.drawings[beforeIndex];
            if (!state.onion.markedOnly || beforeDrawing.mark) {
              drawGhost(beforeDrawing, 'before', onionAlpha(before));
            }
          }
        }

        for (var after = state.onion.after; after >= 1; after--) {
          var afterIndex = baseIndex + after;
          if (afterIndex < selected.drawings.length) {
            var afterDrawing = selected.drawings[afterIndex];
            if (!state.onion.markedOnly || afterDrawing.mark) {
              drawGhost(afterDrawing, 'after', onionAlpha(after));
            }
          }
        }
      }
    }

    for (var i = state.layers.length - 1; i >= 0; i--) {
      var layer = state.layers[i];
      if (!layer.visible) continue;
      var active = getActiveDrawing(layer, state.currentFrame);
      if (active && active.drawing.image) {
        var blend = layer.blend || 'normal';
        var compositeOperation = blend === 'multiply' ? 'multiply' :
          (blend === 'screen' ? 'screen' : (blend === 'add' ? 'lighter' : 'source-over'));
        ctx.save();
        ctx.globalAlpha = clamp((layer.opacity === undefined ? 100 : layer.opacity) / 100, 0, 1);
        ctx.globalCompositeOperation = compositeOperation;
        drawImageFit(ctx, layer.hideLines ? linesHiddenImage(active.drawing) : active.drawing.image,
          canvas.width, canvas.height);
        ctx.restore();
      }
    }

    if (!state.playing) {
      var helperLayer = getSelectedLayer();
      if (helperLayer) {
        var helperActive = getActiveDrawing(helperLayer, state.currentFrame);
        drawBarrierHelpers(ctx, helperActive ? helperActive.drawing : getSelectedDrawing());
      }
    }

    var label = 'Frame ' + pad4(state.currentFrame + 1) + ' / ' + pad4(total);
    var drawing = getSelectedDrawing();
    if (drawing && selected) {
      label += '   ' + selected.name + ' / ' + drawing.name + '   ' + drawing.duration + 'f';
    }
    drawGuides(ctx);
    drawSelectionOverlay(ctx);
    updateVertexInfo();
    if (!state.flipView) {
      ctx.save();
      ctx.font = '600 20px "Segoe UI", sans-serif';
      ctx.textBaseline = 'middle';
      var textWidth = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(20, 22, 27, 0.72)';
      ctx.fillRect(18, canvas.height - 50, textWidth + 24, 32);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, 30, canvas.height - 34);
      ctx.restore();
    }
  }

