  /* ------------------------------------------------------------ layout/dock */

  var LAYOUT_KEY = 'ad.layout';

  var layoutState = {
    sidebarWidth: 300,
    dockHeight: 248,
    toolsWidth: 46,
    sidebarCollapsed: false,
    userToggled: false,
    panelOrder: null,
    toolsFloating: null,
    floats: {}
  };

  function loadLayoutState() {
    try {
      var saved = JSON.parse(localStorage.getItem(LAYOUT_KEY) || 'null');
      if (!saved || typeof saved !== 'object') return;
      layoutState.sidebarWidth = clamp(Number(saved.sidebarWidth) || 300, 220, 560);
      layoutState.dockHeight = clamp(Number(saved.dockHeight) || 248, 140, 900);
      layoutState.toolsWidth = clamp(Number(saved.toolsWidth) || 46, 40, 120);
      layoutState.sidebarCollapsed = !!saved.sidebarCollapsed;
      layoutState.floats = saved.floats && typeof saved.floats === 'object' ? saved.floats : {};
      layoutState.panelOrder = Array.isArray(saved.panelOrder) ? saved.panelOrder : null;
      layoutState.toolsFloating = saved.toolsFloating && typeof saved.toolsFloating === 'object'
        ? saved.toolsFloating
        : null;
    } catch (err) { /* ignore */ }
  }

  function saveLayoutState() {
    try {
      localStorage.setItem(LAYOUT_KEY, JSON.stringify(layoutState));
    } catch (err) { /* ignore */ }
  }

  function updateSidebarButton() {
    var button = $('btn-toggle-sidebar');
    if (!button) return;
    button.textContent = layoutState.sidebarCollapsed ? 'Panels' : 'Hide Panels';
    button.classList.toggle('active', !layoutState.sidebarCollapsed);
  }

  function effectiveSidebarWidth() {
    var max = Math.max(260, window.innerWidth - 46 - 360);
    return clamp(layoutState.sidebarWidth, 220, max);
  }

  function effectiveDockHeight() {
    var max = Math.max(180, window.innerHeight - 220);
    return clamp(layoutState.dockHeight, 140, max);
  }

  function effectiveToolsWidth() {
    return clamp(layoutState.toolsWidth, 40, 120);
  }

  function applyLayoutState() {
    document.documentElement.style.setProperty('--sidebar-w', Math.round(effectiveSidebarWidth()) + 'px');
    document.documentElement.style.setProperty('--dock-h', Math.round(effectiveDockHeight()) + 'px');
    document.documentElement.style.setProperty('--tools-w', Math.round(effectiveToolsWidth()) + 'px');
    document.body.classList.toggle('sidebar-collapsed', !!layoutState.sidebarCollapsed);
    updateSidebarButton();
  }

  function setSidebarWidth(value) {
    layoutState.sidebarWidth = clamp(Number(value) || 300, 220, 560);
    document.documentElement.style.setProperty('--sidebar-w', Math.round(effectiveSidebarWidth()) + 'px');
  }

  function setDockHeight(value) {
    layoutState.dockHeight = clamp(Number(value) || 248, 140, 900);
    document.documentElement.style.setProperty('--dock-h', Math.round(effectiveDockHeight()) + 'px');
  }

  function setToolsWidth(value) {
    layoutState.toolsWidth = clamp(Number(value) || 46, 40, 120);
    document.documentElement.style.setProperty('--tools-w', Math.round(effectiveToolsWidth()) + 'px');
    applyToolsFit();
  }

  function applyToolsFit() {
    var workspace = document.querySelector('.workspace');
    var bar = toolPalette();
    if (!workspace || !bar) return;

    if (bar.classList.contains('floating')) {
      bar.classList.remove('tools-multi', 'tools-tight');
      bar.style.removeProperty('--tool-size');
      return;
    }

    var buttons = bar.querySelectorAll('.tool').length;
    if (!buttons) return;

    var available = Math.max(140, workspace.clientHeight - 18);
    var pref = effectiveToolsWidth();

    // Columns are driven only by the width the user dragged (minimum 1).
    var cols = Math.min(3, Math.max(1, Math.floor((pref - 6) / 36)));
    var rows = Math.ceil(buttons / cols);
    var gap = 4;
    var chrome = 24;
    var availableForRows = Math.max(40, available - chrome);
    var size = Math.floor((availableForRows - (rows - 1) * gap) / rows);
    size = clamp(size, 20, 32);

    var needed = rows * size + (rows - 1) * gap + chrome;
    var width = Math.max(pref, cols * size + (cols - 1) * gap + 10);

    document.documentElement.style.setProperty('--tools-effective', Math.round(width) + 'px');
    bar.style.setProperty('--tool-size', size + 'px');
    bar.style.setProperty('--tool-cols', String(cols));
    bar.classList.toggle('tools-multi', cols > 1);
    bar.classList.toggle('tools-tight', needed > available);
  }

  function toggleSidebar(force) {
    layoutState.sidebarCollapsed = typeof force === 'boolean' ? force : !layoutState.sidebarCollapsed;
    layoutState.userToggled = true;
    applyLayoutState();
    saveLayoutState();
    ensureXsheetVisible();
    ensurePlayheadVisible();
  }

  function initSplitter(element, axis, setter, invert) {
    if (!element) return;

    element.addEventListener('pointerdown', function (event) {
      if (event.button !== 0) return;
      event.preventDefault();
      element.setPointerCapture(event.pointerId);
      element.classList.add('dragging');
      document.body.classList.add('resizing', axis === 'x' ? 'resizing-x' : 'resizing-y');

      var start = axis === 'x' ? event.clientX : event.clientY;
      var initial = axis === 'x'
        ? (invert ? effectiveToolsWidth() : layoutState.sidebarWidth)
        : layoutState.dockHeight;

      function move(ev) {
        var delta = (axis === 'x' ? ev.clientX : ev.clientY) - start;
        setter(invert ? initial + delta : initial - delta);
      }

      function finish() {
        try { element.releasePointerCapture(event.pointerId); } catch (err) { /* ignore */ }
        element.classList.remove('dragging');
        document.body.classList.remove('resizing', 'resizing-x', 'resizing-y');
        element.removeEventListener('pointermove', move);
        element.removeEventListener('pointerup', finish);
        element.removeEventListener('pointercancel', finish);
        saveLayoutState();
        ensureXsheetVisible();
        ensurePlayheadVisible();
        applyToolsFit();
      }

      element.addEventListener('pointermove', move);
      element.addEventListener('pointerup', finish);
      element.addEventListener('pointercancel', finish);
    });

    element.addEventListener('dblclick', function () {
      setter(axis === 'x' ? (invert ? 46 : 300) : 248);
      saveLayoutState();
    });
  }

  function getDockPanels() {
    var dock = $('right-dock');
    if (!dock) return [];
    return Array.prototype.slice.call(dock.querySelectorAll('.panel[data-panel]'));
  }

  function savePanelOrder() {
    layoutState.panelOrder = getDockPanels().map(function (panel) {
      return panel.dataset.panel;
    });
    saveLayoutState();
  }

  function applyPanelOrder() {
    var dock = $('right-dock');
    if (!dock || !layoutState.panelOrder) return;
    layoutState.panelOrder.forEach(function (id) {
      var panel = dock.querySelector('.panel[data-panel="' + id + '"]');
      if (panel) dock.appendChild(panel);
    });
  }

  function panelTitle(panel) {
    return panel.dataset.title || (panel.querySelector('.panel-head') ? panel.querySelector('.panel-head').textContent.trim() : 'Panel');
  }

  function saveFloatGeometry(panel) {
    if (!panel.classList.contains('floating')) return;
    var id = panel.dataset.panel;
    if (!id) return;
    var rect = panel.getBoundingClientRect();
    layoutState.floats[id] = {
      x: Math.round(rect.left),
      y: Math.round(rect.top),
      w: Math.round(rect.width),
      h: Math.round(rect.height)
    };
  }

  function ensureFloatResizeGrip(panel) {
    if (!panel.classList.contains('floating')) return;
    if (panel.querySelector('.float-resize')) return;

    var grip = document.createElement('div');
    grip.className = 'float-resize';
    grip.title = 'Resize';
    grip.addEventListener('pointerdown', function (event) {
      if (event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      grip.setPointerCapture(event.pointerId);
      var startX = event.clientX;
      var startY = event.clientY;
      var rect = panel.getBoundingClientRect();

      function move(ev) {
        var width = Math.max(220, rect.width + (ev.clientX - startX));
        var height = Math.max(140, rect.height + (ev.clientY - startY));
        panel.style.width = Math.round(width) + 'px';
        panel.style.height = Math.round(height) + 'px';
        saveFloatGeometry(panel);
      }

      function finish() {
        try { grip.releasePointerCapture(event.pointerId); } catch (err) { /* ignore */ }
        grip.removeEventListener('pointermove', move);
        grip.removeEventListener('pointerup', finish);
        saveLayoutState();
      }

      grip.addEventListener('pointermove', move);
      grip.addEventListener('pointerup', finish);
    });
    panel.appendChild(grip);
  }

  function ensureFloatButton(panel) {
    var head = panel.querySelector('.panel-head');
    if (!head || head.querySelector('.panel-float-btn')) return;

    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'panel-float-btn';
    button.textContent = '⧉';
    button.title = 'Dock / float this panel (or double-click the header)';
    button.addEventListener('click', function (event) {
      event.stopPropagation();
      if (panel.classList.contains('floating')) dockPanel(panel);
      else floatPanel(panel);
    });
    head.appendChild(button);
  }

  function floatPanel(panel, geometry) {
    var id = panel.dataset.panel;
    if (!id || panel.classList.contains('floating')) return;

    var rect = panel.getBoundingClientRect();
    var box = geometry || {
      x: Math.max(16, rect.left),
      y: Math.max(56, rect.top),
      w: Math.max(260, rect.width),
      h: Math.max(200, rect.height)
    };

    var dock = $('right-dock');
    var placeholder = document.createElement('div');
    placeholder.className = 'dock-placeholder';
    placeholder.dataset.for = id;
    var label = document.createElement('span');
    label.textContent = panelTitle(panel) + ' · floating';
    var dockButton = document.createElement('button');
    dockButton.type = 'button';
    dockButton.textContent = 'Dock';
    dockButton.addEventListener('click', function () { dockPanel(panel); });
    placeholder.appendChild(label);
    placeholder.appendChild(dockButton);
    if (dock) dock.insertBefore(placeholder, panel);

    panel.classList.add('floating');
    panel.style.left = Math.round(box.x) + 'px';
    panel.style.top = Math.round(box.y) + 'px';
    panel.style.width = Math.round(box.w) + 'px';
    panel.style.height = Math.round(box.h) + 'px';

    ensureFloatButton(panel);
    ensureFloatResizeGrip(panel);

    layoutState.floats[id] = {
      x: Math.round(box.x), y: Math.round(box.y),
      w: Math.round(box.w), h: Math.round(box.h)
    };
    saveLayoutState();
  }

  function dockPanel(panel) {
    if (!panel.classList.contains('floating')) return;
    var id = panel.dataset.panel;

    panel.classList.remove('floating');
    panel.style.left = '';
    panel.style.top = '';
    panel.style.width = '';
    panel.style.height = '';

    var grip = panel.querySelector('.float-resize');
    if (grip) grip.remove();

    var placeholder = document.querySelector('.dock-placeholder[data-for="' + id + '"]');
    if (placeholder) {
      if (placeholder.parentNode) placeholder.parentNode.insertBefore(panel, placeholder);
      placeholder.remove();
    }

    if (layoutState.floats[id]) delete layoutState.floats[id];
    saveLayoutState();
    savePanelOrder();
  }

  function dockPanelAt(panel, clientY) {
    var dock = $('right-dock');
    if (!dock) return dockPanel(panel);

    var siblings = getDockPanels().filter(function (item) { return item !== panel; });
    var index = siblings.length;
    for (var i = 0; i < siblings.length; i++) {
      var rect = siblings[i].getBoundingClientRect();
      if (clientY < rect.top + rect.height / 2) {
        index = i;
        break;
      }
    }

    dockPanel(panel);

    var placeholders = dock.querySelectorAll('.dock-placeholder');
    for (var p = 0; p < placeholders.length; p++) {
      if (placeholders[p].dataset.for === panel.dataset.panel) {
        placeholders[p].remove();
        break;
      }
    }

    if (index < siblings.length) dock.insertBefore(panel, siblings[index]);
    else dock.appendChild(panel);

    savePanelOrder();
  }

  function restoreFloatingPanels() {
    getDockPanels().forEach(function (panel) {
      var id = panel.dataset.panel;
      var saved = layoutState.floats[id];
      if (!saved) return;
      var box = {
        x: clamp(Number(saved.x) || 40, 0, Math.max(0, window.innerWidth - 240)),
        y: clamp(Number(saved.y) || 60, 0, Math.max(0, window.innerHeight - 160)),
        w: Math.max(220, Number(saved.w) || 300),
        h: Math.max(140, Number(saved.h) || 220)
      };
      floatPanel(panel, box);
    });
  }

  function startPanelDrag(event, panel) {
    if (event.button !== 0) return;
    if (event.target && event.target.closest && event.target.closest('.panel-float-btn')) return;

    var startX = event.clientX;
    var startY = event.clientY;
    var dragging = false;
    var offsetX = 0;
    var offsetY = 0;

    function move(ev) {
      if (!dragging) {
        if (Math.abs(ev.clientX - startX) + Math.abs(ev.clientY - startY) < 6) return;
        var rect = panel.getBoundingClientRect();
        offsetX = startX - rect.left;
        offsetY = startY - rect.top;
        floatPanel(panel);
        dragging = true;
      }
      panel.style.left = clamp(ev.clientX - offsetX, 0, window.innerWidth - 120) + 'px';
      panel.style.top = clamp(ev.clientY - offsetY, 0, window.innerHeight - 60) + 'px';
    }

    function finish(ev) {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', finish);
      if (!dragging) return;

      var dock = $('right-dock');
      if (dock) {
        var dr = dock.getBoundingClientRect();
        var overDock = dock.offsetParent !== null &&
          ev.clientX >= dr.left && ev.clientX <= dr.right &&
          ev.clientY >= dr.top && ev.clientY <= dr.bottom;
        if (overDock) dockPanelAt(panel, ev.clientY);
      }

      saveFloatGeometry(panel);
      saveLayoutState();
    }

    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', finish);
  }

  function resetLayout() {
    getDockPanels().forEach(function (panel) {
      if (panel.classList.contains('floating')) dockPanel(panel);
    });
    dockToolPalette();
    layoutState.floats = {};
    layoutState.sidebarWidth = 300;
    layoutState.dockHeight = 248;
    layoutState.toolsWidth = 46;
    layoutState.sidebarCollapsed = false;
    layoutState.userToggled = false;
    layoutState.panelOrder = ['properties', 'colour', 'onion', 'guides', 'log'];
    applyPanelOrder();
    applyLayoutState();
    applyToolsFit();
    saveLayoutState();
    log('Layout restaurado (painéis dockados, 300 px de sidebar, 248 px de timeline).', 'accent');
  }

  function toolPalette() {
    return $('tool-palette');
  }

  function floatToolPalette(geometry) {
    var bar = toolPalette();
    if (!bar || bar.classList.contains('floating')) return;
    var rect = bar.getBoundingClientRect();
    var box = geometry || { x: Math.max(8, rect.left), y: Math.max(56, rect.top) };
    bar.classList.add('floating');
    bar.style.left = Math.round(box.x) + 'px';
    bar.style.top = Math.round(box.y) + 'px';
    document.body.classList.add('tools-floating');
    layoutState.toolsFloating = { x: Math.round(box.x), y: Math.round(box.y) };
    applyToolsFit();
    saveLayoutState();
  }

  function dockToolPalette() {
    var bar = toolPalette();
    if (!bar || !bar.classList.contains('floating')) return;
    bar.classList.remove('floating');
    bar.style.left = '';
    bar.style.top = '';
    document.body.classList.remove('tools-floating');
    layoutState.toolsFloating = null;
    applyToolsFit();
    saveLayoutState();
  }

  function restoreToolsFloating() {
    if (!layoutState.toolsFloating) return;
    var box = {
      x: clamp(Number(layoutState.toolsFloating.x) || 16, 0, Math.max(0, window.innerWidth - 60)),
      y: clamp(Number(layoutState.toolsFloating.y) || 80, 0, Math.max(0, window.innerHeight - 120))
    };
    floatToolPalette(box);
  }

  function startToolbarDrag(event) {
    var bar = toolPalette();
    if (!bar || event.button !== 0) return;
    if (event.target && event.target.closest && event.target.closest('.toolbar-dock')) return;

    var startX = event.clientX;
    var startY = event.clientY;
    var dragging = false;
    var offsetX = 0;
    var offsetY = 0;

    function move(ev) {
      if (!dragging) {
        if (Math.abs(ev.clientX - startX) + Math.abs(ev.clientY - startY) < 6) return;
        var rect = bar.getBoundingClientRect();
        offsetX = startX - rect.left;
        offsetY = startY - rect.top;
        floatToolPalette();
        dragging = true;
      }
      bar.style.left = clamp(ev.clientX - offsetX, 0, window.innerWidth - 50) + 'px';
      bar.style.top = clamp(ev.clientY - offsetY, 0, window.innerHeight - 80) + 'px';
    }

    function finish(ev) {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', finish);
      if (!dragging) return;

      var workspace = document.querySelector('.workspace');
      if (workspace) {
        var wr = workspace.getBoundingClientRect();
        if (ev.clientX <= wr.left + 70) {
          dockToolPalette();
          return;
        }
      }

      var rect = bar.getBoundingClientRect();
      layoutState.toolsFloating = { x: Math.round(rect.left), y: Math.round(rect.top) };
      saveLayoutState();
    }

    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', finish);
  }

  function initLayout() {
    loadLayoutState();
    applyLayoutState();
    applyPanelOrder();

    initSplitter($('splitter-tools'), 'x', setToolsWidth, true);
    initSplitter($('splitter-sidebar'), 'x', setSidebarWidth);
    initSplitter($('splitter-timeline'), 'y', setDockHeight);

    var toggle = $('btn-toggle-sidebar');
    if (toggle) {
      toggle.addEventListener('click', function () { toggleSidebar(); });
    }

    var toolsBar = toolPalette();
    var toolsGrip = $('toolbar-grip');
    var toolsDock = $('btn-dock-tools');
    if (toolsGrip) {
      toolsGrip.addEventListener('pointerdown', startToolbarDrag);
      toolsGrip.addEventListener('dblclick', function () {
        if (toolsBar && toolsBar.classList.contains('floating')) dockToolPalette();
        else floatToolPalette();
      });
    }
    if (toolsDock) {
      toolsDock.addEventListener('click', function () { dockToolPalette(); });
    }
    restoreToolsFloating();

    getDockPanels().forEach(function (panel) {
      var head = panel.querySelector('.panel-head');
      if (!head) return;
      panel.dataset.title = head.textContent.trim();
      if (!head.querySelector('.panel-grip')) {
        var grip = document.createElement('span');
        grip.className = 'panel-grip';
        grip.textContent = '⠿';
        grip.title = 'Drag to float / dock';
        head.insertBefore(grip, head.firstChild);
      }
      head.addEventListener('pointerdown', function (event) {
        startPanelDrag(event, panel);
      });
      head.addEventListener('dblclick', function () {
        if (panel.classList.contains('floating')) dockPanel(panel);
        else floatPanel(panel);
      });
      ensureFloatButton(panel);
    });

    restoreFloatingPanels();
    restoreToolsFloating();

    window.addEventListener('resize', function () {
      setSidebarWidth(layoutState.sidebarWidth);
      setDockHeight(layoutState.dockHeight);
      applyToolsFit();
      if (window.innerWidth < 1000 && !layoutState.userToggled && !layoutState.sidebarCollapsed) {
        layoutState.sidebarCollapsed = true;
        applyLayoutState();
      }
      saveLayoutState();
      ensureXsheetVisible();
    });

    applyToolsFit();
  }

  function init() {
    els = {
      preview: $('preview'),
      cameraStage: document.querySelector('.camera-stage'),
      brushRing: $('brush-ring'),
      cameraFrame: document.querySelector('.camera-frame'),
      emptyState: $('empty-state'),
      layerRows: $('layer-rows'),
      frameHeader: $('frame-header'),
      frameGrid: $('frame-grid'),
      frameArea: document.querySelector('.frame-area'),
      timelineBody: document.querySelector('.timeline-body'),
      timelineInfo: $('timeline-info'),
      frameLabel: $('frame-label'),
      playheadLabel: $('playhead-label'),
      cameraInfo: $('camera-info'),
      sceneLabel: $('scene-label'),
      sceneInfo: $('scene-info'),
      toolLabel: $('tool-label'),
      play: $('btn-play'),
      fps: $('fps'),
      exposure: $('exposure'),
      loop: $('loop'),
      log: $('log'),
      toolTooltip: $('tool-tooltip'),
      aeStatus: $('ae-status'),
      onionButton: $('btn-onion'),
      flipButton: $('btn-flip'),
      createComp: $('btn-create-comp'),
      onionBefore: $('onion-before'),
      onionAfter: $('onion-after'),
      onionOpacity: $('onion-opacity'),
      onionBeforeOut: $('onion-before-out'),
      onionAfterOut: $('onion-after-out'),
      onionOpacityOut: $('onion-opacity-out'),
      onionMode: $('onion-mode'),
      onionMarkedOnly: $('onion-marked-only'),
      onionBeforeColor: $('onion-before-color'),
      onionAfterColor: $('onion-after-color'),
      onionBeforeSwatch: $('onion-before-swatch'),
      onionAfterSwatch: $('onion-after-swatch'),
      guideGrid: $('guide-grid'),
      guideSpacing: $('guide-spacing'),
      guideSpacingOut: $('guide-spacing-out'),
      guideThirds: $('guide-thirds'),
      guideCenter: $('guide-center'),
      guideSafe: $('guide-safe'),
      guidePerspective: $('guide-perspective'),
      guideHorizon: $('guide-horizon'),
      guideHorizonOut: $('guide-horizon-out'),
      guideVp1: $('guide-vp1'),
      guideVp1Out: $('guide-vp1-out'),
      guideVp2: $('guide-vp2'),
      guideVp2Out: $('guide-vp2-out'),
      layerName: $('layer-name'),
      layerColor: $('layer-color'),
      layerOpacity: $('layer-opacity'),
      layerOpacityOut: $('layer-opacity-out'),
      layerBlend: $('layer-blend'),
      layerVisible: $('layer-visible'),
      layerLocked: $('layer-locked'),
      layerHideLines: $('layer-hide-lines'),
      lightTableEnabled: $('lighttable-enabled'),
      lightTableLayer: $('lighttable-layer'),
      lightTableDrawing: $('lighttable-drawing'),
      lightTableOpacity: $('lighttable-opacity'),
      lightTableOpacityOut: $('lighttable-opacity-out'),
      pinLightTable: $('btn-lighttable-pin'),
      importImageFile: $('import-image-file'),
      drawingInfo: $('drawing-info'),
      drawingName: $('drawing-name'),
      drawingDuration: $('drawing-duration'),
      drawingMark: $('drawing-mark'),
      brushSize: $('brush-size'),
      brushOpacity: $('brush-opacity'),
      paintTolerance: $('paint-tolerance'),
      paintToleranceOut: $('paint-tolerance-out'),
      paintGap: $('paint-gap'),
      paintGapOut: $('paint-gap-out'),
      paintMode: $('paint-mode'),
      textValue: $('text-value'),
      textSize: $('text-size'),
      textOk: $('btn-text-ok'),
      vertexPanel: $('vertex-panel'),
      vertexInfo: $('vertex-info'),
      addVertex: $('btn-add-vertex'),
      removeVertex: $('btn-remove-vertex'),
      toggleHandles: $('btn-toggle-handles'),
      smoothStroke: $('btn-smooth-stroke'),
      simplifyStroke: $('btn-simplify-stroke'),
      vertexWidthRow: $('vertex-width-row'),
      vertexWidth: $('vertex-width'),
      vertexWidthOut: $('vertex-width-out'),
      resetWidth: $('btn-reset-width'),
      convertPath: $('btn-convert-path'),
      selectModeRow: $('select-mode-row'),
      selectNote: $('select-note'),
      selectModeSwitch: $('select-mode-switch'),
      brushPicker: $('btn-brush-library'),
      brushGrid: $('brush-grid'),
      brushFilter: $('brush-filter'),
      brushFileName: $('brush-file-name'),
      brushEngineNote: $('brush-engine-note'),
      brushSizeOut: $('brush-size-out'),
      brushNote: $('brush-note'),
      brushStabilizer: $('brush-stabilizer'),
      brushStabilizerAmount: $('brush-stabilizer-amount'),
      brushStabilizerOut: $('brush-stabilizer-out'),
      loadAbr: $('btn-load-abr'),
      palette: $('palette'),
      currentColorSwatch: $('current-color-swatch'),
      currentColorValue: $('current-color-value'),
      currentColorInput: $('current-color-input'),
      addSwatch: $('btn-add-swatch'),
      removeSwatch: $('btn-remove-swatch'),
      resetPalette: $('btn-reset-palette'),
      addLayer: $('btn-add-layer'),
      dupLayer: $('btn-dup-layer'),
      delLayer: $('btn-del-layer'),
      moveLayerUp: $('btn-move-layer-up'),
      moveLayerDown: $('btn-move-layer-down'),
      addDrawing: $('btn-add-drawing'),
      dupDrawing: $('btn-dup-drawing'),
      delDrawing: $('btn-del-drawing'),
      hold: $('btn-hold'),
      keyButton: $('btn-key'),
      clearButton: $('btn-clear'),
      exposureMinus: $('btn-exposure-minus'),
      exposurePlus: $('btn-exposure-plus'),
      exposureMode: $('btn-exposure-mode'),
      exposurePresets: document.querySelectorAll('[data-set-exposure]'),
      viewTimeline: $('view-timeline'),
      viewXsheet: $('view-xsheet'),
      xsheetArea: $('xsheet-area'),
      xsheetScroll: $('xsheet-scroll'),
      xsheetTable: $('xsheet-table'),
      moveDrawingLeft: $('btn-move-drawing-left'),
      moveDrawingRight: $('btn-move-drawing-right')
    };

    els.fps.value = String(state.fps);
    els.exposure.value = String(state.defaultExposure);
    els.loop.checked = state.loop;
    if (els.paintToleranceOut) els.paintToleranceOut.textContent = els.paintTolerance.value;
    if (els.paintGapOut) els.paintGapOut.textContent = els.paintGap.value;
    els.onionBefore.value = String(state.onion.before);
    els.onionAfter.value = String(state.onion.after);
    els.onionOpacity.value = String(Math.round(state.onion.opacity * 100));
    els.onionBeforeOut.textContent = String(state.onion.before);
    els.onionAfterOut.textContent = String(state.onion.after);
    els.onionOpacityOut.textContent = Math.round(state.onion.opacity * 100) + '%';

    if (isDesktop()) {
      els.createComp.textContent = 'Save Project';
      els.createComp.title = 'Salvar o projeto para o efeito Animation Desk';
      els.createComp.disabled = false;
      els.aeStatus.textContent = 'Desktop app';
    } else if (!isCEP()) {
      els.createComp.disabled = true;
      els.createComp.title = 'Disponível apenas dentro do After Effects';
      els.aeStatus.textContent = 'Browser (no AE)';
    }

    els.createComp.addEventListener('click', function () {
      if (isDesktop()) saveProject();
      else createComp();
    });

    document.addEventListener('click', function (event) {
      var actionEl = event.target.closest('[data-action]');
      if (actionEl) {
        event.preventDefault();
        handleAction(actionEl.dataset.action);
        return;
      }
      if (!event.target.closest('.menu')) closeMenus();
    });

    document.querySelectorAll('.tool[data-tool]').forEach(function (button) {
      button.addEventListener('click', function () {
        setTool(button.dataset.tool);
      });
    });

    document.querySelectorAll('.tool[data-tool]').forEach(function (button) {
      attachToolTooltip(button, TOOL_INFO[button.dataset.tool]);
    });
    attachToolTooltip(els.onionButton, TOOL_INFO.onion);
    attachToolTooltip(els.flipButton, TOOL_INFO.flip);
    window.addEventListener('scroll', hideToolTooltip, true);

    document.querySelectorAll('[data-engine]').forEach(function (button) {
      button.addEventListener('click', function () {
        setBrushEngine(button.dataset.engine);
      });
    });

    document.querySelectorAll('[data-select-mode]').forEach(function (button) {
      button.addEventListener('click', function () {
        setSelectionMode(button.dataset.selectMode);
      });
    });

    if (els.brushPicker) {
      els.brushPicker.addEventListener('click', openBrushDialog);
    }
    if (els.loadAbr) {
      els.loadAbr.addEventListener('click', openBrushes);
    }
    if (els.brushFilter) {
      els.brushFilter.addEventListener('input', function () {
        renderBrushGrid(els.brushFilter.value);
      });
    }
    if (els.brushSize) {
      els.brushSize.addEventListener('input', updateBrushUi);
    }
    if (els.brushStabilizer) {
      els.brushStabilizer.addEventListener('change', function () {
        setStabilizer(els.brushStabilizer.value, state.stabilizer.amount);
      });
    }
    if (els.brushStabilizerAmount) {
      els.brushStabilizerAmount.addEventListener('input', function () {
        state.stabilizer.amount = clamp(Number(els.brushStabilizerAmount.value) || 6, 1, 24);
        updateStabilizerUi();
      });
      els.brushStabilizerAmount.addEventListener('change', function () {
        persistStabilizer();
        log('Stabilizer amount: ' + state.stabilizer.amount + '.', 'accent');
      });
    }
    if (els.paintTolerance) {
      els.paintTolerance.addEventListener('input', function () {
        els.paintToleranceOut.textContent = els.paintTolerance.value;
      });
    }
    if (els.paintGap) {
      els.paintGap.addEventListener('input', function () {
        els.paintGapOut.textContent = els.paintGap.value;
      });
    }
    if (els.paintMode) {
      els.paintMode.addEventListener('change', function () {
        state.paintMode = els.paintMode.value === 'unpainted'
          ? 'unpainted'
          : (els.paintMode.value === 'unpaint'
            ? 'unpaint'
            : (els.paintMode.value === 'ink' ? 'ink' : 'paint'));
        try { localStorage.setItem('ad.paintMode', state.paintMode); } catch (err) { /* ignore */ }
        log('Paint mode: ' + (state.paintMode === 'unpainted'
          ? 'Paint Unpainted'
          : (state.paintMode === 'unpaint'
            ? 'Unpaint'
            : (state.paintMode === 'ink' ? 'Ink' : 'Paint'))) + '.', 'accent');
      });
    }
    if (els.textOk) {
      els.textOk.addEventListener('click', placeText);
    }
    if (els.addVertex) {
      els.addVertex.addEventListener('click', addVertexToSelectedStroke);
    }
    if (els.removeVertex) {
      els.removeVertex.addEventListener('click', removeSelectedVertex);
    }
    if (els.smoothStroke) {
      els.smoothStroke.addEventListener('click', smoothSelectedStrokes);
    }
    if (els.simplifyStroke) {
      els.simplifyStroke.addEventListener('click', simplifySelectedStrokes);
    }
    if (els.toggleHandles) {
      els.toggleHandles.addEventListener('click', toggleSelectedHandles);
    }
    if (els.vertexWidth) {
      els.vertexWidth.addEventListener('input', function () {
        setSelectedVertexWidth(els.vertexWidth.value, false);
      });
      els.vertexWidth.addEventListener('change', function () {
        setSelectedVertexWidth(els.vertexWidth.value, true);
      });
    }
    if (els.resetWidth) {
      els.resetWidth.addEventListener('click', resetSelectedVertexWidth);
    }
    if (els.convertPath) {
      els.convertPath.addEventListener('click', convertSelectedShapeToPath);
    }
    var textDialog = document.getElementById('text-dialog');
    if (textDialog) {
      textDialog.addEventListener('close', function () {
        state.textPoint = null;
      });
    }

    els.preview.addEventListener('auxclick', function (event) {
      if (event.button === 1) event.preventDefault();
    });

    els.preview.addEventListener('pointerdown', function (event) {
      if (state.tool === 'zoom') {
        zoomAt(event, event.altKey ? 0.8 : 1.25);
        event.preventDefault();
        return;
      }
      if (startCtrlMiddleZoom(event)) return;
      if (startMiddlePan(event)) return;
      if (startPan(event)) return;

      if (state.tool === 'cutter') {
        startCutter(event);
        return;
      }

      if (state.tool === 'paint') {
        paintAt(event);
        return;
      }
      if (state.tool === 'eyedropper') {
        sampleColorAt(event);
        return;
      }
      if (state.tool === 'line' || state.tool === 'rect' || state.tool === 'ellipse') {
        startShape(event);
        return;
      }
      if (state.tool === 'polyline') {
        startPolyline(event);
        return;
      }
      if (state.tool === 'text') {
        openTextDialog(event);
        return;
      }
      if (state.tool === 'select') {
        selectStrokeAt(event);
        return;
      }
      if (state.tool === 'vertex') {
        vertexPointerDown(event);
        return;
      }

      startStroke(event);
    });
    els.preview.addEventListener('pointermove', function (event) {
      if (moveCtrlMiddleZoom(event)) return;
      if (movePan(event)) return;
      if (state.cutterLasso) {
        moveCutter(event);
        return;
      }
      if (state.vertexDrag) {
        moveVertex(event);
        return;
      }
      if (state.selectionMarquee) {
        moveSelection(event);
        return;
      }
      if (state.selectionLasso) {
        moveSelection(event);
        return;
      }
      if (state.selectionDrag) {
        moveSelection(event);
        return;
      }
      if (state.polyline.active) {
        movePolyline(event);
        return;
      }
      if (state.currentStroke && state.currentStroke.tool === 'shape') {
        continueShape(event);
        return;
      }
      if (state.tool === 'select') {
        var hoverPoint = getCanvasPoint(event);
        els.preview.style.cursor = selectionCursorAt(hoverPoint) || '';
      }
      continueStroke(event);
    });
    els.preview.addEventListener('pointerup', function (event) {
      if (endCtrlMiddleZoom(event)) return;
      if (endPan(event)) return;
      if (state.cutterLasso) {
        finishCutter(event);
        return;
      }
      if (state.selectionLasso) {
        finishSelectionLasso();
        event.preventDefault();
        return;
      }
      if (state.selectionMarquee) {
        finishSelectionMarquee();
        event.preventDefault();
        return;
      }
      if (state.vertexDrag) {
        finishVertexDrag(event);
        return;
      }
      if (state.selectionDrag) {
        finishSelection(event);
        return;
      }
      if (state.polyline.active) {
        event.preventDefault();
        return;
      }
      if (state.currentStroke && state.currentStroke.tool === 'shape') {
        finishShape(event);
        return;
      }
      finishStroke(event);
    });
    els.preview.addEventListener('pointercancel', function (event) {
      if (endCtrlMiddleZoom(event)) return;
      if (endPan(event)) return;
      if (state.cutterLasso) {
        cancelCutter();
        return;
      }
      if (state.selectionLasso) {
        state.selectionLasso = null;
        drawPreview();
        return;
      }
      if (state.selectionMarquee) {
        state.selectionMarquee = null;
        drawPreview();
        return;
      }
      if (state.vertexDrag) {
        finishVertexDrag(event);
        return;
      }
      if (state.selectionDrag) {
        finishSelection(event);
        return;
      }
      if (state.polyline.active) return;
      if (state.currentStroke && state.currentStroke.tool === 'shape') {
        finishShape(event);
        return;
      }
      finishStroke(event);
    });
    els.preview.addEventListener('dblclick', function (event) {
      if (state.polyline.active) {
        finishPolyline(false);
        event.preventDefault();
        return;
      }

      if (state.tool === 'vertex' || state.tool === 'select') {
        var drawing = getSelectedDrawing();
        if (drawing) {
          var point = getCanvasPoint(event);
          var textIndex = findStrokeAt(drawing, point);
          if (textIndex >= 0 && drawing.strokes[textIndex].tool === 'text') {
            setSelectedStrokes([textIndex]);
            openTextDialog(event, textIndex);
            event.preventDefault();
            return;
          }
        }
      }

      if (state.tool === 'vertex') {
        var drawing = getSelectedDrawing();
        if (!drawing) return;
        var point = getCanvasPoint(event);
        var index = state.selectedStrokeIndex;

        if (index < 0 || index >= drawing.strokes.length) {
          index = findEditableStrokeAt(drawing, point);
          state.selectedStrokeIndex = index;
        }
        if (index >= 0 && index < drawing.strokes.length) {
          var vertex = nearestVertex(drawing.strokes[index], point);
          if (vertex >= 0) {
            setSelectedVertices([vertex], drawing.strokes[index]);
            toggleSelectedHandles();
          }
        }
        event.preventDefault();
      }
    });
    els.preview.addEventListener('wheel', function (event) {
      event.preventDefault();
      hideBrushRing();
      zoomAt(event, event.deltaY < 0 ? 1.1 : 0.9);
    }, { passive: false });
    els.preview.addEventListener('pointercancel', finishStroke);
    els.preview.addEventListener('contextmenu', function (event) {
      event.preventDefault();
    });
    els.preview.addEventListener('pointermove', updateBrushRing);
    els.preview.addEventListener('pointerdown', updateBrushRing);
    els.preview.addEventListener('pointerleave', hideBrushRing);

    els.frameArea.addEventListener('pointerdown', startScrub);
    els.frameArea.addEventListener('pointermove', moveScrub);
    els.frameArea.addEventListener('pointerup', endScrub);
    els.frameArea.addEventListener('pointercancel', endScrub);
    els.frameArea.addEventListener('click', function (event) {
      if (state.suppressNextClick) {
        state.suppressNextClick = false;
        event.stopPropagation();
        event.preventDefault();
      }
    }, true);

    els.onionButton.addEventListener('click', toggleOnion);
    if (els.flipButton) {
      els.flipButton.addEventListener('click', toggleFlipView);
    }

    $('btn-first').addEventListener('click', function () { setCurrentFrame(0); });
    $('btn-prev').addEventListener('click', function () { setCurrentFrame(state.currentFrame - 1); });
    $('btn-next').addEventListener('click', function () { setCurrentFrame(state.currentFrame + 1); });
    $('btn-last').addEventListener('click', function () { setCurrentFrame(sceneDurationFrames() - 1); });
    els.play.addEventListener('click', togglePlay);

    els.addLayer.addEventListener('click', addLayer);
    els.dupLayer.addEventListener('click', duplicateLayer);
    els.delLayer.addEventListener('click', deleteLayer);
    els.moveLayerUp.addEventListener('click', function () { moveSelectedLayer(-1); });
    els.moveLayerDown.addEventListener('click', function () { moveSelectedLayer(1); });
    els.addDrawing.addEventListener('click', addDrawing);
    els.dupDrawing.addEventListener('click', duplicateDrawing);
    els.delDrawing.addEventListener('click', deleteDrawing);
    els.hold.addEventListener('click', holdDrawing);
    if (els.keyButton) els.keyButton.addEventListener('click', keySelectedDrawing);
    if (els.clearButton) els.clearButton.addEventListener('click', function () { clearExposure(); });
    if (els.exposureMinus) {
      els.exposureMinus.addEventListener('click', function () { changeExposure(-1); });
    }
    if (els.exposurePlus) {
      els.exposurePlus.addEventListener('click', function () { changeExposure(1); });
    }
    if (els.exposureMode) {
      els.exposureMode.addEventListener('click', toggleExposureMode);
    }
    if (els.exposurePresets) {
      for (var presetIndex = 0; presetIndex < els.exposurePresets.length; presetIndex++) {
        (function (button) {
          button.addEventListener('click', function () {
            setExposurePreset(button.dataset.setExposure);
          });
        })(els.exposurePresets[presetIndex]);
      }
    }
    if (els.viewTimeline) {
      els.viewTimeline.addEventListener('click', function () { setTimelineView('timeline'); });
    }
    if (els.viewXsheet) {
      els.viewXsheet.addEventListener('click', function () { setTimelineView('xsheet'); });
    }
    els.moveDrawingLeft.addEventListener('click', function () { moveSelectedDrawing(-1); });
    els.moveDrawingRight.addEventListener('click', function () { moveSelectedDrawing(1); });

    els.fps.addEventListener('change', function () {
      state.fps = clamp(Number(els.fps.value) || 24, 1, 60);
      els.fps.value = String(state.fps);
      updateLabels();
      drawPreview();
      if (!state.playing) renderTimelineHeader();
    });

    els.exposure.addEventListener('change', function () {
      setExposure(els.exposure.value);
    });

    els.loop.addEventListener('change', function () {
      state.loop = els.loop.checked;
    });

    els.layerName.addEventListener('change', function () {
      renameSelectedLayer(els.layerName.value);
    });

    els.layerColor.addEventListener('input', function () {
      setLayerColor(els.layerColor.value);
    });

    els.layerOpacity.addEventListener('input', function () {
      var layer = getSelectedLayer();
      if (!layer) return;
      layer.opacity = clamp(Number(els.layerOpacity.value) || 0, 0, 100);
      if (els.layerOpacityOut) els.layerOpacityOut.textContent = Math.round(layer.opacity) + '%';
      drawPreview();
    });

    els.layerOpacity.addEventListener('change', function () {
      var layer = getSelectedLayer();
      if (layer) log('Layer "' + layer.name + '" opacity: ' + Math.round(layer.opacity) + '%.', 'ok');
    });

    els.layerBlend.addEventListener('change', function () {
      var layer = getSelectedLayer();
      if (!layer) return;
      layer.blend = els.layerBlend.value || 'normal';
      drawPreview();
      log('Layer "' + layer.name + '" blend: ' + layer.blend + '.', 'ok');
    });

    els.layerVisible.addEventListener('change', function () {
      var layer = getSelectedLayer();
      if (layer) {
        layer.visible = els.layerVisible.checked;
        renderLayerList();
        renderTimelineViews();
        drawPreview();
      }
    });

    els.layerLocked.addEventListener('change', function () {
      var layer = getSelectedLayer();
      if (layer) {
        layer.locked = els.layerLocked.checked;
        renderLayerList();
        renderProperties();
      }
    });

    if (els.layerHideLines) {
      els.layerHideLines.addEventListener('change', function () {
        var layer = getSelectedLayer();
        if (layer) {
          layer.hideLines = els.layerHideLines.checked;
          renderLayerList();
          drawPreview();
        }
      });
    }

    els.drawingDuration.addEventListener('change', function () {
      setDrawingDuration(els.drawingDuration.value);
    });

    if (els.drawingName) {
      els.drawingName.addEventListener('change', renameSelectedDrawing);
      els.drawingName.addEventListener('blur', function () {
        var drawing = getSelectedDrawing();
        if (drawing && els.drawingName.value !== drawing.name) {
          renameSelectedDrawing();
        }
      });
    }

    if (els.drawingMark) {
      els.drawingMark.addEventListener('change', function () {
        setDrawingMark(getSelectedDrawing(), els.drawingMark.value);
      });
    }

    els.onionBefore.addEventListener('input', function () {
      state.onion.before = Number(els.onionBefore.value) || 0;
      els.onionBeforeOut.textContent = String(state.onion.before);
      persistOnion();
      drawPreview();
    });

    els.onionAfter.addEventListener('input', function () {
      state.onion.after = Number(els.onionAfter.value) || 0;
      els.onionAfterOut.textContent = String(state.onion.after);
      persistOnion();
      drawPreview();
    });

    els.onionOpacity.addEventListener('input', function () {
      state.onion.opacity = (Number(els.onionOpacity.value) || 30) / 100;
      els.onionOpacityOut.textContent = Math.round(state.onion.opacity * 100) + '%';
      persistOnion();
      drawPreview();
    });

    if (els.onionMode) {
      els.onionMode.addEventListener('change', function () {
        state.onion.mode = els.onionMode.value === 'frame' ? 'frame' : 'drawing';
        persistOnion();
        drawPreview();
        log('Onion skin: por ' + (state.onion.mode === 'frame' ? 'frame' : 'desenho') + '.');
      });
    }

    if (els.onionMarkedOnly) {
      els.onionMarkedOnly.addEventListener('change', function () {
        state.onion.markedOnly = !!els.onionMarkedOnly.checked;
        persistOnion();
        drawPreview();
        log('Onion skin: ' + (state.onion.markedOnly ? 'somente marked drawings' : 'todos os desenhos') + '.', 'accent');
      });
    }

    if (els.onionBeforeColor) {
      els.onionBeforeColor.addEventListener('input', function () {
        state.onion.beforeColor = els.onionBeforeColor.value;
        if (els.onionBeforeSwatch) els.onionBeforeSwatch.style.background = state.onion.beforeColor;
        persistOnion();
        drawPreview();
      });
    }

    if (els.onionAfterColor) {
      els.onionAfterColor.addEventListener('input', function () {
        state.onion.afterColor = els.onionAfterColor.value;
        if (els.onionAfterSwatch) els.onionAfterSwatch.style.background = state.onion.afterColor;
        persistOnion();
        drawPreview();
      });
    }

    if (els.guideGrid) {
      els.guideGrid.addEventListener('change', function () {
        state.guides.grid = !!els.guideGrid.checked;
        persistGuides();
        drawPreview();
        log('Grid: ' + (state.guides.grid ? 'ON' : 'OFF') + '.');
      });
    }
    if (els.guideSpacing) {
      els.guideSpacing.addEventListener('input', function () {
        state.guides.spacing = clamp(Number(els.guideSpacing.value) || 64, 8, 512);
        updateGuidesUi();
        persistGuides();
        drawPreview();
      });
    }
    if (els.guideThirds) {
      els.guideThirds.addEventListener('change', function () {
        state.guides.thirds = !!els.guideThirds.checked;
        persistGuides();
        drawPreview();
        log('Guides thirds: ' + (state.guides.thirds ? 'ON' : 'OFF') + '.');
      });
    }
    if (els.guideCenter) {
      els.guideCenter.addEventListener('change', function () {
        state.guides.center = !!els.guideCenter.checked;
        persistGuides();
        drawPreview();
        log('Guide center: ' + (state.guides.center ? 'ON' : 'OFF') + '.');
      });
    }
    if (els.guideSafe) {
      els.guideSafe.addEventListener('change', function () {
        state.guides.safe = !!els.guideSafe.checked;
        persistGuides();
        drawPreview();
        log('Safe area: ' + (state.guides.safe ? 'ON' : 'OFF') + '.');
      });
    }
    if (els.guidePerspective) {
      els.guidePerspective.addEventListener('change', function () {
        state.guides.perspective = !!els.guidePerspective.checked;
        persistGuides();
        drawPreview();
        log('Perspective: ' + (state.guides.perspective ? 'ON' : 'OFF') + '.');
      });
    }
    if (els.guideHorizon) {
      els.guideHorizon.addEventListener('input', function () {
        state.guides.horizon = clamp((Number(els.guideHorizon.value) || 50) / 100, 0, 1);
        updateGuidesUi();
        persistGuides();
        drawPreview();
      });
    }
    if (els.guideVp1) {
      els.guideVp1.addEventListener('input', function () {
        state.guides.vp1 = clamp((Number(els.guideVp1.value) || 25) / 100, 0, 1);
        updateGuidesUi();
        persistGuides();
        drawPreview();
      });
    }
    if (els.guideVp2) {
      els.guideVp2.addEventListener('input', function () {
        state.guides.vp2 = clamp((Number(els.guideVp2.value) || 75) / 100, 0, 1);
        updateGuidesUi();
        persistGuides();
        drawPreview();
      });
    }

    function isEditableTarget(event) {
      var tag = (event.target && event.target.tagName) || '';
      return /INPUT|SELECT|TEXTAREA/.test(tag) || (event.target && event.target.isContentEditable);
    }

    /* Toon Boom-inspired preset. Only active while this window has focus. */
    document.addEventListener('keydown', function (event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (isDesktop()) saveProject();
        return;
      }

      if (isEditableTarget(event)) return;

      var key = event.key;
      var lower = key.toLowerCase();

      if (state.polyline.active && key === 'Enter' && !event.ctrlKey && !event.altKey) {
        event.preventDefault();
        finishPolyline(false);
        return;
      }

      if (event.ctrlKey || event.metaKey) {
        if (lower === 'a' && (state.tool === 'select' || state.tool === 'vertex')) {
          event.preventDefault();
          selectAllArtwork();
          return;
        }
        if (lower === 'z') {
          event.preventDefault();
          if (event.shiftKey) redoStroke(); else undoStroke();
        } else if (lower === 'y') {
          event.preventDefault();
          redoStroke();
        } else if (lower === 'c') {
          event.preventDefault();
          copySelectedDrawing();
        } else if (lower === 'v') {
          event.preventDefault();
          pasteDrawing();
        } else if (lower === 'r' && !event.altKey) {
          event.preventDefault();
          addLayer();
        } else if (lower === 'l' && event.altKey) {
          event.preventDefault();
          toggleSelectedLayerLock();
        } else if (key === '1' || key === '2' || key === '3') {
          event.preventDefault();
          setOnionAfter(Number(key));
        }
        return;
      }

      if (event.altKey) {
        if (lower === 's') {
          event.preventDefault();
          setTool('select');
        } else if (lower === 'b') {
          event.preventDefault();
          setTool('brush');
        } else if (lower === 'e') {
          event.preventDefault();
          setTool('eraser');
        } else if (lower === 't') {
          event.preventDefault();
          setTool('cutter');
        } else if (key === '/') {
          event.preventDefault();
          setTool('pencil');
        } else if (lower === 'q') {
          event.preventDefault();
          setTool('vertex');
        } else if (lower === 'o') {
          event.preventDefault();
          toggleOnion();
        } else if (lower === 'r' && event.shiftKey) {
          event.preventDefault();
          addDrawing();
        } else if (lower === 'i') {
          event.preventDefault();
          setTool('paint');
        } else if (lower === 'c') {
          event.preventDefault();
          setTool('gap');
        } else if (lower === 'v') {
          event.preventDefault();
          setTool('stroke');
        } else if (lower === 'd' && event.shiftKey) {
          event.preventDefault();
          duplicateDrawing();
        } else if (lower === 'd') {
          event.preventDefault();
          setTool('eyedropper');
        }
        return;
      }

      if (event.shiftKey) {
        if (key === 'Enter') {
          event.preventDefault();
          togglePlay();
        } else if (lower === 'l') {
          event.preventDefault();
          toggleOnion();
        } else if (lower === 'm') {
          event.preventDefault();
          fitCamera();
        } else if (lower === 'g') {
          event.preventDefault();
          state.guides.grid = !state.guides.grid;
          updateGuidesUi();
          persistGuides();
          drawPreview();
          log('Grid: ' + (state.guides.grid ? 'ON' : 'OFF') + '.');
        } else if (lower === 'f') {
          event.preventDefault();
          if (!state.currentStroke) {
            toggleFlipView();
          }
        } else if (lower === 'n') {
          event.preventDefault();
          addLayer();
        } else if (key === '1' || key === '2' || key === '3') {
          event.preventDefault();
          setOnionBefore(Number(key));
        }
        return;
      }

      switch (key) {
        case 'ArrowLeft':
          event.preventDefault();
          if (nudgeWithTool(event.shiftKey ? -10 : -1, 0)) {
            return;
          }
          setCurrentFrame(state.currentFrame - 1);
          return;
        case 'ArrowRight':
          event.preventDefault();
          if (nudgeWithTool(event.shiftKey ? 10 : 1, 0)) {
            return;
          }
          setCurrentFrame(state.currentFrame + 1);
          return;
        case 'ArrowUp':
          if (nudgeWithTool(0, event.shiftKey ? -10 : -1)) {
            event.preventDefault();
          }
          return;
        case 'ArrowDown':
          if (nudgeWithTool(0, event.shiftKey ? 10 : 1)) {
            event.preventDefault();
          }
          return;
        case 'Home':
          event.preventDefault();
          setCurrentFrame(0);
          return;
        case 'End':
          event.preventDefault();
          setCurrentFrame(sceneDurationFrames() - 1);
          return;
        case 'Delete':
        case 'Backspace':
          event.preventDefault();
          if (state.tool === 'vertex' && state.selectedVertexIndex >= 0) {
            removeSelectedVertex();
          } else if ((state.tool === 'select' || state.tool === 'vertex') && state.selectedStrokeIndex >= 0) {
            deleteSelectedStroke();
          } else {
            deleteDrawing();
          }
          return;
        case 'F5':
          event.preventDefault();
          holdDrawing();
          return;
        case 'F6':
          event.preventDefault();
          addDrawing();
          return;
        case 'F7':
          event.preventDefault();
          deleteDrawing();
          return;
        case 'x':
        case 'X':
          event.preventDefault();
          setTimelineView(state.timelineView === 'xsheet' ? 'timeline' : 'xsheet');
          return;
        case 'Escape':
          event.preventDefault();
          cancelVertexDrag();
          cancelSelectionDrag();
          clearSelection();
          setTool('select', true);
          closeMenus();
          closeShortcuts();
          closeBrushDialog();
          closeTextDialog();
          return;
        default:
          break;
      }

      if (event.code === 'Space') {
        event.preventDefault();
        if (state.currentStroke) {
          if (!event.repeat && state.currentStroke._straight && state.currentStroke.points.length >= 2) {
            var a = state.currentStroke.points[0];
            var b = state.currentStroke.points[state.currentStroke.points.length - 1];
            var dx = b.x - a.x;
            var dy = b.y - a.y;
            if (Math.abs(dx) + Math.abs(dy) > 0.01) {
              state.currentStroke._angleLock = Math.atan2(dy, dx);
              log('Ângulo travado; solte Space para liberar.', 'accent');
            }
          }
          return;
        }
        togglePlay();
        return;
      }
      if (key === '[') {
        event.preventDefault();
        if (state.tool === 'vertex' && state.selectedVertexIndex >= 0) {
          adjustVertexWidth(-2);
        } else {
          adjustBrushSize(-2);
        }
        return;
      }
      if (key === ']') {
        event.preventDefault();
        if (state.tool === 'vertex' && state.selectedVertexIndex >= 0) {
          adjustVertexWidth(2);
        } else {
          adjustBrushSize(2);
        }
        return;
      }
      if (key === ',') {
        event.preventDefault();
        setCurrentFrame(state.currentFrame - 1);
        return;
      }
      if (key === '.') {
        event.preventDefault();
        setCurrentFrame(state.currentFrame + 1);
        return;
      }
      if (key === '+' || key === '=') {
        event.preventDefault();
        changeExposure(1);
        return;
      }
      if (key === '-' || key === '_') {
        event.preventDefault();
        changeExposure(-1);
        return;
      }
      if (key === '1' || key === '2' || key === '3') {
        event.preventDefault();
        els.exposure.value = key;
        setExposure(key);
        return;
      }

      if (lower === 'h' && !event.shiftKey) {
        event.preventDefault();
        setTool('pan');
        return;
      }
      if (lower === 'l' && state.tool === 'select') {
        event.preventDefault();
        setSelectionMode(state.selectionMode === 'marquee' ? 'lasso' : 'marquee');
        return;
      }
      if (lower === 'f') {
        event.preventDefault();
        goToAdjacentDrawing(-1);
        return;
      }
      if (lower === 'g') {
        event.preventDefault();
        goToAdjacentDrawing(1);
        return;
      }
      if (lower === 'm') {
        event.preventDefault();
        cycleDrawingMark();
        return;
      }
      if (lower === 'o') {
        event.preventDefault();
        centerOnSelection();
        return;
      }
      if (lower === 'a') {
        event.preventDefault();
        setSelectedLayerVisible(true);
        return;
      }
      if (lower === 'd') {
        event.preventDefault();
        setSelectedLayerVisible(false);
        return;
      }
      if (lower === 's' || lower === 'b' || lower === 'e') {
        if (!event.repeat) startTemporaryTool(lower);
      }
    });

    document.addEventListener('keyup', function (event) {
      if (event.code === 'Space' && state.currentStroke && state.currentStroke._angleLock != null) {
        state.currentStroke._angleLock = null;
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      var lower = event.key.toLowerCase();
      if (lower === 's' || lower === 'b' || lower === 'e') {
        endTemporaryTool(lower);
      }
    });

    loadPaletteState();
    loadLightTableState();
    renderPalette();

    if (els.currentColorInput) {
      els.currentColorInput.addEventListener('input', function () {
        setCurrentColor(els.currentColorInput.value);
      });
    }
    if (els.addSwatch) els.addSwatch.addEventListener('click', addPaletteSwatch);
    if (els.removeSwatch) els.removeSwatch.addEventListener('click', removePaletteSwatch);
    if (els.resetPalette) els.resetPalette.addEventListener('click', resetPalette);

    if (els.lightTableLayer) {
      els.lightTableLayer.addEventListener('change', function () {
        state.lightTable.layerId = els.lightTableLayer.value;
        state.lightTable.drawingName = '';
        saveLightTableState();
        renderLightTableUi();
        drawPreview();
      });
    }
    if (els.lightTableDrawing) {
      els.lightTableDrawing.addEventListener('change', function () {
        state.lightTable.drawingName = els.lightTableDrawing.value;
        saveLightTableState();
        drawPreview();
      });
    }
    if (els.lightTableEnabled) {
      els.lightTableEnabled.addEventListener('change', function () {
        state.lightTable.enabled = els.lightTableEnabled.checked;
        saveLightTableState();
        drawPreview();
      });
    }
    if (els.lightTableOpacity) {
      els.lightTableOpacity.addEventListener('input', function () {
        state.lightTable.opacity = clamp(Number(els.lightTableOpacity.value) / 100, 0.05, 0.8);
        if (els.lightTableOpacityOut) {
          els.lightTableOpacityOut.textContent = Math.round(state.lightTable.opacity * 100) + '%';
        }
        saveLightTableState();
        drawPreview();
      });
    }
    if (els.pinLightTable) {
      els.pinLightTable.addEventListener('click', function () {
        var layer = getSelectedLayer();
        var drawing = getSelectedDrawing();
        if (!layer || !drawing || layer.reference) {
          log('Light Table: selecione um desenho antes de fixar.', 'err');
          return;
        }
        state.lightTable.enabled = true;
        state.lightTable.layerId = layer.id;
        state.lightTable.drawingName = drawing.name;
        saveLightTableState();
        renderLightTableUi();
        drawPreview();
        log('Light Table: "' + drawing.name + '" fixado como referência.', 'ok');
      });
    }

    if (els.importImageFile) {
      els.importImageFile.addEventListener('change', function () {
        importImageFiles(els.importImageFile.files);
        els.importImageFile.value = '';
      });
    }

    document.addEventListener('dragover', function (event) {
      if (!event.dataTransfer) return;
      var types = event.dataTransfer.types || [];
      for (var i = 0; i < types.length; i++) {
        if (types[i] === 'Files') {
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
          return;
        }
      }
    });

    document.addEventListener('drop', function (event) {
      if (!event.dataTransfer) return;
      var files = event.dataTransfer.files;
      if (!files || !files.length) return;
      event.preventDefault();

      var images = Array.prototype.filter.call(files, function (file) {
        return file && (!file.type || /^image\//.test(file.type));
      });
      if (images.length) {
        importImageFiles(images);
      } else {
        log('Drop: solte arquivos de imagem (PNG/JPG).', 'err');
      }
    });

    try {
      var savedEngine = localStorage.getItem('ad.brushEngine');
      if (savedEngine === 'pixel' || savedEngine === 'vector') {
        state.brushEngine = savedEngine;
      }
    } catch (err) { /* ignore */ }

    try {
      var savedPaintMode = localStorage.getItem('ad.paintMode');
      if (savedPaintMode === 'unpainted') {
        state.paintMode = 'unpainted';
      } else if (savedPaintMode === 'unpaint') {
        state.paintMode = 'unpaint';
      } else if (savedPaintMode === 'ink') {
        state.paintMode = 'ink';
      }
    } catch (err) { /* ignore */ }

    try {
      var savedStabilizer = JSON.parse(localStorage.getItem('ad.stabilizer') || 'null');
      if (savedStabilizer && (savedStabilizer.mode === 'off' || savedStabilizer.mode === 'average' || savedStabilizer.mode === 'pulled')) {
        state.stabilizer.mode = savedStabilizer.mode;
        state.stabilizer.amount = clamp(Number(savedStabilizer.amount) || 6, 1, 24);
      }
    } catch (err) { /* ignore */ }

    try {
      var savedOnion = JSON.parse(localStorage.getItem('ad.onion') || 'null');
      if (savedOnion) {
        if (typeof savedOnion.enabled === 'boolean') {
          state.onion.enabled = savedOnion.enabled;
        }
        state.onion.before = clamp(Number(savedOnion.before) || 0, 0, 3);
        state.onion.after = clamp(Number(savedOnion.after) || 0, 0, 3);
        state.onion.opacity = clamp(Number(savedOnion.opacity) || 0.3, 0.05, 0.6);
        if (savedOnion.mode === 'frame' || savedOnion.mode === 'drawing') {
          state.onion.mode = savedOnion.mode;
        }
        if (typeof savedOnion.markedOnly === 'boolean') {
          state.onion.markedOnly = savedOnion.markedOnly;
        }
        if (/^#[0-9a-f]{6}$/i.test(savedOnion.beforeColor)) {
          state.onion.beforeColor = savedOnion.beforeColor;
        }
        if (/^#[0-9a-f]{6}$/i.test(savedOnion.afterColor)) {
          state.onion.afterColor = savedOnion.afterColor;
        }
      }
    } catch (err) { /* ignore */ }

    try {
      var savedGuides = JSON.parse(localStorage.getItem('ad.guides') || 'null');
      if (savedGuides) {
        state.guides.grid = !!savedGuides.grid;
        state.guides.spacing = clamp(Number(savedGuides.spacing) || 64, 8, 512);
        state.guides.thirds = !!savedGuides.thirds;
        state.guides.center = !!savedGuides.center;
        state.guides.safe = !!savedGuides.safe;
        state.guides.perspective = !!savedGuides.perspective;
        state.guides.horizon = isFinite(Number(savedGuides.horizon))
          ? clamp(Number(savedGuides.horizon), 0, 1)
          : 0.5;
        state.guides.vp1 = isFinite(Number(savedGuides.vp1))
          ? clamp(Number(savedGuides.vp1), 0, 1)
          : 0.25;
        state.guides.vp2 = isFinite(Number(savedGuides.vp2))
          ? clamp(Number(savedGuides.vp2), 0, 1)
          : 0.75;
      }
    } catch (err) { /* ignore */ }

    try {
      var savedView = localStorage.getItem('ad.timelineView');
      if (savedView === 'timeline' || savedView === 'xsheet') {
        state.timelineView = savedView;
      }
      var savedExposureMode = localStorage.getItem('ad.exposureMode');
      if (savedExposureMode === 'insert' || savedExposureMode === 'overwrite') {
        state.exposureMode = savedExposureMode;
      }
    } catch (err) { /* ignore */ }

    setBrushEngine(state.brushEngine, true);
    updateStabilizerUi();
    updateOnionUi();
    updateGuidesUi();
    updateFlipUi();
    initLayout();
    applyTimelineView();
    updateExposureModeButton();
    startCompSyncPolling();
    startCompPreviewPolling();
    startBridgePolling();
    if (els.paintMode) els.paintMode.value = state.paintMode;
    updateSelectionModeUi();
    renderBrushGrid('');
    els.toolLabel.textContent = 'Select';
    log('Animation Desk 0.3 — prototype', 'accent');
    log('Atalhos (preset Toon Boom): Alt+S/B/E ferramentas, F/G desenho anterior/próximo, ,/. frame, F5/F6/F7 exposição/novo/deletar, Alt+O onion. Help → Keyboard Shortcuts.');
    log('Timeline: clique e arraste para scrubbar o playhead.');
    log('Desenho: selecione um desenho, clique no pincel (✎) e desenhe na Camera View. Ctrl+Z desfaz o traço.');

    // Debug hook para inspecionar o manifest sem criar a comp.
    window.__AD_SAVE_PROJECT__ = saveProject;
    window.__AD_RELOAD_PROJECT__ = loadProject;
    window.__AD_OPEN_BRUSHES__ = openBrushes;
    window.__AD_LOAD_ABR_PATH__ = loadAbrFromPath;
    window.__AD_SELECT_BRUSH__ = selectBrush;
    window.__AD_SET_ENGINE__ = setBrushEngine;
