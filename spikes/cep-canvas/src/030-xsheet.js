  /* ------------------------------------------------------------- xsheet */

  function renderTimelineViews() {
    if (state.timelineView === 'xsheet') {
      renderXsheet();
    } else {
      renderTimelineGrid();
    }
  }

  function applyTimelineView() {
    var xsheet = state.timelineView === 'xsheet';
    if (els.timelineBody) els.timelineBody.hidden = xsheet;
    if (els.xsheetArea) els.xsheetArea.hidden = !xsheet;
    if (els.viewTimeline) els.viewTimeline.classList.toggle('active', !xsheet);
    if (els.viewXsheet) els.viewXsheet.classList.toggle('active', xsheet);
  }

  function setTimelineView(view) {
    state.timelineView = view === 'xsheet' ? 'xsheet' : 'timeline';
    try { localStorage.setItem('ad.timelineView', state.timelineView); } catch (err) { /* ignore */ }
    applyTimelineView();
    if (state.timelineView === 'xsheet') {
      renderXsheet();
      ensureXsheetVisible();
    } else {
      renderTimelineGrid();
      ensurePlayheadVisible();
    }
    log(state.timelineView === 'xsheet'
      ? 'Xsheet view (exposição vertical).'
      : 'Timeline view (exposição horizontal).');
  }

  var timelineSuppressClick = false;

  function startTimelineReorderDrag(event, layer, index) {
    if (event.button !== 0 || layer.locked || layer.reference) return;
    if (event.target && event.target.classList &&
        event.target.classList.contains('drawing-resize')) {
      return;
    }

    var block = event.currentTarget;
    var row = block.parentElement;
    var source = layer.drawings[index];
    if (!row || !source) return;

    var startX = event.clientX;
    var lastX = startX;
    var dragging = false;
    var marker = null;

    function move(ev) {
      lastX = ev.clientX;
      if (!dragging) {
        if (Math.abs(lastX - startX) < 6) return;
        dragging = true;
        document.body.classList.add('dragging-drawing');
        block.classList.add('drag-source');
        marker = document.createElement('div');
        marker.className = 'drawing-drop-marker';
        row.appendChild(marker);
      }

      var hover = document.elementFromPoint(ev.clientX, ev.clientY);
      var hoverRow = hover && hover.closest ? hover.closest('.frame-row') : null;
      if (hoverRow && hoverRow !== row) {
        var hoverLayer = getLayerById(hoverRow.dataset.layerId);
        if (hoverLayer && !hoverLayer.locked && !hoverLayer.reference) {
          row = hoverRow;
          row.appendChild(marker);
        }
      }

      var rowRect = row.getBoundingClientRect();
      var x = clamp(lastX - rowRect.left, 0, rowRect.width);
      marker.style.left = Math.round(x) + 'px';
      ev.preventDefault();
    }

    function finish() {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', finish);
      if (!dragging) return;

      dragging = false;
      document.body.classList.remove('dragging-drawing');
      block.classList.remove('drag-source');
      if (marker) marker.remove();

      timelineSuppressClick = true;
      setTimeout(function () { timelineSuppressClick = false; }, 250);

      var rowRect = row.getBoundingClientRect();
      var dropFrame = Math.max(0, (lastX - rowRect.left) / CELL_W);
      var targetLayer = getLayerById(row.dataset.layerId) || layer;
      if (targetLayer.locked || targetLayer.reference) targetLayer = layer;

      var selected = getSelectedLayer() === layer ? getSelectedDrawing() : null;
      var movedSelected = selected === source;

      if (targetLayer !== layer) {
        var insertAt = targetLayer.drawings.length;
        var insertCursor = 0;
        for (var t = 0; t < targetLayer.drawings.length; t++) {
          var targetDuration = Math.max(1, targetLayer.drawings[t].duration || 1);
          if (dropFrame < insertCursor + targetDuration / 2) {
            insertAt = t;
            break;
          }
          insertCursor += targetDuration;
        }

        var sourceIndex = layer.drawings.indexOf(source);
        if (sourceIndex < 0) return;
        layer.drawings.splice(sourceIndex, 1);
        targetLayer.drawings.splice(insertAt, 0, source);

        if (movedSelected) {
          state.selectedLayerId = targetLayer.id;
          state.selectedDrawingIndex = insertAt;
        } else if (selected && getSelectedLayer() === layer) {
          var keptIndex = layer.drawings.indexOf(selected);
          state.selectedDrawingIndex = keptIndex >= 0 ? keptIndex : -1;
        }

        renderAll();
        log('Drawing "' + source.name + '" movido para o layer "' + targetLayer.name +
          '" (posição ' + (insertAt + 1) + ').', 'ok');
        return;
      }

      var drawings = layer.drawings.slice();
      var cursor = 0;
      var targetOriginal = drawings.length;
      for (var i = 0; i < drawings.length; i++) {
        var duration = Math.max(1, drawings[i].duration || 1);
        if (dropFrame < cursor + duration / 2) {
          targetOriginal = i;
          break;
        }
        cursor += duration;
      }

      var target = targetOriginal > index ? targetOriginal - 1 : targetOriginal;
      if (target === index) return;

      drawings.splice(index, 1);
      drawings.splice(target, 0, source);
      layer.drawings = drawings;

      if (selected) {
        var selectedIndex = drawings.indexOf(selected);
        state.selectedDrawingIndex = selectedIndex >= 0 ? selectedIndex : -1;
      }

      renderAll();
      log('Drawing "' + source.name + '" movido para a posição ' + (target + 1) + '.', 'ok');
    }

    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', finish);
  }

  function startTimelineExposureDrag(event, layer, index) {
    if (event.button !== 0 || layer.locked || layer.reference) return;
    var drawing = layer.drawings[index];
    if (!drawing) return;

    var startX = event.clientX;
    var startDuration = Math.max(1, drawing.duration || 1);
    var changed = false;

    function move(ev) {
      var delta = Math.round((ev.clientX - startX) / CELL_W);
      var next = clamp(startDuration + delta, 1, 120);
      if (next === drawing.duration) return;
      drawing.duration = next;
      changed = true;
      renderTimelineViews();
      updateLabels();
      drawPreview();
      ev.preventDefault();
    }

    function finish() {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', finish);
      if (!changed) return;
      timelineSuppressClick = true;
      setTimeout(function () { timelineSuppressClick = false; }, 250);
      state.currentFrame = clamp(state.currentFrame, 0, Math.max(0, sceneDurationFrames() - 1));
      renderAll();
      log('Exposure: ' + drawing.name + ' = ' + drawing.duration + 'f.', 'ok');
    }

    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', finish);
    event.preventDefault();
    event.stopPropagation();
  }

  var xsheetSuppressClick = false;

  function bindXsheetCell(cell, layer, frame) {
    cell.addEventListener('click', function () {
      if (xsheetSuppressClick) {
        xsheetSuppressClick = false;
        return;
      }
      setCurrentFrame(frame, { selectLayerId: layer.id });
      ensureXsheetVisible();
    });
  }

  function startXsheetExposureDrag(event, layer, index) {
    if (event.button !== 0 || layer.locked || layer.reference) return;
    var drawing = layer.drawings[index];
    if (!drawing) return;

    var startY = event.clientY;
    var startDuration = Math.max(1, drawing.duration || 1);
    var rowHeight = event.currentTarget.getBoundingClientRect().height || 17;
    var changed = false;
    var dragging = false;

    function move(ev) {
      var rows = Math.round((ev.clientY - startY) / rowHeight);
      if (!dragging && rows === 0) return;
      dragging = true;
      var next = clamp(startDuration + rows, 1, 120);
      if (next === drawing.duration) return;
      drawing.duration = next;
      changed = true;
      renderTimelineViews();
      renderTimelineHeader();
      updateLabels();
      drawPreview();
      ev.preventDefault();
    }

    function finish() {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', finish);
      if (!changed) return;
      xsheetSuppressClick = true;
      setTimeout(function () { xsheetSuppressClick = false; }, 250);
      state.currentFrame = clamp(state.currentFrame, 0, Math.max(0, sceneDurationFrames() - 1));
      renderAll();
      log('Exposure: ' + drawing.name + ' = ' + drawing.duration + 'f.', 'ok');
    }

    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', finish);
    event.preventDefault();
  }

  function renderXsheet() {
    if (!els.xsheetTable) return;

    var total = Math.max(1, sceneDurationFrames());
    var table = els.xsheetTable;
    table.innerHTML = '';

    var thead = document.createElement('thead');
    var headRow = document.createElement('tr');

    var frameHead = document.createElement('th');
    frameHead.className = 'frame-head';
    frameHead.textContent = 'Frame';
    headRow.appendChild(frameHead);

    state.layers.forEach(function (layer) {
      var th = document.createElement('th');
      th.className = layer.id === state.selectedLayerId ? 'active' : '';
      th.title = layer.name + ' — clique para selecionar a layer';
      var swatch = document.createElement('span');
      swatch.className = 'xsheet-swatch';
      swatch.style.background = layer.color;
      th.appendChild(swatch);
      var label = document.createElement('span');
      label.textContent = layer.name;
      th.appendChild(label);
      th.addEventListener('click', function () {
        selectLayer(layer.id);
      });
      headRow.appendChild(th);
    });

    thead.appendChild(headRow);
    table.appendChild(thead);

    var columns = state.layers.map(function (layer) {
      var cells = new Array(total);
      var cursor = 0;
      layer.drawings.forEach(function (drawing, index) {
        var duration = Math.max(1, drawing.duration || 1);
        for (var offset = 0; offset < duration; offset++) {
          var frame = cursor + offset;
          if (frame >= 0 && frame < total) {
            cells[frame] = {
              index: index,
              drawing: drawing,
              offset: offset,
              duration: duration
            };
          }
        }
        cursor += duration;
      });
      return cells;
    });

    var tbody = document.createElement('tbody');

    for (var frame = 0; frame < total; frame++) {
      var row = document.createElement('tr');
      row.dataset.frame = String(frame);
      if (frame === state.currentFrame) row.className = 'current';

      var frameCell = document.createElement('th');
      frameCell.textContent = String(frame + 1);
      frameCell.title = 'Ir para o frame ' + (frame + 1);
      frameCell.addEventListener('click', function () {
        var target = Number(this.dataset.frame);
        setCurrentFrame(target, {});
        ensureXsheetVisible();
      });
      frameCell.dataset.frame = String(frame);
      row.appendChild(frameCell);

      state.layers.forEach(function (layer, layerIndex) {
        var info = columns[layerIndex][frame];
        var cell = document.createElement('td');
        cell.dataset.layerId = layer.id;
        cell.dataset.frame = String(frame);

        if (layer.id === state.selectedLayerId) {
          cell.classList.add('col-active');
        }

        if (info) {
          if (info.offset === 0) {
            cell.classList.add('start');
            var name = document.createElement('span');
            name.className = 'xsheet-name';
            name.textContent = info.drawing.name;
            cell.appendChild(name);

            var mark = info.drawing.mark || '';
            if (mark) {
              var badge = document.createElement('span');
              badge.className = 'xsheet-mark ' + mark;
              badge.textContent = mark === 'key' ? 'K' : (mark === 'breakdown' ? 'B' : 'I');
              badge.title = mark;
              cell.appendChild(badge);
            }

            cell.title = layer.name + ' · ' + info.drawing.name + ' · ' + info.duration +
              'f — arraste ↑/↓ para ajustar a exposição';
            cell.addEventListener('pointerdown', function (event) {
              startXsheetExposureDrag(event, layer, info.index);
            });
          } else {
            cell.classList.add('hold');
            var line = document.createElement('span');
            line.className = 'xsheet-hold-line';
            cell.appendChild(line);
            cell.title = layer.name + ' · ' + info.drawing.name +
              ' (hold ' + (info.offset + 1) + '/' + info.duration + ')';
          }

          if (layer.id === state.selectedLayerId && info.index === state.selectedDrawingIndex) {
            cell.classList.add('selected');
          }
        } else {
          cell.classList.add('empty');
          cell.title = layer.name + ' · sem desenho neste frame';
        }

        bindXsheetCell(cell, layer, frame);
        row.appendChild(cell);
      });

      tbody.appendChild(row);
    }

    table.appendChild(tbody);
  }

  function ensureXsheetVisible() {
    if (state.timelineView !== 'xsheet' || state.scrubbing) return;
    if (!els.xsheetScroll || !els.xsheetTable) return;

    var row = els.xsheetTable.querySelector('tbody tr[data-frame="' + state.currentFrame + '"]');
    if (!row) return;

    var rowRect = row.getBoundingClientRect();
    var viewRect = els.xsheetScroll.getBoundingClientRect();
    var header = 24;

    if (rowRect.top < viewRect.top + header || rowRect.bottom > viewRect.bottom - 8) {
      els.xsheetScroll.scrollTop += (rowRect.top - viewRect.top) - els.xsheetScroll.clientHeight / 2;
    }
  }


  function renderProperties() {
    var layer = getSelectedLayer();
    var drawing = getSelectedDrawing();
    var locked = layer ? layer.locked : true;

    els.layerName.value = layer ? layer.name : '';
    els.layerName.disabled = !layer;
    els.layerColor.value = layer ? layer.color : '#ff6b4a';
    els.layerColor.disabled = !layer;
    els.layerVisible.checked = layer ? layer.visible : false;
    els.layerVisible.disabled = !layer;
    els.layerLocked.checked = layer ? layer.locked : false;
    els.layerLocked.disabled = !layer;
    if (els.layerHideLines) {
      els.layerHideLines.checked = layer ? !!layer.hideLines : false;
      els.layerHideLines.disabled = !layer;
    }

    var layerOpacity = layer ? clamp(layer.opacity === undefined ? 100 : layer.opacity, 0, 100) : 100;
    els.layerOpacity.value = String(Math.round(layerOpacity));
    els.layerOpacity.disabled = !layer;
    if (els.layerOpacityOut) els.layerOpacityOut.textContent = Math.round(layerOpacity) + '%';
    els.layerBlend.value = layer ? (layer.blend || 'normal') : 'normal';
    els.layerBlend.disabled = !layer;

    els.drawingInfo.textContent = drawing ? (drawing.name + ' · ' + drawing.duration + 'f') : '—';
    if (els.drawingName) {
      els.drawingName.value = drawing ? drawing.name : '';
      els.drawingName.disabled = !drawing || locked || !!(getSelectedLayer() && getSelectedLayer().reference);
    }
    els.drawingDuration.value = drawing ? String(drawing.duration) : String(state.defaultExposure);
    els.drawingDuration.disabled = !drawing || locked;
    if (els.drawingMark) {
      els.drawingMark.value = drawing ? (drawing.mark || '') : '';
      els.drawingMark.disabled = !drawing || locked;
    }

    els.addDrawing.disabled = !layer || locked;
    els.dupDrawing.disabled = !drawing || locked;
    els.delDrawing.disabled = !drawing || locked;
    els.hold.disabled = !drawing || locked;
    if (els.keyButton) els.keyButton.disabled = !drawing || locked;
    if (els.clearButton) els.clearButton.disabled = !drawing || locked;
    if (els.exposureMinus) els.exposureMinus.disabled = !drawing || locked;
    if (els.exposurePlus) els.exposurePlus.disabled = !drawing || locked;
    if (els.exposurePresets) {
      for (var p = 0; p < els.exposurePresets.length; p++) {
        els.exposurePresets[p].disabled = !drawing || locked;
      }
    }
    els.moveDrawingLeft.disabled = !drawing || locked || state.selectedDrawingIndex <= 0;
    els.moveDrawingRight.disabled = !drawing || locked ||
      state.selectedDrawingIndex >= (layer ? layer.drawings.length - 1 : -1);
    els.delLayer.disabled = state.layers.length <= 1;

    var index = state.layers.findIndex(function (item) { return layer && item.id === layer.id; });
    els.dupLayer.disabled = !layer;
    els.moveLayerUp.disabled = !layer || index <= 0;
    els.moveLayerDown.disabled = !layer || index >= state.layers.length - 1;
    els.delLayer.disabled = !layer || state.layers.length <= 1;
  }

  function updateLabels() {
    var total = sceneDurationFrames();
    var durationSeconds = total / state.fps;
    var layer = getSelectedLayer();
    var drawing = getSelectedDrawing();

    els.frameLabel.textContent = total
      ? 'Frame ' + (state.currentFrame + 1) + ' / ' + total
      : 'Frame —';
    els.playheadLabel.textContent = total
      ? 'Frame ' + (state.currentFrame + 1)
      : 'Frame -';
    updateCameraInfo();
    els.sceneLabel.textContent = state.sceneName + ' · ' + state.layers.length + ' layers';
    els.sceneInfo.textContent = total
      ? durationSeconds.toFixed(2) + 's · ' + state.layers.length + ' layers'
      : '—';
    els.timelineInfo.textContent = total
      ? total + ' frames · ' + durationSeconds.toFixed(2) + 's @ ' + state.fps + ' fps · ' + state.layers.length + ' layers'
      : '—';
    els.drawingInfo.textContent = drawing
      ? drawing.name + ' · ' + drawing.duration + 'f'
      : (layer ? '—' : '—');
  }

  function ensurePlayheadVisible() {
    if (state.scrubbing) return;
    var total = sceneDurationFrames();
    if (!total) return;
    var body = els.timelineBody;
    var layerWidth = 172;
    var x = state.currentFrame * CELL_W;
    var screenX = layerWidth + x - body.scrollLeft;
    if (screenX < layerWidth + 16 || screenX > body.clientWidth - 16) {
      body.scrollLeft = Math.max(0, layerWidth + x - body.clientWidth / 2);
    }
  }

  function updatePlayheadDom() {
    var playhead = els.frameGrid.querySelector('.playhead');
    if (playhead) {
      playhead.style.left = (state.currentFrame * CELL_W) + 'px';
    }
    updateXsheetCurrentRow();
  }

  function updateXsheetCurrentRow() {
    if (state.timelineView !== 'xsheet' || !els.xsheetTable) return;
    var previous = els.xsheetTable.querySelector('tbody tr.current');
    if (previous) previous.classList.remove('current');
    var row = els.xsheetTable.querySelector('tbody tr[data-frame="' + state.currentFrame + '"]');
    if (row) row.classList.add('current');
  }

