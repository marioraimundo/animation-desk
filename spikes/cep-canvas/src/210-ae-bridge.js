  /* ------------------------------------------------------------ AE bridge */

  function evalScript(script) {
    return new Promise(function (resolve, reject) {
      if (!isCEP()) {
        reject(new Error('CEP indisponível.'));
        return;
      }
      window.__adobe_cep__.evalScript(script, function (result) {
        resolve(result);
      });
    });
  }

  function escapeForJsx(value) {
    return String(value)
      .replace(/\\/g, '\\\\')
      .replace(/"/g, '\\"')
      .replace(/\r?\n/g, ' ');
  }

  function pingAE() {
    if (!isCEP()) {
      els.aeStatus.textContent = 'Browser (no AE)';
      return;
    }
    evalScript('ad_ping()').then(function (result) {
      var text = String(result);
      if (text.indexOf('OK|') === 0) {
        var parts = text.split('|');
        els.aeStatus.textContent = 'AE ' + parts[1] + ' · ' + parts[2];
        log('Ping AE: ' + text, 'ok');
      } else {
        els.aeStatus.textContent = 'AE: erro';
        log('Ping AE: ' + text, 'err');
      }
    }).catch(function (err) {
      els.aeStatus.textContent = 'AE: sem resposta';
      log('Ping AE falhou: ' + err.message, 'err');
    });
  }

  function buildManifest() {
    var total = sceneDurationFrames();
    if (total <= 0) {
      throw new Error('A sequência está vazia.');
    }

    var lines = ['V1'];
    lines.push([
      'C',
      Math.round(state.width),
      Math.round(state.height),
      state.fps,
      total,
      sanitizeField(state.sceneName)
    ].join('\t'));

    state.layers.forEach(function (layer) {
      if (layer.reference) return;
      lines.push([
        'L',
        layer.id,
        sanitizeField(layer.name),
        layer.color,
        layer.visible ? 1 : 0,
        layer.locked ? 1 : 0,
        Math.round(layer.opacity === undefined ? 100 : layer.opacity),
        layer.blend || 'normal',
        layer.hideLines ? 1 : 0
      ].join('\t'));

      layer.drawings.forEach(function (drawing) {
        if (drawing.path && /[\t\r\n]/.test(drawing.path)) {
          throw new Error('Caminho inválido (tab/newline): ' + drawing.path);
        }
        lines.push([
          'D',
          layer.id,
          sanitizeField(drawing.name),
          drawing.path || '',
          Math.max(1, Math.round(drawing.duration))
        ].join('\t'));
      });
    });

    return lines.join('\n');
  }

  function roundCoord(value) {
    return Math.round((Number(value) || 0) * 100) / 100;
  }

  function serializeStroke(stroke) {
    var points = [];
    for (var i = 0; i < (stroke.points || []).length; i++) {
      var point = stroke.points[i];
      var savedPoint = {
        x: roundCoord(point.x),
        y: roundCoord(point.y),
        pressure: roundCoord(point.pressure)
      };
      if (point.in) {
        savedPoint.in = { x: roundCoord(point.in.x), y: roundCoord(point.in.y) };
      }
      if (point.out) {
        savedPoint.out = { x: roundCoord(point.out.x), y: roundCoord(point.out.y) };
      }
      if (Number(point.width) > 0) {
        savedPoint.width = roundCoord(point.width);
      }
      points.push(savedPoint);
    }

    return {
      tool: stroke.tool || 'brush',
      action: stroke.action || '',
      shape: stroke.shape || '',
      engine: stroke.engine || 'pixel',
      color: stroke.color || '#111111',
      size: Number(stroke.size) || 12,
      opacity: Number(stroke.opacity) || 1,
      brushId: stroke.brushId || 'round',
      spacing: Number(stroke.spacing) || 25,
      tipAngle: Number(stroke.tipAngle) || 0,
      roundness: Number(stroke.roundness) || 100,
      tolerance: Number(stroke.tolerance) || 0,
      gapClose: Number(stroke.gapClose) || 0,
      closed: !!stroke.closed,
      convertedFrom: stroke.convertedFrom || '',
      text: typeof stroke.text === 'string' ? stroke.text : '',
      fontSize: Math.max(8, Number(stroke.fontSize) || 48),
      rotation: Number(stroke.rotation) || 0,
      patchUrl: typeof stroke.patchUrl === 'string' ? stroke.patchUrl : '',
      bounds: stroke.bounds ? {
        x: roundCoord(stroke.bounds.x),
        y: roundCoord(stroke.bounds.y),
        w: roundCoord(stroke.bounds.w),
        h: roundCoord(stroke.bounds.h)
      } : null,
      points: points
    };
  }

  function normalizeStrokes(raw) {
    if (!Array.isArray(raw)) return [];

    return raw.filter(function (stroke) {
      return stroke && Array.isArray(stroke.points) && stroke.points.length;
    }).map(function (stroke) {
      var points = stroke.points.filter(function (point) {
        return point && isFinite(point.x) && isFinite(point.y);
      }).map(function (point) {
        var saved = {
          x: Number(point.x) || 0,
          y: Number(point.y) || 0,
          pressure: clamp(Number(point.pressure) || 0.5, 0.02, 1)
        };
        if (point.in && isFinite(point.in.x) && isFinite(point.in.y)) {
          saved.in = { x: Number(point.in.x), y: Number(point.in.y) };
        }
        if (point.out && isFinite(point.out.x) && isFinite(point.out.y)) {
          saved.out = { x: Number(point.out.x), y: Number(point.out.y) };
        }
        if (Number(point.width) > 0) {
          saved.width = Number(point.width);
        }
        return saved;
      });

      return {
        tool: (stroke.tool === 'eraser' || stroke.tool === 'paint' ||
          stroke.tool === 'shape' || stroke.tool === 'pencil' ||
          stroke.tool === 'gap' || stroke.tool === 'stroke' ||
          stroke.tool === 'polyline' || stroke.tool === 'text')
          ? stroke.tool
          : 'brush',
        action: stroke.action === 'fill' ? 'fill' : '',
        shape: (stroke.shape === 'line' || stroke.shape === 'rect' || stroke.shape === 'ellipse')
          ? stroke.shape
          : '',
        engine: stroke.engine === 'vector' ? 'vector' : 'pixel',
        color: stroke.color || '#111111',
        size: Math.max(1, Number(stroke.size) || 12),
        opacity: clamp(Number(stroke.opacity) || 1, 0.01, 1),
        brushId: stroke.brushId || 'round',
        spacing: Math.max(1, Number(stroke.spacing) || 25),
        tipAngle: Number(stroke.tipAngle) || 0,
        roundness: clamp(Number(stroke.roundness) || 100, 1, 100),
        tolerance: clamp(Number(stroke.tolerance) || 0, 0, 128),
        gapClose: clamp(Number(stroke.gapClose) || 0, 0, 3),
        closed: !!stroke.closed,
        convertedFrom: typeof stroke.convertedFrom === 'string' ? stroke.convertedFrom : '',
        text: typeof stroke.text === 'string' ? stroke.text : '',
        fontSize: Math.max(8, Number(stroke.fontSize) || 48),
        rotation: Number(stroke.rotation) || 0,
        patchUrl: typeof stroke.patchUrl === 'string' ? stroke.patchUrl : '',
        bounds: stroke.bounds ? {
          x: Number(stroke.bounds.x) || 0,
          y: Number(stroke.bounds.y) || 0,
          w: Math.max(1, Number(stroke.bounds.w) || 1),
          h: Math.max(1, Number(stroke.bounds.h) || 1)
        } : null,
        points: points
      };
    }).filter(function (stroke) {
      return stroke.points.length > 0;
    });
  }

  function buildStrokeData(baseMap) {
    var usedBrushes = {};

    var layers = state.layers.map(function (layer) {
      if (layer.reference) return null;
      return {
        id: layer.id,
        name: layer.name,
        drawings: layer.drawings.map(function (drawing) {
          var strokes = (drawing.strokes || []).map(function (stroke) {
            if (stroke.brushId && stroke.brushId !== 'round') {
              var tip = getBrushTip(stroke.brushId);
              if (tip && tip.dataUrl) {
                usedBrushes[tip.id] = {
                  id: tip.id,
                  name: tip.name,
                  width: tip.width,
                  height: tip.height,
                  spacing: tip.spacing,
                  angle: tip.angle,
                  roundness: tip.roundness,
                  dataUrl: tip.dataUrl
                };
              }
            }
            return serializeStroke(stroke);
          });

          return {
            name: drawing.name,
            duration: Math.max(1, Math.round(drawing.duration || 1)),
            mark: drawing.mark || '',
            base: (baseMap && baseMap[drawing.id]) || '',
            strokes: strokes
          };
        })
      };
    }).filter(Boolean);

    var brushes = Object.keys(usedBrushes).map(function (key) {
      return usedBrushes[key];
    });

    return {
      version: 1,
      sceneName: state.sceneName,
      width: Math.round(state.width),
      height: Math.round(state.height),
      fps: state.fps,
      layers: layers,
      brushes: brushes
    };
  }

  function variantPath(path, outPath) {
    var ext = path.extname(outPath);
    var base = path.basename(outPath, ext);
    var suffix = '__' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 1000);
    return path.join(path.dirname(outPath), base + suffix + ext);
  }

  function writeFileWithFallback(fs, path, outPath, data) {
    try {
      fs.writeFileSync(outPath, data);
      return outPath;
    } catch (err) {
      if (err.code !== 'EPERM' && err.code !== 'EACCES') throw err;
      var fallback = variantPath(path, outPath);
      fs.writeFileSync(fallback, data);
      return fallback;
    }
  }

  function writeBaseImage(drawing, baseDir, fileName, fs, path, BufferCtor) {
    var outPath = path.join(baseDir, fileName);
    var sourcePath = '';

    if (drawing.basePath && fs.existsSync(drawing.basePath)) {
      sourcePath = drawing.basePath;
    } else if (drawing.originalPath && fs.existsSync(drawing.originalPath)) {
      sourcePath = drawing.originalPath;
    }

    if (sourcePath) {
      if (path.resolve(sourcePath) === path.resolve(outPath)) {
        drawing.basePath = outPath;
        return 'base/' + fileName;
      }

      try {
        fs.copyFileSync(sourcePath, outPath);
        drawing.basePath = outPath;
        return 'base/' + fileName;
      } catch (err) {
        if (err.code !== 'EPERM' && err.code !== 'EACCES') throw err;

        // Avast/Norton pode bloquear sobrescrita de arquivos existentes.
        // Tenta um novo nome (criação é permitida) antes de desistir.
        try {
          var fallback = variantPath(path, outPath);
          fs.copyFileSync(sourcePath, fallback);
          drawing.basePath = fallback;
          return path.relative(path.dirname(baseDir), fallback).replace(/\\/g, '/');
        } catch (fallbackErr) {
          drawing.basePath = sourcePath;
          return sourcePath;
        }
      }
    }

    if (drawing.baseImage) {
      var canvas = document.createElement('canvas');
      canvas.width = state.width;
      canvas.height = state.height;
      drawImageFit(canvas.getContext('2d'), drawing.baseImage, canvas.width, canvas.height);
      var dataUrl = canvas.toDataURL('image/png');
      var png = BufferCtor.from(dataUrl.split(',')[1], 'base64');
      var written = writeFileWithFallback(fs, path, outPath, png);
      drawing.basePath = written;
      return path.relative(path.dirname(baseDir), written).replace(/\\/g, '/');
    }

    return '';
  }

  function readCompSettings(projectDir) {
    if (!hasNodeFs() || !projectDir) return null;
    try {
      var fs = getNode('fs');
      var path = getNode('path');
      var file = path.join(projectDir, 'comp.json');
      if (!fs.existsSync(file)) return null;
      var raw = String(fs.readFileSync(file, 'utf8')).replace(/^\uFEFF/, '');
      var data = JSON.parse(raw);
      var width = Math.round(Number(data.width));
      var height = Math.round(Number(data.height));
      var fps = Number(data.fps);
      if (!(width > 0) || !(height > 0) || !(fps > 0)) return null;
      return {
        width: width,
        height: height,
        fps: Math.round(fps * 1000) / 1000,
        durationFrames: Math.max(0, Math.round(Number(data.durationFrames) || 0))
      };
    } catch (err) {
      return null;
    }
  }

  function setFpsLocked(locked, settings) {
    if (!els.fps) return;
    els.fps.disabled = !!locked;
    els.fps.title = locked && settings
      ? 'Sincronizado com a comp do After Effects (' +
        settings.width + '×' + settings.height + ' @ ' + settings.fps + ' fps)'
      : '';
  }

  function applyCompSettings(settings, options) {
    options = options || {};
    if (!settings) return false;

    var changed = state.width !== settings.width ||
      state.height !== settings.height ||
      Math.abs(state.fps - settings.fps) > 0.001;

    state.width = settings.width;
    state.height = settings.height;
    state.fps = settings.fps;
    state.compDurationFrames = settings.durationFrames || 0;

    if (els.fps) {
      els.fps.value = String(Math.round(settings.fps * 1000) / 1000);
    }
    setFpsLocked(true, settings);

    if (changed) {
      setPreviewSize(state.width, state.height);
    }

    if (!options.silent) {
      if (changed) {
        renderAll();
      } else {
        updateLabels();
      }
    }

    return changed;
  }

  function startCompSyncPolling() {
    if (!hasNodeFs()) return;
    setInterval(function () {
      if (!window.__AD_APP_READY__) return;
      var dir = state.sourceFolder || getProjectDir();
      var settings = readCompSettings(dir);
      if (!settings) return;
      var changed = state.width !== settings.width ||
        state.height !== settings.height ||
        Math.abs(state.fps - settings.fps) > 0.001;
      if (!changed) return;
      applyCompSettings(settings, {});
      log('Settings sincronizadas com a comp do AE: ' +
        settings.width + '×' + settings.height + ' @ ' + settings.fps + ' fps.', 'accent');
    }, 3000);
  }

  var previewMetaMtime = 0;

  function removeCompPreviewLayer() {
    for (var i = state.layers.length - 1; i >= 0; i--) {
      if (state.layers[i].reference) {
        state.layers.splice(i, 1);
      }
    }
  }

  function loadCompPreviewLayer(projectDir, options) {
    options = options || {};
    if (!hasNodeFs() || !projectDir) return false;

    var fs;
    var path;
    try {
      fs = getNode('fs');
      path = getNode('path');
    } catch (err) {
      return false;
    }

    var metaPath = path.join(projectDir, 'preview', 'preview.json');
    if (!fs.existsSync(metaPath)) return false;

    var meta;
    try {
      meta = JSON.parse(String(fs.readFileSync(metaPath, 'utf8')).replace(/^\uFEFF/, ''));
      previewMetaMtime = fs.statSync(metaPath).mtimeMs;
    } catch (err) {
      return false;
    }
    if (!meta || !(meta.width > 0) || !(meta.height > 0)) return false;

    var frames = Array.isArray(meta.frames) && meta.frames.length ? meta.frames : null;
    if (!frames) {
      frames = [];
      var count = Math.max(0, Math.round(Number(meta.frameCount) || 0));
      for (var i = 0; i < count; i++) {
        frames.push({ file: 'frame_' + pad4(i + 1) + '.png', duration: 1 });
      }
    }

    removeCompPreviewLayer();

    var drawings = [];
    frames.forEach(function (entry, index) {
      var file = typeof entry === 'string' ? entry : entry.file;
      if (!file) return;
      var full = path.join(projectDir, 'preview', file);
      if (!fs.existsSync(full)) return;

      drawings.push({
        id: 'ref-' + index,
        name: pad4(index + 1),
        path: full,
        url: 'file:///' + full.replace(/\\/g, '/'),
        image: null,
        baseImage: null,
        originalPath: null,
        originalUrl: null,
        basePath: null,
        strokes: [],
        redoStack: [],
        history: [[]],
        historyIndex: 0,
        duration: Math.max(1, Math.round(Number(entry.duration) || 1)),
        mark: '',
        reference: true,
        canvas: null,
        width: meta.width,
        height: meta.height
      });
    });

    if (!drawings.length) return false;

    var layer = {
      id: 'ae-comp-preview',
      name: 'AE Comp Preview',
      color: '#7c8cff',
      visible: options.visible !== undefined ? !!options.visible : true,
      locked: true,
      opacity: options.opacity !== undefined ? options.opacity : 55,
      blend: 'normal',
      reference: true,
      drawings: drawings
    };
    state.layers.push(layer);

    drawings.forEach(function (drawing) {
      var image = new Image();
      image.onload = function () {
        drawing.image = image;
        drawPreview();
      };
      image.src = drawing.url;
    });

    if (!options.silent) {
      renderAll();
      log('Preview da comp: ' + drawings.length + ' frames (' + meta.width + '×' + meta.height +
        (meta.fps ? ' @ ' + meta.fps + ' fps' : '') + ').', 'accent');
    }

    return true;
  }

  function requestCompPreviewCapture() {
    if (!hasNodeFs()) return;
    try {
      var fs = getNode('fs');
      var path = getNode('path');
      var os = getNode('os');
      var dir = path.join(os.homedir(), 'AppData', 'Local', 'AnimationDesk');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(
        path.join(dir, 'preview-request.json'),
        JSON.stringify({
          token: Date.now(),
          projectDir: state.sourceFolder || getProjectDir()
        }),
        'utf8'
      );
      return true;
    } catch (err) {
      return false;
    }
  }

  function startCompPreviewPolling() {
    if (!hasNodeFs()) return;
    setInterval(function () {
      if (!window.__AD_APP_READY__) return;
      var dir = state.sourceFolder || getProjectDir();
      if (!dir) return;
      try {
        var fs = getNode('fs');
        var path = getNode('path');
        var metaPath = path.join(dir, 'preview', 'preview.json');
        if (!fs.existsSync(metaPath)) return;
        var mtime = fs.statSync(metaPath).mtimeMs;
        if (mtime === previewMetaMtime) return;
        loadCompPreviewLayer(dir, {});
      } catch (err) { /* ignore */ }
    }, 4000);
  }

  function captureCompPreviewNow(projectDir) {
    if (!isCEP()) {
      requestCompPreviewCapture();
      return;
    }

    var dir = projectDir || state.sourceFolder || getProjectDir();
    if (!dir) {
      log('Sem pasta de projeto para capturar o preview.', 'err');
      return;
    }

    log('Capturando preview da comp…', 'accent');
    evalScript('AD_captureCompPreview("' + escapeForJsx(dir) + '", 120)').then(function (result) {
      var text = String(result || '');
      if (text.indexOf('ok:') === 0) {
        loadCompPreviewLayer(dir, {});
        log('Preview capturado: ' + text.split(':')[1] + ' frame(s).', 'ok');
      } else {
        log('Falha no preview: ' + text, 'err');
      }
    });
  }

  function startBridgePolling() {
    if (!isCEP() || !hasNodeFs()) return;

    var fs;
    var path;
    var os;
    try {
      fs = getNode('fs');
      path = getNode('path');
      os = getNode('os');
    } catch (err) {
      return;
    }

    var tokenDir = path.join(os.homedir(), 'AppData', 'Local', 'AnimationDesk');
    var refreshPath = path.join(tokenDir, 'refresh.json');
    var requestPath = path.join(tokenDir, 'preview-request.json');
    var lastRefreshToken = null;
    var lastPreviewToken = null;

    setInterval(function () {
      try {
        if (fs.existsSync(refreshPath)) {
          var data = JSON.parse(String(fs.readFileSync(refreshPath, 'utf8')).replace(/^\uFEFF/, ''));
          if (data && data.token !== undefined) {
            if (lastRefreshToken === null) {
              lastRefreshToken = data.token;
            } else if (data.token !== lastRefreshToken) {
              lastRefreshToken = data.token;
              evalScript('AD_refreshEffects()').then(function (result) {
                log('Auto-refresh: ' + result + ' efeito(s) atualizado(s).', 'accent');
              });
            }
          }
        }

        if (fs.existsSync(requestPath)) {
          var request = JSON.parse(String(fs.readFileSync(requestPath, 'utf8')).replace(/^\uFEFF/, ''));
          if (request && request.token !== undefined) {
            if (lastPreviewToken === null) {
              lastPreviewToken = request.token;
              var requestedAt = Number(request.requestedAt || request.token) || 0;
              var fresh = !requestedAt || (Date.now() - requestedAt) < 10 * 60 * 1000;
              if (fresh && request.projectDir) {
                var previewMeta = path.join(request.projectDir, 'preview', 'preview.json');
                if (!fs.existsSync(previewMeta)) {
                  captureCompPreviewNow(request.projectDir);
                }
              }
            } else if (request.token !== lastPreviewToken) {
              lastPreviewToken = request.token;
              if (request.projectDir) captureCompPreviewNow(request.projectDir);
            }
          }
        }
      } catch (err2) { /* ignore */ }
    }, 900);
  }

  function saveProject() {
    if (!isDesktop()) {
      log('Save Project só funciona no companion app.', 'err');
      return null;
    }

    try {
      var fs = getNode('fs');
      var path = getNode('path');
      var os = getNode('os');
      var BufferCtor = getNode('buffer').Buffer;
      var projectDir = getProjectDir() || path.join(os.homedir(), 'Documents', 'AnimationDesk', 'project');
      var framesDir = path.join(projectDir, 'frames');
      var baseDir = path.join(projectDir, 'base');
      fs.mkdirSync(framesDir, { recursive: true });
      fs.mkdirSync(baseDir, { recursive: true });

      var cacheFrames = false;
      var firstLayer = state.layers[0];
      var firstDrawing = firstLayer && firstLayer.drawings[0];
      var firstStem = firstLayer && firstDrawing
        ? sanitizeFileName(firstLayer.name) + '_' + sanitizeFileName(firstDrawing.name) + '.png'
        : '';
      var probePath = firstStem ? path.join(framesDir, firstStem) : '';

      if (probePath && fs.existsSync(probePath)) {
        var probeFd = null;
        try {
          probeFd = fs.openSync(probePath, 'r+');
          fs.closeSync(probeFd);
          probeFd = null;
        } catch (probeErr) {
          if (probeErr.code === 'EPERM' || probeErr.code === 'EACCES') {
            cacheFrames = true;
          } else {
            throw probeErr;
          }
        } finally {
          if (probeFd !== null) {
            try { fs.closeSync(probeFd); } catch (closeErr) { /* ignore */ }
          }
        }
      }

      if (cacheFrames) {
        framesDir = path.join(
          os.homedir(),
          'AppData',
          'Local',
          'AnimationDesk',
          'frames-cache',
          hashString(projectDir)
        );
        fs.mkdirSync(framesDir, { recursive: true });
        log('Antivírus bloqueou a pasta do projeto; frames serão gravados em cache: ' + framesDir, 'accent');
      }

      var saved = [];
      var baseMap = {};
      var fallbackFrames = 0;
      state.layers.forEach(function (layer) {
        if (layer.reference) return;
        layer.drawings.forEach(function (drawing) {
          var fileStem = sanitizeFileName(layer.name) + '_' + sanitizeFileName(drawing.name) + '.png';
          var outPath = path.join(framesDir, fileStem);
          var baseRel = writeBaseImage(
            drawing,
            baseDir,
            fileStem,
            fs,
            path,
            BufferCtor
          );
          if (baseRel) baseMap[drawing.id] = baseRel;

          var sourcePath = drawing.path;
          if (sourcePath && /^file:\/\//i.test(sourcePath)) {
            sourcePath = fileUrlToPath(sourcePath);
          }

          if (!drawing.canvas && (drawing.strokes.length > 0 || drawing.baseImage)) {
            redrawDrawing(drawing);
          }

          if (drawing.canvas && (drawing.strokes.length > 0 || drawing.baseImage)) {
            var dataUrl = drawing.canvas.toDataURL('image/png');
            var written = writeFileWithFallback(
              fs,
              path,
              outPath,
              BufferCtor.from(dataUrl.split(',')[1], 'base64')
            );
            if (path.resolve(written) !== path.resolve(outPath)) fallbackFrames++;
            drawing.path = written;
            drawing.url = dataUrl;
            drawing.image = drawing.canvas;
            saved.push(written);
          } else if (sourcePath && fs.existsSync(sourcePath)) {
            if (path.resolve(sourcePath) !== path.resolve(outPath)) {
              try {
                fs.copyFileSync(sourcePath, outPath);
                drawing.path = outPath;
              } catch (err) {
                if (err.code !== 'EPERM' && err.code !== 'EACCES') throw err;
                var fallback = variantPath(path, outPath);
                fs.copyFileSync(sourcePath, fallback);
                drawing.path = fallback;
                fallbackFrames++;
              }
            } else {
              drawing.path = outPath;
            }
            saved.push(drawing.path);
          } else {
            drawing.path = '';
          }
        });
      });

      // The AE comp is the source of truth for width/height/fps.
      var compSettings = readCompSettings(projectDir);
      if (compSettings) {
        applyCompSettings(compSettings, { silent: true });
      } else {
        setFpsLocked(false);
      }

      var manifestPath = path.join(projectDir, 'project.tsv');
      fs.writeFileSync(manifestPath, buildManifest(), 'utf8');

      // Notify the After Effects CEP bridge (auto-refresh).
      try {
        var tokenDir = path.join(os.homedir(), 'AppData', 'Local', 'AnimationDesk');
        fs.mkdirSync(tokenDir, { recursive: true });
        fs.writeFileSync(
          path.join(tokenDir, 'refresh.json'),
          JSON.stringify({
            token: Date.now(),
            projectDir: projectDir,
            manifest: manifestPath
          }),
          'utf8'
        );
      } catch (tokenErr) {
        log('Aviso: não foi possível gravar o token de auto-refresh: ' + tokenErr.message, 'accent');
      }

      var strokesPath = path.join(projectDir, 'strokes.json');
      var strokeData = buildStrokeData(baseMap);
      fs.writeFileSync(strokesPath, JSON.stringify(strokeData, null, 2), 'utf8');

      state.sourceFolder = projectDir;

      updateLabels();

      log('Projeto salvo: ' + manifestPath, 'ok');
      log('Frames: ' + saved.length + ' em ' + framesDir, 'ok');
      if (fallbackFrames > 0) {
        log(fallbackFrames + ' frame(s) gravados com nome alternativo por bloqueio do antivírus. O manifest aponta para os novos arquivos.', 'accent');
      }
      log('Strokes: ' + strokesPath + ' (' + strokeData.brushes.length + ' brushes usados)', 'ok');
      window.__AD_APP_READY__ = true;

      // Mocha-like flow: close this UI and bring After Effects forward after saving.
      if (isDesktop() && window.process && Array.isArray(window.process.argv)) {
        var isTestRun = window.process.argv.some(function (arg) {
          return String(arg).indexOf('--test') === 0 || arg === '--open-xsheet';
        });
        if (!isTestRun) {
          try {
            getNode('electron').ipcRenderer.send('ad:finish-save');
          } catch (errIpc) { /* ignore */ }
        }
      }

      return {
        projectDir: projectDir,
        manifestPath: manifestPath,
        strokesPath: strokesPath,
        frames: saved.length,
        fallbackFrames: fallbackFrames,
        cacheFrames: cacheFrames,
        brushes: strokeData.brushes.length
      };
    } catch (err) {
      var hint = '';
      if (err && (err.code === 'EPERM' || err.code === 'EACCES')) {
        hint = ' Permissão negada: antivírus/Ransomware Shield (Avast/Norton) pode estar bloqueando o AnimationDesk.exe. Permita o executável ou use uma pasta fora de Documentos.';
      }
      log('Falha ao salvar o projeto: ' + err.message + hint, 'err');
      return { error: err.message, code: err.code };
    }
  }

  function loadProject() {
    return new Promise(function (resolve, reject) {
      if (!isDesktop()) {
        reject(new Error('not desktop'));
        return;
      }

      try {
        var fs = getNode('fs');
        var path = getNode('path');
        var projectDir = getProjectDir();
        var manifestPath = path.join(projectDir, 'project.tsv');

        if (!fs.existsSync(manifestPath)) {
          reject(new Error('project.tsv não encontrado'));
          return;
        }

        var text = fs.readFileSync(manifestPath, 'utf8');
        var lines = text.split(/\r?\n/);
        if (lines.length && lines[0].charCodeAt(0) === 0xFEFF) {
          lines[0] = lines[0].substring(1);
        }

        var manifest = {
          width: 1280,
          height: 720,
          fps: 24,
          sceneName: 'Animation Desk',
          layers: []
        };
        var byId = {};

        lines.forEach(function (line) {
          if (!line) return;
          var parts = line.split('\t');
          if (parts[0] === 'C' && parts.length >= 6) {
            manifest.width = Number(parts[1]) || 1280;
            manifest.height = Number(parts[2]) || 720;
            manifest.fps = Number(parts[3]) || 24;
            manifest.sceneName = parts[5] || 'Animation Desk';
          } else if (parts[0] === 'L' && parts.length >= 6) {
            var layer = {
              id: parts[1] || uid('layer'),
              name: parts[2] || 'Layer',
              color: parts[3] || '#ff6b4a',
              visible: parts[4] === '1',
              locked: parts[5] === '1',
              hideLines: parts[8] === '1',
              opacity: clamp(Number(parts[6]) || 100, 0, 100),
              blend: parts[7] || 'normal',
              drawings: []
            };
            manifest.layers.push(layer);
            byId[layer.id] = layer;
          } else if (parts[0] === 'D' && parts.length >= 5) {
            var owner = byId[parts[1]];
            if (owner) {
              owner.drawings.push({
                name: parts[2] || '0001',
                path: parts[3] || '',
                duration: Math.max(1, Number(parts[4]) || 1)
              });
            }
          }
        });

        if (!manifest.layers.length) {
          reject(new Error('manifest sem layers'));
          return;
        }

        var strokeMap = {};
        var projectBrushDefs = [];
        var strokesPath = path.join(projectDir, 'strokes.json');
        if (fs.existsSync(strokesPath)) {
          try {
            var strokeManifest = JSON.parse(fs.readFileSync(strokesPath, 'utf8'));
            (strokeManifest.layers || []).forEach(function (savedLayer) {
              (savedLayer.drawings || []).forEach(function (savedDrawing) {
                strokeMap[savedLayer.id + '/' + savedDrawing.name] = savedDrawing;
              });
            });
            projectBrushDefs = Array.isArray(strokeManifest.brushes) ? strokeManifest.brushes : [];
          } catch (err) {
            log('strokes.json inválido: ' + err.message + ' — carregando só os PNGs.', 'err');
          }
        }

        var loadPromises = [];
        var loadedProjectBrushes = [];

        projectBrushDefs.forEach(function (brush) {
          if (!brush || !brush.dataUrl) return;
          loadPromises.push(loadImage(brush.dataUrl).then(function (img) {
            loadedProjectBrushes.push({
              id: brush.id,
              name: brush.name || 'Project Brush',
              width: Number(brush.width) || img.naturalWidth,
              height: Number(brush.height) || img.naturalHeight,
              spacing: Math.max(1, Number(brush.spacing) || 25),
              angle: Number(brush.angle) || 0,
              roundness: clamp(Number(brush.roundness) || 100, 1, 100),
              dataUrl: brush.dataUrl,
              image: img
            });
          }).catch(function () {
            log('Brush do projeto não carregado: ' + (brush.name || brush.id), 'err');
          }));
        });

        manifest.layers.forEach(function (layer) {
          layer.drawings.forEach(function (drawing) {
            drawing.id = uid('draw');
            drawing.strokes = [];
            drawing.redoStack = [];
            drawing.canvas = null;
            drawing.image = null;
            drawing.url = null;
            drawing.baseImage = null;
            drawing.basePath = null;
            drawing.width = manifest.width;
            drawing.height = manifest.height;
            drawing.hasStrokeData = false;
            drawing.mark = '';

            var saved = strokeMap[layer.id + '/' + drawing.name] || null;
            if (saved && (saved.mark === 'key' || saved.mark === 'breakdown' || saved.mark === 'in-between')) {
              drawing.mark = saved.mark;
            }

            var rawPath = drawing.path || '';
            if (/^file:\/\//i.test(rawPath)) {
              rawPath = fileUrlToPath(rawPath);
            }
            var filePath = rawPath
              ? (path.isAbsolute(rawPath) ? rawPath : path.join(projectDir, rawPath))
              : '';

            drawing.originalPath = filePath || null;
            drawing.originalUrl = null;
            drawing.path = filePath || '';

            if (filePath && fs.existsSync(filePath)) {
              var buffer = fs.readFileSync(filePath);
              var dataUrl = 'data:image/png;base64,' + buffer.toString('base64');
              drawing.url = dataUrl;
              drawing.originalUrl = dataUrl;

              loadPromises.push(loadImage(dataUrl).then(function (img) {
                drawing.image = img;
                drawing.width = img.naturalWidth;
                drawing.height = img.naturalHeight;
                if (!saved) drawing.baseImage = img;
              }));
            }

            if (saved) {
              drawing.hasStrokeData = true;
              drawing.strokes = normalizeStrokes(saved.strokes);

              drawing.strokes.forEach(function (stroke) {
                if (stroke.tool === 'paint' && stroke.patchUrl && !patchImageCache[stroke.patchUrl]) {
                  loadPromises.push(loadImage(stroke.patchUrl).then(function (img) {
                    patchImageCache[stroke.patchUrl] = img;
                  }).catch(function () {
                    log('Patch de paint não carregado.', 'err');
                  }));
                }
              });

              if (saved.base) {
                var basePath = path.isAbsolute(saved.base)
                  ? saved.base
                  : path.join(projectDir, saved.base);

                if (fs.existsSync(basePath)) {
                  drawing.basePath = basePath;
                  var baseBuffer = fs.readFileSync(basePath);
                  var baseUrl = 'data:image/png;base64,' + baseBuffer.toString('base64');
                  loadPromises.push(loadImage(baseUrl).then(function (img) {
                    drawing.baseImage = img;
                    drawing.width = img.naturalWidth;
                    drawing.height = img.naturalHeight;
                  }));
                } else {
                  log('Base do desenho ausente: ' + basePath, 'err');
                  // Evita gravar o PNG composto (que já contém os strokes) como base
                  // e duplicar o desenho no próximo load.
                  if (drawing.strokes.length) drawing.originalPath = null;
                }
              }
            }
          });
        });

        Promise.all(loadPromises).then(function () {
          state.layers = manifest.layers;
          state.sceneName = manifest.sceneName;
          state.width = manifest.width;
          state.height = manifest.height;
          state.fps = manifest.fps;
          state.compDurationFrames = 0;

          var loadedCompSettings = readCompSettings(projectDir);
          if (loadedCompSettings) {
            state.width = loadedCompSettings.width;
            state.height = loadedCompSettings.height;
            state.fps = loadedCompSettings.fps;
            state.compDurationFrames = loadedCompSettings.durationFrames;
          }
          if (els.fps) {
            els.fps.value = String(Math.round(state.fps * 1000) / 1000);
            setFpsLocked(!!loadedCompSettings, loadedCompSettings);
          }
          state.sourceFolder = projectDir;
          state.selectedLayerId = state.layers[0].id;
          state.selectedDrawingIndex = state.layers[0].drawings.length ? 0 : -1;
          state.currentFrame = 0;
          state.layerSeq = state.layers.length + 1;

          loadCompPreviewLayer(projectDir, { silent: true });

          if (loadedProjectBrushes.length) {
            loadedProjectBrushes.forEach(function (brush) {
              var exists = state.brushLibrary.brushes.some(function (item) {
                return item.id === brush.id;
              });
              if (!exists) state.brushLibrary.brushes.push(brush);
            });
            state.brushLibrary.fileName = 'Project brushes';
            if (els.brushFileName) {
              els.brushFileName.textContent = 'Project brushes · ' +
                state.brushLibrary.brushes.length + ' brushes';
            }
          }

          state.layers.forEach(function (layer) {
            layer.drawings.forEach(function (drawing) {
              if (!drawing.hasStrokeData) {
                resetHistory(drawing);
                return;
              }
              if (drawing.strokes.length || drawing.baseImage) {
                redrawDrawing(drawing);
              } else {
                drawing.image = null;
              }
              resetHistory(drawing);
            });
          });

          setPreviewSize(state.width, state.height);
          resetView();
          els.emptyState.classList.add('hidden');
          updateLabels();
          renderBrushGrid(els.brushFilter ? els.brushFilter.value : '');
          updateBrushUi();
          renderAll();
          log('Projeto carregado: ' + manifestPath, 'ok');
          if (Object.keys(strokeMap).length) {
            log('Strokes restaurados: ' + Object.keys(strokeMap).length + ' desenhos.', 'ok');
          }
          window.__AD_APP_READY__ = true;
          resolve();
        }).catch(reject);
      } catch (err) {
        reject(err);
      }
    });
  }

  function createComp() {
    if (!isCEP()) {
      log('Create Comp só funciona dentro do After Effects.', 'err');
      return;
    }
    if (!state.layers.length || sceneDurationFrames() <= 0) {
      log('Carregue uma sequência antes de criar a comp.', 'err');
      return;
    }

    if (!window.confirm(
      'Isso vai criar uma comp no projeto ABERTO no After Effects.\n\n' +
      'Use um projeto de teste, não o de produção. Continuar?'
    )) {
      log('Criação de comp cancelada.');
      return;
    }

    var manifestPath;
    try {
      var fs = getNode('fs');
      var path = getNode('path');
      var os = getNode('os');
      var dir = path.join(os.homedir(), 'Documents', 'AnimationDesk', 'cache');
      fs.mkdirSync(dir, { recursive: true });
      manifestPath = path.join(dir, 'manifest-' + Date.now() + '.tsv');
      fs.writeFileSync(manifestPath, buildManifest(), 'utf8');
      log('Manifest: ' + manifestPath);
    } catch (err) {
      log('Falha ao gerar o manifest: ' + err.message, 'err');
      return;
    }

    els.createComp.disabled = true;
    log('Criando comp no AE...', 'accent');

    evalScript('ad_createScene("' + escapeForJsx(manifestPath) + '")').then(function (result) {
      var text = String(result);
      var ok = text.indexOf('OK|') === 0;
      log('Comp: ' + text, ok ? 'ok' : 'err');
    }).catch(function (err) {
      log('Create Comp falhou: ' + err.message, 'err');
    }).then(function () {
      els.createComp.disabled = false;
    });
  }

