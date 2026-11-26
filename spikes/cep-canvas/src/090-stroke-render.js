  /* ------------------------------------------------------------ drawing */

  function getPressure(event) {
    if (event.pointerType === 'pen') {
      return Math.max(0.02, Math.min(1, event.pressure || 0));
    }
    return 0.5;
  }

  function getCanvasPoint(event) {
    var rect = els.preview.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      return { x: 0, y: 0, pressure: getPressure(event) };
    }
    var x = (event.clientX - rect.left) * (els.preview.width / rect.width);
    var y = (event.clientY - rect.top) * (els.preview.height / rect.height);
    if (state.flipView) {
      x = els.preview.width - x;
    }
    return {
      x: clamp(x, 0, els.preview.width),
      y: clamp(y, 0, els.preview.height),
      pressure: getPressure(event)
    };
  }

  function stabilizerMode(stroke) {
    return (stroke && stroke._stabilizer) || 'off';
  }

  function beginStabilizer(stroke, point) {
    stroke._stabilizer = state.stabilizer.mode;
    stroke._stabilizerAmount = Math.max(1, Number(state.stabilizer.amount) || 6);
    stroke._stabilizerBuffer = [{ x: point.x, y: point.y, pressure: point.pressure }];
    stroke._stabilizerPoint = { x: point.x, y: point.y, pressure: point.pressure };
  }

  function stabilizePoint(stroke, raw) {
    var mode = stabilizerMode(stroke);
    if (mode === 'off') return raw;

    var amount = Math.max(1, Number(stroke._stabilizerAmount) || 6);
    if (!stroke._stabilizerBuffer) stroke._stabilizerBuffer = [];
    if (!stroke._stabilizerPoint) {
      stroke._stabilizerPoint = { x: raw.x, y: raw.y, pressure: raw.pressure };
    }

    if (mode === 'average') {
      stroke._stabilizerBuffer.push({ x: raw.x, y: raw.y, pressure: raw.pressure });
      while (stroke._stabilizerBuffer.length > amount) {
        stroke._stabilizerBuffer.shift();
      }
      var sx = 0;
      var sy = 0;
      var sp = 0;
      for (var i = 0; i < stroke._stabilizerBuffer.length; i++) {
        sx += stroke._stabilizerBuffer[i].x;
        sy += stroke._stabilizerBuffer[i].y;
        sp += stroke._stabilizerBuffer[i].pressure;
      }
      var count = stroke._stabilizerBuffer.length;
      var average = { x: sx / count, y: sy / count, pressure: sp / count };
      stroke._stabilizerPoint = average;
      return average;
    }

    // Pulled String: o ponto desenhado segue a uma distância fixa do cursor.
    var dx = raw.x - stroke._stabilizerPoint.x;
    var dy = raw.y - stroke._stabilizerPoint.y;
    var distance = Math.sqrt(dx * dx + dy * dy);
    if (distance > amount) {
      var t = (distance - amount) / distance;
      stroke._stabilizerPoint = {
        x: stroke._stabilizerPoint.x + dx * t,
        y: stroke._stabilizerPoint.y + dy * t,
        pressure: raw.pressure
      };
    }
    return {
      x: stroke._stabilizerPoint.x,
      y: stroke._stabilizerPoint.y,
      pressure: raw.pressure
    };
  }

  function finishStabilized(stroke, ctx, event) {
    if (!stroke || stroke._straight || stabilizerMode(stroke) === 'off') return;
    if (!stroke.points.length) return;
    var raw = getCanvasPoint(event);
    var last = stroke.points[stroke.points.length - 1];
    var dx = raw.x - last.x;
    var dy = raw.y - last.y;
    if (dx * dx + dy * dy < 4) return;
    drawStrokeSegment(ctx, stroke, last, raw);
    stroke.points.push(raw);
  }

  function straightEndpoint(stroke, event) {
    var start = stroke.points[0];
    var raw = getCanvasPoint(event);
    var x = raw.x;
    var y = raw.y;

    if (event.altKey) {
      // Shift+Alt: trava em horizontal ou vertical.
      if (Math.abs(x - start.x) >= Math.abs(y - start.y)) {
        y = start.y;
      } else {
        x = start.x;
      }
    } else if (stroke._angleLock != null) {
      var angle = stroke._angleLock;
      var dx = x - start.x;
      var dy = y - start.y;
      var length = dx * Math.cos(angle) + dy * Math.sin(angle);
      if (length < 0) length = 0;
      x = start.x + Math.cos(angle) * length;
      y = start.y + Math.sin(angle) * length;
    }

    return { x: x, y: y, pressure: raw.pressure };
  }

  function ensureDrawingCanvas(drawing) {
    if (drawing.canvas) return drawing.canvas;

    var canvas = document.createElement('canvas');
    canvas.width = state.width;
    canvas.height = state.height;
    var ctx = canvas.getContext('2d');

    if (!drawing.baseImage && drawing.image) {
      drawing.baseImage = drawing.image;
    }
    if (!drawing.originalPath) drawing.originalPath = drawing.path || null;
    if (!drawing.originalUrl) drawing.originalUrl = drawing.url || null;

    if (drawing.baseImage) {
      drawImageFit(ctx, drawing.baseImage, canvas.width, canvas.height);
    }

    if (drawing.strokes && drawing.strokes.length) {
      for (var i = 0; i < drawing.strokes.length; i++) {
        drawStrokePath(ctx, drawing.strokes[i]);
      }
      drawing.image = canvas;
    }

    drawing.canvas = canvas;
    return canvas;
  }

  function drawStrokeDot(ctx, stroke, point) {
    var width = pointWidth(stroke, point);
    ctx.save();
    ctx.globalAlpha = stroke.opacity;
    ctx.globalCompositeOperation = stroke.tool === 'eraser' ? 'destination-out' : 'source-over';
    ctx.fillStyle = stroke.color;
    ctx.beginPath();
    ctx.arc(point.x, point.y, width / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawStrokeSegmentRound(ctx, stroke, from, to) {
    var width = Math.max(1, (pointWidth(stroke, from) + pointWidth(stroke, to)) / 2);
    ctx.save();
    ctx.globalAlpha = stroke.opacity;
    ctx.globalCompositeOperation = stroke.tool === 'eraser' ? 'destination-out' : 'source-over';
    ctx.strokeStyle = stroke.color;
    ctx.fillStyle = stroke.color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(to.x, to.y, width / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawStrokeSegment(ctx, stroke, from, to) {
    if (stroke.engine === 'vector') {
      drawVectorSegment(ctx, stroke, from, to);
      return;
    }
    if (stroke.brushId && stroke.brushId !== 'round') {
      drawTipSegment(ctx, stroke, from, to);
      return;
    }
    drawStrokeSegmentRound(ctx, stroke, from, to);
  }

  function flattenStrokePoints(stroke) {
    var points = stroke.points || [];
    if (points.length < 2) return points;

    var hasHandles = false;
    for (var i = 0; i < points.length; i++) {
      if (points[i].in || points[i].out) {
        hasHandles = true;
        break;
      }
    }
    if (!hasHandles) return points;

    var result = [];
    var steps = 12;

    for (var segment = 0; segment < points.length - 1; segment++) {
      var a = points[segment];
      var b = points[segment + 1];
      result.push(a);

      if (!a.out && !b.in) continue;

      var c1 = {
        x: a.x + (a.out ? a.out.x : 0),
        y: a.y + (a.out ? a.out.y : 0)
      };
      var c2 = {
        x: b.x + (b.in ? b.in.x : 0),
        y: b.y + (b.in ? b.in.y : 0)
      };

      for (var step = 1; step < steps; step++) {
        var t = step / steps;
        var mt = 1 - t;
        var sample = {
          x: mt * mt * mt * a.x + 3 * mt * mt * t * c1.x + 3 * mt * t * t * c2.x + t * t * t * b.x,
          y: mt * mt * mt * a.y + 3 * mt * mt * t * c1.y + 3 * mt * t * t * c2.y + t * t * t * b.y,
          pressure: a.pressure + (b.pressure - a.pressure) * t
        };
        if (a.width || b.width) {
          sample.width = pointWidth(stroke, a) * mt + pointWidth(stroke, b) * t;
        }
        result.push(sample);
      }
    }

    result.push(points[points.length - 1]);
    return result;
  }

  function drawRasterPatch(ctx, stroke) {
    if (!stroke.bounds) {
      floodFill(ctx, stroke);
      return;
    }

    var patchCanvas = stroke.patchCanvas;
    var image = (patchCanvas &&
      (patchCanvas instanceof HTMLCanvasElement || patchCanvas instanceof HTMLImageElement))
      ? patchCanvas
      : (stroke.patchUrl && patchImageCache[stroke.patchUrl]);
    if (!image) {
      if (!stroke.patchUrl) floodFill(ctx, stroke);
      return;
    }

    var bounds = stroke.bounds;
    var centerX = bounds.x + bounds.w / 2;
    var centerY = bounds.y + bounds.h / 2;

    ctx.save();
    ctx.globalAlpha = Number(stroke.opacity) || 1;
    ctx.globalCompositeOperation = stroke.mode === 'unpaint' ? 'destination-out' : 'source-over';
    ctx.translate(centerX, centerY);
    ctx.rotate(((Number(stroke.rotation) || 0) * Math.PI) / 180);
    ctx.drawImage(image, -bounds.w / 2, -bounds.h / 2, bounds.w, bounds.h);
    ctx.restore();
  }

  function barrierStrokes(drawing) {
    var list = [];
    if (!drawing || !drawing.strokes) return list;
    for (var i = 0; i < drawing.strokes.length; i++) {
      var stroke = drawing.strokes[i];
      if (stroke && (stroke.tool === 'gap' || stroke.tool === 'stroke')) list.push(stroke);
    }
    return list;
  }

  function drawBarrierStroke(ctx, stroke) {
    var points = flattenStrokePoints(stroke);
    if (!points.length) return;

    var width = Math.max(1, Number(stroke.size) || 2);
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = '#000000';
    ctx.fillStyle = '#000000';
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (points.length === 1) {
      ctx.beginPath();
      ctx.arc(points[0].x, points[0].y, width / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (var i = 1; i < points.length; i++) {
        ctx.lineTo(points[i].x, points[i].y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawStrokePath(ctx, stroke) {
    if (!stroke.points || !stroke.points.length) return;

    if (stroke.tool === 'gap' || stroke.tool === 'stroke') return;

    if (stroke.tool === 'paint' && stroke.action === 'fill') {
      if (stroke.patchUrl || stroke.patchCanvas) {
        drawRasterPatch(ctx, stroke);
      } else {
        floodFill(ctx, stroke);
      }
      return;
    }

    if (stroke.tool === 'shape') {
      drawShapeStroke(ctx, stroke);
      return;
    }

    if (stroke.tool === 'polyline') {
      drawPolylineStroke(ctx, stroke);
      return;
    }

    if (stroke.tool === 'text') {
      drawTextStroke(ctx, stroke);
      return;
    }

    stroke._tipCarry = 0;
    var flat = flattenStrokePoints(stroke);

    if (flat.length === 1) {
      if (stroke.engine !== 'vector' && stroke.brushId && stroke.brushId !== 'round') {
        drawTipStamp(ctx, stroke, flat[0]);
      } else {
        drawStrokeDot(ctx, stroke, flat[0]);
      }
    } else {
      if (stroke.engine !== 'vector' && stroke.brushId && stroke.brushId !== 'round') {
        drawTipStamp(ctx, stroke, flat[0]);
      } else {
        drawStrokeDot(ctx, stroke, flat[0]);
      }
      for (var i = 1; i < flat.length; i++) {
        drawStrokeSegment(ctx, stroke, flat[i - 1], flat[i]);
      }
    }

    stroke._tipCarry = 0;
  }

  function redrawDrawing(drawing) {
    var canvas = ensureDrawingCanvas(drawing);
    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (drawing.baseImage) {
      drawImageFit(ctx, drawing.baseImage, canvas.width, canvas.height);
    }
    for (var i = 0; i < drawing.strokes.length; i++) {
      drawStrokePath(ctx, drawing.strokes[i]);
    }

    if (drawing.strokes.length > 0 || drawing.baseImage) {
      drawing.image = canvas;
    } else {
      drawing.image = null;
    }
  }

  function getEditableDrawing() {
    var layer = getSelectedLayer();
    var drawing = getSelectedDrawing();
    if (!layer || !drawing) {
      log('Selecione um desenho na timeline antes de desenhar.', 'err');
      return null;
    }
    if (layer.locked) {
      log('A camada "' + layer.name + '" está travada.', 'err');
      return null;
    }

    var active = getActiveDrawing(layer, state.currentFrame);
    if (!active || active.drawing !== drawing) {
      state.currentFrame = drawingStartFrame(layer, state.selectedDrawingIndex);
      renderAll();
    }

    ensureDrawingCanvas(drawing);
    return { layer: layer, drawing: drawing };
  }

