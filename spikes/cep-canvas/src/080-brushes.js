  /* ------------------------------------------------------------ brushes */

  function loadImageElement(src) {
    return new Promise(function (resolve, reject) {
      var image = new Image();
      image.onload = function () { resolve(image); };
      image.onerror = function () { reject(new Error('tip PNG inválida')); };
      image.src = src;
    });
  }

  function installAbrLibrary(result) {
    var source = (result && result.brushes) || [];
    if (!source.length) {
      log('O ABR não contém pontas sampled compatíveis.', 'err');
      return Promise.resolve(0);
    }

    var loaded = [];
    var jobs = source.map(function (brush) {
      return loadImageElement(brush.dataUrl).then(function (image) {
        brush.image = image;
        loaded.push(brush);
      }).catch(function () {
        log('Ponta ignorada: ' + brush.name + ' (imagem inválida).', 'err');
      });
    });

    return Promise.all(jobs).then(function () {
      loaded.sort(function (a, b) { return a.index - b.index; });
      state.brushLibrary = {
        fileName: (result && result.fileName) || '',
        brushes: loaded,
        total: (result && result.total) || loaded.length
      };

      if (els.brushFileName) {
        els.brushFileName.textContent = state.brushLibrary.fileName +
          ' · ' + loaded.length + ' brushes';
      }
      renderBrushGrid(els.brushFilter ? els.brushFilter.value : '');
      log('ABR importado: ' + state.brushLibrary.fileName + ' — ' +
        loaded.length + ' pontas (v' + ((result && result.version) || '?') + ').', 'ok');
      return loaded.length;
    });
  }

  function openBrushes() {
    var ipc = getIpcRenderer();
    if (!ipc) {
      log('Importar ABR requer o companion app (Electron).', 'err');
      return Promise.resolve(0);
    }

    return ipc.invoke('abr:open').then(function (result) {
      if (!result || result.canceled) return 0;
      return installAbrLibrary(result);
    }).catch(function (err) {
      log('Falha ao importar ABR: ' + err.message, 'err');
      return 0;
    });
  }

  function loadAbrFromPath(filePath) {
    var ipc = getIpcRenderer();
    if (!ipc) return Promise.reject(new Error('Electron IPC indisponível.'));

    return ipc.invoke('abr:parse-path', filePath).then(function (result) {
      return installAbrLibrary(result);
    });
  }

  function renderBrushGrid(filter) {
    if (!els.brushGrid) return;

    var term = String(filter || '').trim().toLowerCase();
    els.brushGrid.innerHTML = '';

    var items = [{
      id: 'round',
      name: 'Round Brush',
      spacing: 25,
      width: 0,
      height: 0
    }].concat(state.brushLibrary.brushes);

    var shown = 0;
    items.forEach(function (brush) {
      if (term && brush.name.toLowerCase().indexOf(term) < 0) return;

      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'brush-card' + (state.currentBrush.id === brush.id ? ' active' : '');

      var thumb = document.createElement('div');
      thumb.className = 'brush-thumb' + (brush.id === 'round' ? ' round' : '');
      if (brush.id !== 'round' && brush.dataUrl) {
        var image = document.createElement('img');
        image.src = brush.dataUrl;
        image.alt = '';
        thumb.appendChild(image);
      }

      var name = document.createElement('div');
      name.className = 'brush-card-name';
      name.textContent = brush.name;

      var meta = document.createElement('div');
      meta.className = 'brush-card-meta';
      meta.textContent = brush.id === 'round'
        ? 'Pixel / Vector'
        : brush.width + '×' + brush.height + ' · spacing ' + brush.spacing + '%';

      card.appendChild(thumb);
      card.appendChild(name);
      card.appendChild(meta);
      card.addEventListener('click', function () { selectBrush(brush.id); });
      els.brushGrid.appendChild(card);
      shown++;
    });

    if (!shown) {
      var empty = document.createElement('div');
      empty.className = 'muted';
      empty.textContent = 'Nenhum brush encontrado.';
      els.brushGrid.appendChild(empty);
    }
  }

  function selectBrush(id, silent) {
    var brush = null;

    if (!id || id === 'round') {
      brush = {
        id: 'round',
        name: 'Round Brush',
        tip: null,
        spacing: 25,
        angle: 0,
        roundness: 100
      };
    } else {
      for (var i = 0; i < state.brushLibrary.brushes.length; i++) {
        if (state.brushLibrary.brushes[i].id === id) {
          brush = state.brushLibrary.brushes[i];
          break;
        }
      }
    }
    if (!brush) return;

    state.currentBrush = brush;

    if (brush.id !== 'round' && brush.diameter) {
      var size = clamp(Math.round(brush.diameter), 1, 120);
      els.brushSize.value = String(size);
    }

    renderBrushGrid(els.brushFilter ? els.brushFilter.value : '');
    updateBrushUi();

    if (!silent) {
      log('Brush: ' + brush.name + '.', 'ok');
      if (state.brushEngine === 'vector' && brush.id !== 'round') {
        log('Engine Vector usa traço redondo; a ponta ABR será usada no Pixel.', 'accent');
      }
    }
  }

  function setBrushEngine(engine, silent) {
    if (engine !== 'pixel' && engine !== 'vector') return;
    state.brushEngine = engine;

    var buttons = document.querySelectorAll('[data-engine]');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].classList.toggle('active', buttons[i].dataset.engine === engine);
    }

    updateBrushUi();
    try { localStorage.setItem('ad.brushEngine', engine); } catch (err) { /* ignore */ }
    if (!silent) {
      log('Brush engine: ' + (engine === 'pixel' ? 'Pixel' : 'Vector') + '.');
    }
  }

  function updateBrushUi() {
    var brush = state.currentBrush || { name: 'Round Brush', id: 'round' };
    var size = els.brushSize ? Number(els.brushSize.value) || 12 : 12;
    var isTip = brush.id && brush.id !== 'round';

    if (els.brushPicker) {
      els.brushPicker.textContent = brush.name || 'Round Brush';
      els.brushPicker.title = 'Brush Library — ' + (brush.name || 'Round Brush');
    }
    if (els.brushSizeOut) {
      els.brushSizeOut.textContent = size + ' px';
    }
    if (els.brushNote) {
      if (state.brushEngine === 'vector') {
        els.brushNote.textContent = 'Vector engine · smooth tapered stroke';
      } else if (isTip) {
        els.brushNote.textContent = brush.name + ' · spacing ' + (brush.spacing || 25) + '%';
      } else {
        els.brushNote.textContent = 'Round brush · pressure via Pointer Events';
      }
    }
    if (els.brushEngineNote) {
      els.brushEngineNote.textContent = state.brushEngine === 'vector'
        ? 'Vector: traço suave; pontas ABR ficam para o Pixel.'
        : 'Pixel: usa a ponta do ABR e pressão.';
    }
  }

  function persistStabilizer() {
    try {
      localStorage.setItem('ad.stabilizer', JSON.stringify(state.stabilizer));
    } catch (err) { /* ignore */ }
  }

  function setStabilizer(mode, amount, silent) {
    if (mode !== 'off' && mode !== 'average' && mode !== 'pulled') return;
    state.stabilizer.mode = mode;
    if (amount != null) {
      state.stabilizer.amount = clamp(Number(amount) || 6, 1, 24);
    }
    persistStabilizer();
    updateStabilizerUi();
    if (!silent) {
      var label = mode === 'off'
        ? 'Off'
        : (mode === 'average' ? 'Average' : 'Pulled String') + ' (' + state.stabilizer.amount + ')';
      log('Stabilizer: ' + label + '.', 'accent');
    }
  }

  function updateStabilizerUi() {
    if (els.brushStabilizer) {
      els.brushStabilizer.value = state.stabilizer.mode;
    }
    if (els.brushStabilizerAmount) {
      els.brushStabilizerAmount.value = String(state.stabilizer.amount);
      els.brushStabilizerAmount.disabled = state.stabilizer.mode === 'off';
    }
    if (els.brushStabilizerOut) {
      els.brushStabilizerOut.textContent = state.stabilizer.mode === 'off'
        ? '—'
        : String(state.stabilizer.amount);
    }
  }

  function getBrushTip(id) {
    if (!id || id === 'round') return null;
    for (var i = 0; i < state.brushLibrary.brushes.length; i++) {
      if (state.brushLibrary.brushes[i].id === id) {
        return state.brushLibrary.brushes[i];
      }
    }
    return null;
  }

  function hexToRgb(hex) {
    var value = String(hex || '#000000').replace('#', '');
    if (value.length === 3) {
      value = value[0] + value[0] + value[1] + value[1] + value[2] + value[2];
    }
    return {
      r: parseInt(value.slice(0, 2), 16) || 0,
      g: parseInt(value.slice(2, 4), 16) || 0,
      b: parseInt(value.slice(4, 6), 16) || 0
    };
  }

  function getTintedTip(tip, color) {
    var key = tip.id + '|' + (color || '#000000');
    if (tipTintCache[key]) return tipTintCache[key];

    var canvas = document.createElement('canvas');
    canvas.width = tip.image.width;
    canvas.height = tip.image.height;
    var ctx = canvas.getContext('2d');
    ctx.drawImage(tip.image, 0, 0);

    var imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    var data = imageData.data;
    var rgb = hexToRgb(color);

    for (var i = 0; i < data.length; i += 4) {
      var luminance = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
      var alpha = luminance * (data[i + 3] / 255);
      data[i] = rgb.r;
      data[i + 1] = rgb.g;
      data[i + 2] = rgb.b;
      data[i + 3] = alpha;
    }

    ctx.putImageData(imageData, 0, 0);
    tipTintCache[key] = canvas;
    return canvas;
  }

  function pointWidth(stroke, point) {
    if (point && Number(point.width) > 0) return Number(point.width);
    var pressure = point && isFinite(point.pressure) ? point.pressure : 0.5;
    return Math.max(1, (Number(stroke.size) || 12) * (0.2 + 0.8 * clamp(pressure, 0.02, 1)));
  }

  function drawTipStamp(ctx, stroke, point, pressure) {
    var tip = getBrushTip(stroke.brushId);
    if (!tip || !tip.image) {
      drawStrokeDot(ctx, stroke, point);
      return;
    }

    var p = pressure === undefined ? point.pressure : pressure;
    var width = pressure === undefined
      ? pointWidth(stroke, point)
      : Math.max(1, stroke.size * (0.2 + 0.8 * p));
    var scale = width / Math.max(tip.width, tip.height);
    var drawWidth = tip.width * scale;
    var drawHeight = tip.height * scale * (clamp(stroke.roundness || 100, 1, 100) / 100);
    var tinted = getTintedTip(tip, stroke.tool === 'eraser' ? '#000000' : stroke.color);

    ctx.save();
    ctx.globalAlpha = stroke.opacity;
    ctx.globalCompositeOperation = stroke.tool === 'eraser' ? 'destination-out' : 'source-over';
    ctx.translate(point.x, point.y);
    ctx.rotate(((stroke.tipAngle || 0) * Math.PI) / 180);
    ctx.drawImage(tinted, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
    ctx.restore();
  }

  function interpolatePoint(from, to, t) {
    return {
      x: from.x + (to.x - from.x) * t,
      y: from.y + (to.y - from.y) * t,
      pressure: from.pressure + (to.pressure - from.pressure) * t
    };
  }

  function drawTipSegment(ctx, stroke, from, to) {
    var tip = getBrushTip(stroke.brushId);
    if (!tip) {
      drawStrokeSegmentRound(ctx, stroke, from, to);
      return;
    }

    var dx = to.x - from.x;
    var dy = to.y - from.y;
    var distance = Math.sqrt(dx * dx + dy * dy);
    if (distance < 0.01) return;

    var w1 = pointWidth(stroke, from);
    var w2 = pointWidth(stroke, to);
    var size = Math.max(1, (w1 + w2) / 2);
    var spacing = Math.max(1, Number(stroke.spacing) || 25);
    var step = Math.max(1, size * spacing / 100);
    var carry = stroke._tipCarry || 0;
    var travelled = 0;
    var stamps = 0;

    while (carry + (distance - travelled) >= step && stamps < 600) {
      var advance = step - carry;
      travelled += advance;
      var stampT = travelled / distance;
      var stampPoint = interpolatePoint(from, to, stampT);
      stampPoint.width = w1 + (w2 - w1) * stampT;
      drawTipStamp(ctx, stroke, stampPoint);
      carry = 0;
      stamps++;
    }

    stroke._tipCarry = carry + (distance - travelled);
    if (stroke._tipCarry > step) stroke._tipCarry = 0;
  }

  function drawVectorSegment(ctx, stroke, from, to) {
    var dx = to.x - from.x;
    var dy = to.y - from.y;
    var length = Math.sqrt(dx * dx + dy * dy);
    if (length < 0.01) {
      drawStrokeDot(ctx, stroke, to);
      return;
    }

    var w1 = pointWidth(stroke, from);
    var w2 = pointWidth(stroke, to);
    var nx = -dy / length;
    var ny = dx / length;

    ctx.save();
    ctx.globalAlpha = stroke.opacity;
    ctx.globalCompositeOperation = stroke.tool === 'eraser' ? 'destination-out' : 'source-over';
    ctx.fillStyle = stroke.color;
    ctx.beginPath();
    ctx.moveTo(from.x + nx * w1 / 2, from.y + ny * w1 / 2);
    ctx.lineTo(to.x + nx * w2 / 2, to.y + ny * w2 / 2);
    ctx.lineTo(to.x - nx * w2 / 2, to.y - ny * w2 / 2);
    ctx.lineTo(from.x - nx * w1 / 2, from.y - ny * w1 / 2);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(to.x, to.y, w2 / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function openBrushDialog() {
    renderBrushGrid(els.brushFilter ? els.brushFilter.value : '');
    var dialog = document.getElementById('brush-dialog');
    if (dialog && typeof dialog.showModal === 'function') {
      dialog.showModal();
    }
  }

  function closeBrushDialog() {
    var dialog = document.getElementById('brush-dialog');
    if (dialog && dialog.open) dialog.close();
  }

