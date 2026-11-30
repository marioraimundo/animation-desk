/* Animation Desk — host ExtendScript (protótipo 0.3)
 * Cria uma comp master com um precomp por camada.
 */

function ad_ping() {
    try {
        var projectName = app.project ? app.project.name : "(sem projeto)";
        return "OK|" + app.version + "|" + projectName;
    } catch (e) {
        return "ERR|" + e.toString();
    }
}

function ad_sanitizeName(value) {
    var name = String(value == null ? "" : value);
    name = name.replace(/[\\\/:\*\?"<>\|]/g, "_");
    name = name.replace(/[\t\r\n]/g, " ");
    name = name.replace(/^\s+|\s+$/g, "");
    if (!name) name = "Layer";
    if (name.length > 60) name = name.substring(0, 60);
    return name;
}

function ad_uniqueCompName(base) {
    var root = ad_sanitizeName(base || "AD_Scene");
    var name = root;
    var i = 2;
    var exists = true;

    while (exists) {
        exists = false;
        for (var j = 1; j <= app.project.numItems; j++) {
            var item = app.project.item(j);
            if (item instanceof CompItem && item.name === name) {
                exists = true;
                break;
            }
        }
        if (exists) {
            name = root + "_" + i;
            i++;
        }
    }
    return name;
}

function ad_readManifest(manifestPath) {
    var file = new File(manifestPath);
    if (!file.exists) {
        return { error: "Manifest não encontrado: " + manifestPath };
    }

    file.encoding = "UTF-8";
    file.open("r");
    if (!file.isOpen) {
        return { error: "Não consegui abrir o manifest: " + manifestPath };
    }

    var version = file.readln();
    if (version !== "V1") {
        file.close();
        return { error: "Versão de manifest inválida: " + version };
    }

    var meta = null;
    var layers = [];
    var byId = {};

    while (!file.eof) {
        var line = file.readln();
        if (!line || line.length === 0) continue;

        var parts = line.split("\t");
        var kind = parts[0];

        if (kind === "C") {
            meta = {
                width: Number(parts[1]) || 1280,
                height: Number(parts[2]) || 720,
                fps: Number(parts[3]) || 24,
                frameCount: Number(parts[4]) || 0,
                sceneName: parts[5] || "AD_Scene"
            };
        } else if (kind === "L") {
            var layer = {
                id: parts[1],
                name: parts[2] || "Layer",
                color: parts[3] || "#ff6b4a",
                visible: parts[4] === "1",
                locked: parts[5] === "1",
                drawings: []
            };
            layers.push(layer);
            byId[layer.id] = layer;
        } else if (kind === "D") {
            var owner = byId[parts[1]];
            if (owner) {
                owner.drawings.push({
                    name: parts[2] || "0001",
                    path: parts[3] || "",
                    duration: Number(parts[4]) || 1
                });
            }
        }
    }

    file.close();

    if (!meta) {
        return { error: "Manifest sem a linha de configuração (C)." };
    }
    if (!meta.fps || meta.fps <= 0) {
        return { error: "FPS inválido no manifest." };
    }
    if (!meta.frameCount || meta.frameCount <= 0) {
        return { error: "Duração inválida no manifest." };
    }

    return { meta: meta, layers: layers };
}

function ad_importFootage(file, cache) {
    var key = file.fsName;
    if (cache[key]) return cache[key];

    var importOptions = new ImportOptions(file);
    var footage = app.project.importFile(importOptions);
    footage.name = "AD_" + file.name;
    cache[key] = footage;
    return footage;
}

function ad_createScene(manifestPath) {
    var undoOpen = false;

    try {
        if (!app.project) {
            return "ERR|Nenhum projeto aberto no After Effects.";
        }

        var data = ad_readManifest(manifestPath);
        if (data.error) {
            return "ERR|" + data.error;
        }

        var meta = data.meta;
        var layers = data.layers || [];
        var fps = meta.fps;
        var compDuration = meta.frameCount / fps;

        app.beginUndoGroup("Animation Desk: Create Scene");
        undoOpen = true;

        var footageCache = {};
        var layerComps = [];
        var drawingCount = 0;
        var missingCount = 0;

        for (var i = 0; i < layers.length; i++) {
            var layerDef = layers[i];
            var layerComp = app.project.items.addComp(
                ad_uniqueCompName("AD_Layer_" + layerDef.name),
                meta.width,
                meta.height,
                1,
                compDuration,
                fps
            );
            layerComp.bgColor = [0.08, 0.09, 0.12];

            var cursor = 0;
            for (var j = 0; j < layerDef.drawings.length; j++) {
                var drawing = layerDef.drawings[j];
                var duration = Math.max(1, Math.round(drawing.duration || 1));

                if (drawing.path) {
                    var file = new File(drawing.path);
                    if (file.exists) {
                        var footage = ad_importFootage(file, footageCache);
                        var drawingLayer = layerComp.layers.add(footage);
                        drawingLayer.name = layerDef.name + "_" + drawing.name;
                        drawingLayer.inPoint = cursor / fps;
                        drawingLayer.outPoint = (cursor + duration) / fps;
                        drawingLayer.startTime = 0;

                        var marker = new MarkerValue(drawing.name);
                        layerComp.markerProperty.setValueAtTime(cursor / fps, marker);
                        drawingCount++;
                    } else {
                        missingCount++;
                    }
                }

                cursor += duration;
            }

            layerComps.push({ def: layerDef, comp: layerComp });
        }

        var master = app.project.items.addComp(
            ad_uniqueCompName(meta.sceneName || "AD_Scene"),
            meta.width,
            meta.height,
            1,
            compDuration,
            fps
        );
        master.bgColor = [0.08, 0.09, 0.12];

        var paper = master.layers.addSolid(
            [1, 1, 1],
            "AD_Paper",
            meta.width,
            meta.height,
            1
        );
        paper.locked = true;
        paper.moveToEnd();

        // Adiciona de baixo para cima para a primeira layer ficar no topo.
        for (var k = layerComps.length - 1; k >= 0; k--) {
            var entry = layerComps[k];
            var masterLayer = master.layers.add(entry.comp);
            masterLayer.name = entry.def.name;
            masterLayer.inPoint = 0;
            masterLayer.outPoint = compDuration;
            masterLayer.enabled = entry.def.visible;
            masterLayer.locked = entry.def.locked;
        }

        master.workAreaStart = 0;
        master.workAreaDuration = compDuration;
        master.openInViewer();

        app.endUndoGroup();
        undoOpen = false;

        return "OK|scene=" + master.name +
            "|layers=" + layerComps.length +
            "|drawings=" + drawingCount +
            "|missing=" + missingCount +
            "|duration=" + master.duration.toFixed(3);
    } catch (e) {
        if (undoOpen) {
            try { app.endUndoGroup(); } catch (e2) { /* ignore */ }
        }
        return "ERR|" + e.toString();
    }
}

/* ---- Bridge: auto-refresh + comp preview capture ---- */
/* Animation Desk Bridge - ExtendScript host.
   Invalidates the cached frames of every Animation Desk effect instance by
   bumping its internal "Refresh Token" parameter. */

function AD_pad4(value) {
  var text = String(value);
  while (text.length < 4) text = "0" + text;
  return text;
}

function AD_effectOnLayer(layer) {
  var parade = null;
  try {
    parade = layer.property("ADBE Effect Parade");
  } catch (err) {
    parade = null;
  }
  if (!parade) return null;

  for (var k = 1; k <= parade.numProperties; k++) {
    var effect = parade.property(k);
    if (effect && String(effect.matchName) === "ADBE AnimationDesk") return effect;
  }
  return null;
}

function AD_findEffectLayer(comp) {
  for (var i = 1; i <= comp.numLayers; i++) {
    var layer = comp.layer(i);
    if (AD_effectOnLayer(layer)) return layer;
  }
  return null;
}

function AD_compHasEffect(comp) {
  return !!AD_findEffectLayer(comp);
}

function AD_captureCompPreview(projectDir, maxFrames) {
  try {
    return AD_captureCompPreviewInner(projectDir, maxFrames);
  } catch (errAll) {
    return "exception:" + errAll.toString() + ":" + (errAll.line || 0);
  }
}

function AD_captureCompPreviewInner(projectDir, maxFrames) {
  if (!app.project) return "no-project";
  if (!projectDir) return "no-dir";

  var comp = app.project.activeItem;
  if (!comp || !(comp instanceof CompItem) || !AD_compHasEffect(comp)) {
    comp = null;
    for (var i = 1; i <= app.project.numItems; i++) {
      var item = app.project.item(i);
      if (item && (item instanceof CompItem) && AD_compHasEffect(item)) {
        comp = item;
        break;
      }
    }
  }
  if (!comp) return "no-comp";

  var effectLayer = AD_findEffectLayer(comp);
  var hiddenLayers = [];
  if (effectLayer) {
    // O preview deve mostrar apenas o que está ABAIXO do sólido com o efeito.
    for (var hiddenIndex = 1; hiddenIndex <= effectLayer.index; hiddenIndex++) {
      var hiddenLayer = comp.layer(hiddenIndex);
      hiddenLayers.push({ layer: hiddenLayer, enabled: hiddenLayer.enabled });
      hiddenLayer.enabled = false;
    }
  }

  var folder = new Folder(projectDir + "/preview");
  if (!folder.exists && !folder.create()) {
    for (var restoreFail = 0; restoreFail < hiddenLayers.length; restoreFail++) {
      hiddenLayers[restoreFail].layer.enabled = hiddenLayers[restoreFail].enabled;
    }
    return "no-folder";
  }

  var oldFiles = folder.getFiles("frame*");
  for (var f = 0; f < oldFiles.length; f++) {
    try { oldFiles[f].remove(); } catch (err) { /* ignore */ }
  }

  var fps = comp.frameRate || 24;
  var totalFrames = Math.max(1, Math.round(comp.duration * fps));
  var limit = Math.round(Number(maxFrames) || 120);
  if (limit < 1) limit = 120;
  var step = Math.max(1, Math.ceil(totalFrames / limit));

  var frames = [];
  var failures = 0;
  var errors = [];
  var savedIndex = 0;

  try {
    for (var frame = 0; frame < totalFrames; frame += step) {
      var name = "frame_" + AD_pad4(savedIndex + 1) + ".png";
      var file = new File(folder.fsName + "/" + name);
      var ret = null;

      try {
        ret = comp.saveFrameToPng(frame / fps, file);
      } catch (errSave) {
        if (errors.length < 4) errors.push(frame + ":ex:" + errSave.toString());
      }

      for (var attempt = 0; attempt < 60 && !file.exists; attempt++) {
        try { $.sleep(25); } catch (errSleep) { /* ignore */ }
      }

      if (file.exists) {
        frames.push({ file: name, duration: step, frame: frame });
        savedIndex++;
      } else {
        failures++;
        if (errors.length < 4) errors.push(frame + ":ret=" + ret + ":exists=" + file.exists);
      }
    }
  } finally {
    for (var restore = 0; restore < hiddenLayers.length; restore++) {
      hiddenLayers[restore].layer.enabled = hiddenLayers[restore].enabled;
    }
  }

  if (!frames.length) return "capture-failed" + (errors.length ? ":" + errors.join("|") : "");

  var meta = {
    width: comp.width,
    height: comp.height,
    fps: fps,
    frameStep: step,
    frameCount: frames.length,
    compName: comp.name,
    captureFrames: totalFrames,
    failures: 0,
    capturedAt: new Date().getTime(),
    frames: frames
  };

  var metaFile = new File(folder.fsName + "/preview.json");
  metaFile.encoding = "UTF-8";
  if (!metaFile.open("w")) return "meta-failed";
  metaFile.write(JSON.stringify(meta));
  metaFile.close();

  return "ok:" + frames.length + ":1:" + failures + (errors.length ? ":" + errors.join("|") : "");
}

function AD_ping() {
  var items = app.project ? app.project.numItems : -1;
  var file = app.project && app.project.file ? app.project.file.name : "sem-projeto";
  return "pong " + app.version + " | " + file + " | items=" + items;
}

function AD_findRefreshParam(effect) {
  var direct = null;
  try {
    direct = effect.property("Refresh Token (internal)");
  } catch (err) {
    direct = null;
  }
  if (direct) return direct;

  // The token lives inside a collapsed "Advanced (bridge)" group.
  var groupNames = ["Advanced (bridge)", "Advanced"];
  for (var g = 0; g < groupNames.length; g++) {
    var group = null;
    try {
      group = effect.property(groupNames[g]);
    } catch (err2) {
      group = null;
    }
    if (!group) continue;
    try {
      var inner = group.property("Refresh Token (internal)");
      if (inner) return inner;
    } catch (err3) {
      /* try next */
    }
  }

  // Last resort: any nested property group containing the token.
  for (var i = 1; i <= effect.numProperties; i++) {
    var prop = effect.property(i);
    if (!prop || !prop.numProperties) continue;
    try {
      var nested = prop.property("Refresh Token (internal)");
      if (nested) return nested;
    } catch (err4) {
      /* keep scanning */
    }
  }

  return null;
}

function AD_refreshEffects() {
  if (!app.project) return 0;

  var count = 0;
  var errors = 0;
  var comps = 0;
  var fxSeen = 0;
  var names = [];

  app.beginUndoGroup("Animation Desk refresh");

  for (var i = 1; i <= app.project.numItems; i++) {
    var item = app.project.item(i);
    if (!item || !(item instanceof CompItem)) continue;
    comps++;

    for (var j = 1; j <= item.numLayers; j++) {
      var layer = item.layer(j);
      if (!layer) continue;

      var parade = null;
      try {
        parade = layer.property("ADBE Effect Parade");
      } catch (err) {
        parade = null;
      }
      if (!parade) continue;

      for (var k = 1; k <= parade.numProperties; k++) {
        var effect = parade.property(k);
        if (!effect) continue;
        fxSeen++;
        if (names.length < 6) names.push(String(effect.matchName));
        if (String(effect.matchName) !== "ADBE AnimationDesk") continue;

        var token = AD_findRefreshParam(effect);
        if (!token) {
          errors++;
          continue;
        }

        try {
          var value = Number(token.value);
          if (isNaN(value)) value = 0;
          var next = value >= 100 ? 0 : value + 1;
          token.setValue(next);
          count++;
        } catch (err2) {
          errors++;
        }
      }
    }
  }

  app.endUndoGroup();

  if (count === 0) {
    var types = [];
    var total = app.project ? app.project.numItems : -1;
    if (app.project) {
      for (var t = 1; t <= total && types.length < 5; t++) {
        try {
          types.push(String(app.project.item(t).typeName));
        } catch (e) {
          types.push("err");
        }
      }
    }
    return "0|items=" + total + "|comps=" + comps + "|fx=" + fxSeen + "|types=" + types.join(",");
  }
  return errors > 0 ? count + " (" + errors + " erro(s))" : String(count);
}



