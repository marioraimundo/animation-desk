/* Animation Desk — valida que o efeito muda por frame (playback)
 *
 * Le fps/frameCount do project.tsv e salva 4 frames espalhados pela animacao.
 * O watcher scripts/watch-install-and-validate.ps1 compara os hashes.
 */
(function () {
    var outDir = Folder.myDocuments.fsName + "/AnimationDesk";
    var logFile = new File(outDir + "/ae-playback-validation.txt");

    function log(text) {
        logFile.open("a");
        logFile.writeln(text);
        logFile.close();
    }

    logFile.open("w");
    logFile.writeln("START " + new Date().toString());
    logFile.writeln("AE " + app.version);
    logFile.close();

    try {
        var fps = 24;
        var frameCount = 48;

        var manifest = new File(outDir + "/project/project.tsv");
        if (manifest.exists) {
            manifest.open("r");
            while (!manifest.eof) {
                var line = manifest.readln();
                var parts = line.split("\t");
                if (parts[0] === "C" && parts.length >= 5) {
                    fps = parseFloat(parts[3]) || 24;
                    frameCount = parseInt(parts[4], 10) || 48;
                    break;
                }
            }
            manifest.close();
        }
        log("MANIFEST fps=" + fps + " frames=" + frameCount);

        var duration = frameCount / fps;
        if (duration < 1 / fps) duration = 1 / fps;

        if (app.project) {
            app.project.close(CloseOptions.DO_NOT_SAVE_CHANGES);
        }
        app.newProject();

        var comp = app.project.items.addComp("AD_Playback_Test", 1280, 720, 1, duration, fps);
        var solid = comp.layers.addSolid([0.08, 0.09, 0.12], "AD_Solid", 1280, 720, 1);
        var fx = solid.property("ADBE Effect Parade").addProperty("ADBE AnimationDesk");

        var matchName = "?";
        try { matchName = fx.matchName; } catch (ignore) {}
        log("EFFECT " + (fx ? fx.name : "NULL") + " matchName=" + matchName);

        var times = [0, duration * 0.25, duration * 0.5, duration * 0.75];
        for (var i = 0; i < times.length; i++) {
            var t = times[i];
            if (t > duration - 1 / fps) {
                t = Math.max(0, duration - 1 / fps);
            }
            comp.time = t;
            var file = new File(outDir + "/ae-playback-" + i + ".png");
            comp.saveFrameToPng(t, file);
            var saved = new File(outDir + "/ae-playback-" + i + ".png");
            log("FRAME " + i + " time=" + t.toFixed(3) + " exists=" + saved.exists + " size=" + (saved.exists ? saved.length : 0));
        }

        app.project.close(CloseOptions.DO_NOT_SAVE_CHANGES);
        log("DONE");
    } catch (e) {
        log("ERROR " + e.toString() + " line=" + e.line);
    }

    app.quit();
}());
