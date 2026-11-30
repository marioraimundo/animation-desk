  /* ------------------------------------------------------------ loading */

  function applyExample() {
    log('Carregando exemplo...', 'accent');

    if (isCEP()) {
      try {
        var path = getNode('path');
        var extensionPath = getExtensionPath();
        if (!extensionPath) throw new Error('Não consegui descobrir a pasta da extensão.');
        var folder = path.join(extensionPath, 'example-frames');
        var entries = listPngEntries(folder);
        if (!entries.length) throw new Error('Nenhum PNG em ' + folder);
        loadEntries(entries).then(function (frames) {
          buildExampleScene(frames, folder);
        }).catch(function (err) {
          log('Falha ao carregar imagens: ' + err.message, 'err');
        });
      } catch (err) {
        log('Falha ao carregar exemplo: ' + err.message, 'err');
      }
      return;
    }

    if (isDesktop()) {
      try {
        var baseUrl = new URL('example-frames/', window.location.href);
        var folderPath = fileUrlToPath(baseUrl.href);
        var desktopEntries = listPngEntries(folderPath);
        if (!desktopEntries.length) throw new Error('Nenhum PNG em ' + folderPath);
        loadEntries(desktopEntries).then(function (frames) {
          buildExampleScene(frames, folderPath);
        }).catch(function (err) {
          log('Falha ao carregar imagens: ' + err.message, 'err');
        });
      } catch (err) {
        log('Falha ao carregar exemplo: ' + err.message, 'err');
      }
      return;
    }

    var base = new URL('example-frames/', window.location.href);
    var browserEntries = [];
    for (var i = 1; i <= EXAMPLE_COUNT; i++) {
      var fileName = 'frame_' + pad4(i) + '.png';
      browserEntries.push({
        name: fileName,
        path: base.href + fileName,
        url: base.href + fileName
      });
    }
    loadEntries(browserEntries).then(function (frames) {
      buildExampleScene(frames, null);
    }).catch(function (err) {
      log('Falha ao carregar exemplo: ' + err.message, 'err');
    });
  }

  function buildExampleScene(frames, folder) {
    if (!frames.length) {
      log('Nenhum frame no exemplo.', 'err');
      return;
    }

    var drawings = frames.map(function (frame, index) {
      return makeDrawingFromEntry(frame, pad4(index + 1), state.defaultExposure);
    });

    var layer = makeLayer('Character', LAYER_COLORS[0], drawings);
    state.layers = [layer];
    state.selectedLayerId = layer.id;
    state.selectedDrawingIndex = 0;
    state.currentFrame = 0;
    state.sceneName = 'Example';
    state.width = frames[0].width;
    state.height = frames[0].height;
    state.sourceFolder = folder;
    state.layerSeq = 2;

    setPreviewSize(state.width, state.height);
    resetView();
    els.emptyState.classList.add('hidden');
    renderAll();
    log('Exemplo carregado: 1 camada, ' + drawings.length + ' desenhos, ' + state.width + '×' + state.height + '.', 'ok');
    window.__AD_APP_READY__ = true;
  }

  function applyFolder(entries, folder) {
    if (!entries.length) {
      log('Nenhum PNG na pasta.', 'err');
      return;
    }

    loadEntries(entries).then(function (frames) {
      var drawings = frames.map(function (frame, index) {
        return makeDrawingFromEntry(frame, pad4(index + 1), state.defaultExposure);
      });

      var path = getNode('path');
      var folderName = path.basename(folder) || 'Sequence';
      var layer = makeLayer(folderName, LAYER_COLORS[0], drawings);

      state.layers = [layer];
      state.selectedLayerId = layer.id;
      state.selectedDrawingIndex = 0;
      state.currentFrame = 0;
      state.sceneName = folderName;
      state.width = frames[0].width;
      state.height = frames[0].height;
      state.sourceFolder = folder;
      state.layerSeq = 2;

      setPreviewSize(state.width, state.height);
      resetView();
      els.emptyState.classList.add('hidden');
      renderAll();
      log('Pasta carregada: ' + frames.length + ' desenhos em "' + folderName + '".', 'ok');
      window.__AD_APP_READY__ = true;
    }).catch(function (err) {
      log('Falha ao carregar imagens: ' + err.message, 'err');
    });
  }

  function createBlankProjectFromComp(settings) {
    if (!settings) return false;

    applyCompSettings(settings, { silent: true });
    var total = Math.max(1, Math.round(Number(settings.durationFrames) || state.fps || 24));
    var drawing = makeBlankDrawing('0001', total);
    var layer = makeLayer('Animation', LAYER_COLORS[0], [drawing]);

    state.layers = [layer];
    state.selectedLayerId = layer.id;
    state.selectedDrawingIndex = 0;
    state.currentFrame = 0;
    state.sceneName = 'Untitled';
    state.sourceFolder = getProjectDir();

    renderAll();
    window.__AD_APP_READY__ = true;
    log('Novo projeto vazio a partir da comp: ' + state.width + '×' + state.height +
      ' @ ' + state.fps + ' fps, ' + total + ' frames.', 'accent');
    return true;
  }

  function loadFolder() {
    if (!isCEP()) {
      log('Load Folder só funciona dentro do After Effects. No navegador, use Load Example.', 'err');
      return;
    }

    try {
      if (!window.cep || !window.cep.fs) throw new Error('window.cep.fs indisponível.');
      var result = window.cep.fs.showOpenDialog(
        false,
        true,
        'Selecione a pasta com os PNGs',
        '',
        ['png']
      );
      if (!result || result.err !== 0 || !result.data || !result.data.length) {
        log('Seleção cancelada.');
        return;
      }

      var folder = result.data[0];
      var entries = listPngEntries(folder);
      applyFolder(entries, folder);
    } catch (err) {
      log('Falha ao escolher pasta: ' + err.message, 'err');
    }
  }

