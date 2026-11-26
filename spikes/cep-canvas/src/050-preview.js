  /* ------------------------------------------------------------ preview */

  function drawImageFit(ctx, img, width, height) {
    if (!img || !img.width || !img.height) return;
    var scale = Math.min(width / img.width, height / img.height);
    var drawW = img.width * scale;
    var drawH = img.height * scale;
    var drawX = (width - drawW) / 2;
    var drawY = (height - drawH) / 2;
    ctx.drawImage(img, drawX, drawY, drawW, drawH);
  }

  function onionAlpha(distance) {
    var base = state.onion.opacity;
    var fade = 1 - (distance - 1) * 0.22;
    return Math.max(0.05, Math.min(1, base * fade));
  }

  function drawGhost(drawing, type, alpha, color) {
    if (!drawing || !drawing.image) return;
    var preview = els.preview;
    if (!ghostCanvas) ghostCanvas = document.createElement('canvas');
    if (ghostCanvas.width !== preview.width || ghostCanvas.height !== preview.height) {
      ghostCanvas.width = preview.width;
      ghostCanvas.height = preview.height;
    }

    var g = ghostCanvas.getContext('2d');
    g.clearRect(0, 0, ghostCanvas.width, ghostCanvas.height);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    drawImageFit(g, drawing.image, ghostCanvas.width, ghostCanvas.height);

    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color || (type === 'before'
      ? (state.onion.beforeColor || '#ff5a5f')
      : (state.onion.afterColor || '#4caf50'));
    g.fillRect(0, 0, ghostCanvas.width, ghostCanvas.height);
    g.globalCompositeOperation = 'source-over';

    var ctx = preview.getContext('2d');
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(ghostCanvas, 0, 0);
    ctx.restore();
  }

  function drawFrameOnion(layer, baseIndex, totalFrames) {
    var before = [];
    var after = [];
    var seenBefore = {};
    var seenAfter = {};

    for (var d = 1; d <= state.onion.before; d++) {
      var sampleBefore = state.currentFrame - d;
      if (sampleBefore < 0) break;
      var ghostBefore = getActiveDrawing(layer, sampleBefore);
      if (!ghostBefore || ghostBefore.index === baseIndex || seenBefore[ghostBefore.index]) continue;
      if (state.onion.markedOnly && !ghostBefore.drawing.mark) continue;
      seenBefore[ghostBefore.index] = true;
      before.push({ drawing: ghostBefore.drawing, distance: d });
    }

    for (var d2 = 1; d2 <= state.onion.after; d2++) {
      var sampleAfter = state.currentFrame + d2;
      if (sampleAfter >= totalFrames) break;
      var ghostAfter = getActiveDrawing(layer, sampleAfter);
      if (!ghostAfter || ghostAfter.index === baseIndex || seenAfter[ghostAfter.index]) continue;
      if (state.onion.markedOnly && !ghostAfter.drawing.mark) continue;
      seenAfter[ghostAfter.index] = true;
      after.push({ drawing: ghostAfter.drawing, distance: d2 });
    }

    before.sort(function (a, b) { return b.distance - a.distance; });
    after.sort(function (a, b) { return b.distance - a.distance; });

    for (var i = 0; i < before.length; i++) {
      drawGhost(before[i].drawing, 'before', onionAlpha(before[i].distance));
    }
    for (var j = 0; j < after.length; j++) {
      drawGhost(after[j].drawing, 'after', onionAlpha(after[j].distance));
    }
  }

