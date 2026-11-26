  /* ------------------------------------------------------------ render */

  function renderAll() {
    renderLayerList();
    renderTimelineHeader();
    renderTimelineViews();
    renderProperties();
    renderLightTableUi();
    updateLabels();
    drawPreview();
  }

  function renderLayerList() {
    els.layerRows.innerHTML = '';

    state.layers.forEach(function (layer) {
      var row = document.createElement('div');
      row.className = 'layer-row' + (layer.id === state.selectedLayerId ? ' active' : '') +
        (layer.visible ? '' : ' hidden-layer');
      row.dataset.layerId = layer.id;
      row.title = layer.name + ' — ' + layer.drawings.length + ' drawings';

      var color = document.createElement('span');
      color.className = 'layer-color';
      color.style.background = layer.color;

      var eye = document.createElement('button');
      eye.type = 'button';
      eye.className = 'layer-eye' + (layer.visible ? '' : ' off');
      eye.textContent = layer.visible ? '◉' : '○';
      eye.title = layer.visible ? 'Hide layer' : 'Show layer';
      eye.addEventListener('click', function (event) {
        event.stopPropagation();
        toggleLayerVisible(layer.id);
      });

      var lock = document.createElement('button');
      lock.type = 'button';
      lock.className = 'layer-lock' + (layer.locked ? ' on' : '');
      lock.textContent = layer.locked ? '🔒' : '🔓';
      lock.title = layer.locked ? 'Unlock layer' : 'Lock layer';
      lock.addEventListener('click', function (event) {
        event.stopPropagation();
        toggleLayerLocked(layer.id);
      });

      var lines = document.createElement('button');
      lines.type = 'button';
      lines.className = 'layer-lines' + (layer.hideLines ? ' on' : '');
      lines.textContent = 'L';
      lines.title = layer.hideLines ? 'Show lines' : 'Hide lines (see fills only)';
      lines.addEventListener('click', function (event) {
        event.stopPropagation();
        toggleLayerHideLines(layer.id);
      });

      var name = document.createElement('span');
      name.className = 'layer-name';
      name.textContent = layer.name;

      var count = document.createElement('span');
      count.className = 'layer-count';
      count.textContent = String(layer.drawings.length);

      row.appendChild(color);
      row.appendChild(eye);
      row.appendChild(lock);
      row.appendChild(lines);
      row.appendChild(name);
      row.appendChild(count);
      row.addEventListener('click', function () {
        selectLayer(layer.id);
      });

      els.layerRows.appendChild(row);
    });
  }

  function renderTimelineHeader() {
    var total = sceneDurationFrames();
    var width = Math.max(total * CELL_W, 1);
    els.frameHeader.innerHTML = '';
    els.frameHeader.style.width = width + 'px';

    var step = total <= 30 ? 1 : (total <= 60 ? 5 : 10);
    for (var frame = 0; frame < total; frame++) {
      if (frame % step !== 0) continue;

      var tick = document.createElement('span');
      tick.className = 'frame-tick';
      tick.style.left = (frame * CELL_W) + 'px';
      els.frameHeader.appendChild(tick);

      var number = document.createElement('span');
      number.className = 'frame-num' + (frame === state.currentFrame ? ' current' : '');
      number.textContent = String(frame + 1);
      number.style.left = ((frame * CELL_W) + CELL_W / 2) + 'px';
      els.frameHeader.appendChild(number);
    }

    var last = total - 1;
    if (last > 0 && last % step !== 0) {
      var lastTick = document.createElement('span');
      lastTick.className = 'frame-tick';
      lastTick.style.left = (last * CELL_W) + 'px';
      els.frameHeader.appendChild(lastTick);

      var lastNumber = document.createElement('span');
      lastNumber.className = 'frame-num' + (last === state.currentFrame ? ' current' : '');
      lastNumber.textContent = String(last + 1);
      lastNumber.style.left = ((last * CELL_W) + CELL_W / 2) + 'px';
      els.frameHeader.appendChild(lastNumber);
    }
  }

  function renderTimelineGrid() {
    var total = sceneDurationFrames();
    var width = Math.max(total * CELL_W, 1);

    els.frameGrid.innerHTML = '';
    els.frameGrid.style.width = width + 'px';
    els.frameGrid.style.height = (Math.max(state.layers.length, 1) * ROW_H) + 'px';

    state.layers.forEach(function (layer) {
      var row = document.createElement('div');
      row.className = 'frame-row' + (layer.id === state.selectedLayerId ? ' active' : '') +
        (layer.visible ? '' : ' hidden-layer');
      row.dataset.layerId = layer.id;
      row.style.width = width + 'px';

      var cursor = 0;
      layer.drawings.forEach(function (drawing, index) {
        var blockWidth = Math.max(8, drawing.duration * CELL_W - 2);
        var thumbSrc = drawing.url;
        if (!thumbSrc && drawing.canvas) {
          thumbSrc = drawing.canvas.toDataURL('image/png');
        }
        var block = document.createElement('div');
        var mark = drawing.mark || '';
        block.className = 'drawing-block' +
          (thumbSrc ? '' : ' blank') +
          (blockWidth < 40 ? ' narrow' : '') +
          (mark ? ' mark-' + mark : '') +
          (layer.id === state.selectedLayerId && index === state.selectedDrawingIndex ? ' active' : '');
        block.style.left = (cursor * CELL_W) + 'px';
        block.style.width = blockWidth + 'px';
        block.style.borderColor = layer.color;
        block.title = layer.name + ' · ' + drawing.name + ' · ' + drawing.duration + 'f';

        if (thumbSrc) {
          var img = document.createElement('img');
          img.src = thumbSrc;
          img.alt = drawing.name;
          img.draggable = false;
          block.appendChild(img);
        }

        var name = document.createElement('span');
        name.className = 'drawing-name';
        name.textContent = drawing.name;
        block.appendChild(name);

        var duration = document.createElement('span');
        duration.className = 'drawing-dur';
        duration.textContent = drawing.duration + 'f';
        block.appendChild(duration);

        if (mark) {
          var markBadge = document.createElement('span');
          markBadge.className = 'drawing-mark ' + mark;
          markBadge.textContent = mark === 'key' ? 'K' : (mark === 'breakdown' ? 'B' : 'I');
          markBadge.title = mark;
          block.appendChild(markBadge);
        }

        block.addEventListener('click', function (event) {
          event.stopPropagation();
          if (timelineSuppressClick) {
            timelineSuppressClick = false;
            return;
          }
          selectDrawing(layer.id, index);
        });

        block.addEventListener('pointerdown', function (event) {
          startTimelineReorderDrag(event, layer, index);
        });

        block.addEventListener('dblclick', function (event) {
          event.stopPropagation();
          selectDrawing(layer.id, index);
          if (els.drawingName) {
            els.drawingName.focus();
            els.drawingName.select();
          }
        });

        var resizeHandle = document.createElement('span');
        resizeHandle.className = 'drawing-resize';
        resizeHandle.title = 'Drag to adjust exposure';
        resizeHandle.addEventListener('pointerdown', function (event) {
          startTimelineExposureDrag(event, layer, index);
        });
        block.appendChild(resizeHandle);

        row.appendChild(block);
        cursor += drawing.duration;
      });

      row.addEventListener('click', function (event) {
        var rect = row.getBoundingClientRect();
        var frame = Math.floor((event.clientX - rect.left) / CELL_W);
        setCurrentFrame(frame, { selectLayerId: layer.id });
      });

      els.frameGrid.appendChild(row);
    });

    var playhead = document.createElement('div');
    playhead.className = 'playhead';
    playhead.style.left = (state.currentFrame * CELL_W) + 'px';
    els.frameGrid.appendChild(playhead);
  }

