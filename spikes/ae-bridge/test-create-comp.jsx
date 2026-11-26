/* Animation Desk — teste de bridge AE (Fase 0)
 *
 * O que faz:
 *  - Lê os PNGs de ./frames (gerados por generate-frames.ps1)
 *  - Cria uma comp 1280x720, 24 fps
 *  - Importa cada PNG e cria um layer com exposição de 2 frames (2s)
 *  - Adiciona markers no início de cada desenho
 *  - Escreve um relatório em ./last-run.txt
 *
 * Como rodar:
 *  1. Abra um projeto NOVO e vazio no After Effects (não rode no projeto de produção).
 *  2. File > Scripts > Run Script File... > selecione este arquivo.
 */

(function () {
    var scriptFile = new File($.fileName);
    var baseFolder = scriptFile.parent;
    var framesFolder = new Folder(baseFolder.fsName + "/frames");
    var logFile = new File(baseFolder.fsName + "/last-run.txt");

    function writeLog(lines) {
        try {
            logFile.encoding = "UTF-8";
            logFile.open("w");
            for (var i = 0; i < lines.length; i++) {
                logFile.writeln(lines[i]);
            }
            logFile.close();
        } catch (e) { /* ignore */ }
    }

    function pad4(n) {
        var s = String(n);
        while (s.length < 4) s = "0" + s;
        return s;
    }

    function sortFilesByName(files) {
        // Insertion sort para evitar dependência do comparator do ExtendScript.
        for (var i = 1; i < files.length; i++) {
            var current = files[i];
            var j = i - 1;
            while (j >= 0 && files[j].name > current.name) {
                files[j + 1] = files[j];
                j--;
            }
            files[j + 1] = current;
        }
        return files;
    }

    var lines = [];
    lines.push("Animation Desk — AE bridge test");
    lines.push("Data: " + (new Date()).toString());
    lines.push("AE: " + app.version);
    lines.push("Script: " + scriptFile.fsName);
    lines.push("Frames: " + framesFolder.fsName);

    if (!app.project) {
        alert("Abra um projeto no After Effects antes de rodar este script.");
        return;
    }

    if (!framesFolder.exists) {
        alert("Pasta de frames não encontrada:\n" + framesFolder.fsName +
              "\n\nRode generate-frames.ps1 primeiro.");
        return;
    }

    var files = sortFilesByName(framesFolder.getFiles("*.png"));
    if (!files || files.length === 0) {
        alert("Nenhum PNG encontrado em:\n" + framesFolder.fsName);
        return;
    }

    var fps = 24;
    var exposureFrames = 2; // 2s: cada desenho dura 2 frames
    var frameDuration = 1 / fps;
    var compDuration = (files.length * exposureFrames) / fps;

    var undoOpen = false;
    try {
        app.beginUndoGroup("Animation Desk: Build Bridge Test Comp");
        undoOpen = true;

        var comp = app.project.items.addComp(
            "AD_Bridge_Test",
            1280,
            720,
            1,
            compDuration,
            fps
        );
        comp.bgColor = [0.08, 0.09, 0.12];

        // Fundo branco (papel) no final da pilha.
        var background = comp.layers.addSolid([1, 1, 1], "AD_Background", 1280, 720, 1);
        background.locked = true;
        background.moveToEnd();

        // Adiciona em ordem reversa para o frame 0001 ficar no topo.
        for (var i = files.length - 1; i >= 0; i--) {
            var importOptions = new ImportOptions(files[i]);
            var footage = app.project.importFile(importOptions);
            footage.name = "AD_frame_" + pad4(i + 1);

            var layer = comp.layers.add(footage);
            var start = (i * exposureFrames) * frameDuration;
            var end = ((i + 1) * exposureFrames) * frameDuration;

            layer.name = "AD_" + pad4(i + 1);
            layer.inPoint = start;
            layer.outPoint = end;
            layer.startTime = 0;

            var marker = new MarkerValue("frame_" + pad4(i + 1));
            comp.markerProperty.setValueAtTime(start, marker);

            lines.push(
                "layer " + pad4(i + 1) +
                " | in=" + start.toFixed(4) +
                " | out=" + end.toFixed(4) +
                " | source=" + footage.name
            );
        }

        app.endUndoGroup();
        undoOpen = false;

        lines.push("OK");
        lines.push("comp=" + comp.name);
        lines.push("layers=" + comp.numLayers);
        lines.push("duration=" + comp.duration);
        lines.push("fps=" + comp.frameRate);
        writeLog(lines);

        comp.openInViewer();
        alert(
            "OK — comp criada.\n\n" +
            "Nome: " + comp.name + "\n" +
            "Layers: " + comp.numLayers + "\n" +
            "Duração: " + comp.duration + " s\n" +
            "FPS: " + comp.frameRate + "\n\n" +
            "Relatório: " + logFile.fsName
        );
    } catch (e) {
        if (undoOpen) {
            try { app.endUndoGroup(); } catch (e2) { /* ignore */ }
        }
        lines.push("ERRO: " + e.toString());
        writeLog(lines);
        alert("Erro no teste:\n" + e.toString() + "\n\nLog: " + logFile.fsName);
    }
}());
