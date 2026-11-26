  function rgbToHex(r, g, b) {
    function part(value) {
      var hex = Math.max(0, Math.min(255, Math.round(value))).toString(16);
      return hex.length < 2 ? '0' + hex : hex;
    }
    return '#' + part(r) + part(g) + part(b);
  }

  function floodFill(ctx, action, drawing) {
    var canvas = ctx.canvas;
    var width = canvas.width;
    var height = canvas.height;
    var seedX = Math.floor(action.points[0].x);
    var seedY = Math.floor(action.points[0].y);
    if (seedX < 0 || seedY < 0 || seedX >= width || seedY >= height) return false;

    var barrierList = barrierStrokes(drawing);
    var imageData;
    if (barrierList.length) {
      var barrierCanvas = document.createElement('canvas');
      barrierCanvas.width = width;
      barrierCanvas.height = height;
      var barrierCtx = barrierCanvas.getContext('2d');
      barrierCtx.drawImage(canvas, 0, 0);
      for (var bi = 0; bi < barrierList.length; bi++) {
        drawBarrierStroke(barrierCtx, barrierList[bi]);
      }
      imageData = barrierCtx.getImageData(0, 0, width, height);
    } else {
      imageData = ctx.getImageData(0, 0, width, height);
    }
    var data = imageData.data;
    var seedIndex = (seedY * width + seedX) * 4;
    var targetR = data[seedIndex];
    var targetG = data[seedIndex + 1];
    var targetB = data[seedIndex + 2];
    var targetA = data[seedIndex + 3];
    var targetOpaque = targetA >= 8;
    var tolerance = Math.max(0, Number(action.tolerance) || 0) * 3;
    var gap = Math.max(0, Math.min(3, Number(action.gapClose) || 0));

    var barrier = new Uint8Array(width * height);
    for (var y = 0; y < height; y++) {
      var row = y * width;
      for (var x = 0; x < width; x++) {
        var p = row + x;
        var i = p * 4;
        var alpha = data[i + 3];

        if (alpha < 8) {
          if (targetOpaque) barrier[p] = 1;
          continue;
        }
        if (!targetOpaque) {
          barrier[p] = 1;
          continue;
        }

        var diff = Math.abs(data[i] - targetR) +
          Math.abs(data[i + 1] - targetG) +
          Math.abs(data[i + 2] - targetB);
        if (alpha < 200 || diff > tolerance) barrier[p] = 1;
      }
    }

    if (gap > 0) {
      var source = barrier.slice();
      for (var gy = 0; gy < height; gy++) {
        var grow = gy * width;
        for (var gx = 0; gx < width; gx++) {
          if (!source[grow + gx]) continue;
          for (var oy = -gap; oy <= gap; oy++) {
            var ny = gy + oy;
            if (ny < 0 || ny >= height) continue;
            for (var ox = -gap; ox <= gap; ox++) {
              var nx = gx + ox;
              if (nx >= 0 && nx < width) barrier[ny * width + nx] = 1;
            }
          }
        }
      }
    }

    if (barrier[seedY * width + seedX]) return false;

    var erase = action.mode === 'unpaint';
    if (erase && !targetOpaque) return false;

    var color = hexToRgb(action.color || state.currentColor);
    var visited = new Uint8Array(width * height);
    var stack = [[seedX, seedY]];
    var filled = 0;
    var minX = width;
    var minY = height;
    var maxX = -1;
    var maxY = -1;

    while (stack.length) {
      var seed = stack.pop();
      var sx = seed[0];
      var sy = seed[1];
      var srow = sy * width;
      if (visited[srow + sx] || barrier[srow + sx]) continue;

      var left = sx;
      while (left > 0 && !visited[srow + left - 1] && !barrier[srow + left - 1]) left--;
      var right = sx;
      while (right < width - 1 && !visited[srow + right + 1] && !barrier[srow + right + 1]) right++;

      for (var fillX = left; fillX <= right; fillX++) {
        var fp = srow + fillX;
        visited[fp] = 1;
        var fi = fp * 4;
        if (erase) {
          data[fi] = 0;
          data[fi + 1] = 0;
          data[fi + 2] = 0;
          data[fi + 3] = 0;
        } else {
          data[fi] = color.r;
          data[fi + 1] = color.g;
          data[fi + 2] = color.b;
          data[fi + 3] = 255;
        }
        filled++;
        if (fillX < minX) minX = fillX;
        if (fillX > maxX) maxX = fillX;
        if (sy < minY) minY = sy;
        if (sy > maxY) maxY = sy;
      }

      for (var side = -1; side <= 1; side += 2) {
        var nextY = sy + side;
        if (nextY < 0 || nextY >= height) continue;
        var nextRow = nextY * width;
        var inSpan = false;
        for (var scanX = left; scanX <= right; scanX++) {
          var ok = !visited[nextRow + scanX] && !barrier[nextRow + scanX];
          if (ok && !inSpan) {
            stack.push([scanX, nextY]);
            inSpan = true;
          } else if (!ok) {
            inSpan = false;
          }
        }
      }
    }

    if (!filled) return false;
    action.bounds = {
      x: minX,
      y: minY,
      w: maxX - minX + 1,
      h: maxY - minY + 1
    };

    var patchCanvas = document.createElement('canvas');
    patchCanvas.width = action.bounds.w;
    patchCanvas.height = action.bounds.h;
    var patchCtx = patchCanvas.getContext('2d');
    var patchData = patchCtx.createImageData(patchCanvas.width, patchCanvas.height);
    for (var py = minY; py <= maxY; py++) {
      for (var px = minX; px <= maxX; px++) {
        if (!visited[py * width + px]) continue;
        var patchIndex = ((py - minY) * patchCanvas.width + (px - minX)) * 4;
        patchData.data[patchIndex] = erase ? 0 : color.r;
        patchData.data[patchIndex + 1] = erase ? 0 : color.g;
        patchData.data[patchIndex + 2] = erase ? 0 : color.b;
        patchData.data[patchIndex + 3] = 255;
      }
    }
    patchCtx.putImageData(patchData, 0, 0);
    action.patchCanvas = patchCanvas;
    action.patchUrl = patchCanvas.toDataURL('image/png');
    patchImageCache[action.patchUrl] = patchCanvas;

    ctx.putImageData(imageData, 0, 0);
    return true;
  }

  function paintAt(event) {
    var target = getEditableDrawing();
    if (!target) return;

    var point = getCanvasPoint(event);
    if (state.paintMode === 'ink') {
      var inked = applyInk(target.drawing, point, state.currentColor);
      if (!inked) {
        log('Ink: clique sobre uma linha desenhada.', 'err');
        event.preventDefault();
        return;
      }
      commitHistory(target.drawing);
      redrawDrawing(target.drawing);
      persistDrawing(target.drawing);
      renderTimelineViews();
      drawPreview();
      log('Ink: ' + inked + ' traço(s) recolorido(s) para ' + state.currentColor + '.', 'ok');
      event.preventDefault();
      return;
    }
    if (state.paintMode === 'unpainted' && findPaintAt(target.drawing, point) >= 0) {
      log('Paint Unpainted: área já preenchida.', 'accent');
      event.preventDefault();
      return;
    }
    var action = {
      tool: 'paint',
      action: 'fill',
      engine: 'pixel',
      color: state.currentColor,
      size: 1,
      opacity: 1,
      brushId: 'round',
      spacing: 25,
      tipAngle: 0,
      roundness: 100,
      tolerance: clamp(Number(els.paintTolerance.value) || 0, 0, 128),
      gapClose: clamp(Number(els.paintGap.value) || 0, 0, 3),
      points: [point]
    };
    if (state.paintMode === 'unpaint') {
      action.mode = 'unpaint';
    }

    var ctx = target.drawing.canvas.getContext('2d');
    if (!floodFill(ctx, action, target.drawing)) {
      log(state.paintMode === 'unpaint'
        ? 'Unpaint: clique numa área preenchida.'
        : 'Paint: clique dentro de uma zona fechada.', 'err');
      return;
    }

    target.drawing.strokes.push(action);
    commitHistory(target.drawing);
    target.drawing.image = target.drawing.canvas;
    persistDrawing(target.drawing);
    renderTimelineViews();
    drawPreview();
    if (state.paintMode === 'unpaint') {
      log('Unpaint: região apagada.', 'ok');
    } else {
      log('Paint: zona preenchida com ' + action.color + '.', 'ok');
    }
    event.preventDefault();
  }

  function sampleColorAt(event) {
    var target = getEditableDrawing();
    if (!target) return;

    var point = getCanvasPoint(event);
    var x = clamp(Math.floor(point.x), 0, target.drawing.canvas.width - 1);
    var y = clamp(Math.floor(point.y), 0, target.drawing.canvas.height - 1);
    var data = target.drawing.canvas.getContext('2d').getImageData(x, y, 1, 1).data;

    if (data[3] < 8) {
      log('Eyedropper: pixel transparente.', 'err');
      return;
    }

    var hex = rgbToHex(data[0], data[1], data[2]);
    setCurrentColor(hex);
    log('Eyedropper: ' + hex + '.', 'ok');
    event.preventDefault();
  }

