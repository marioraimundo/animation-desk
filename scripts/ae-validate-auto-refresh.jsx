/* Animation Desk — valida auto-refresh sem clicar em Reload
 *
 * Renderiza o frame 0.5s, esconde as layers no project.tsv, renderiza de novo
 * sem Reload e restaura o manifest. O efeito deve registrar a chamada em
 * %TEMP%\AnimationDesk-auto-refresh.log.
 */
(function () {
    var outDir = Folder.myDocuments.fsName + "/AnimationDesk";
    var logFile = new File(outDir + "/ae-auto-refresh.txt");

    function log(text) {
        logFile.open("a");
        logFile.writeln(text);
        logFile.close();
    }

    logFile.open("w");
    logFile.writeln("START " + new Date().toString());
    logFile.close();

    var manifestPath = outDir + "/project/project.tsv";
    var backupPath = outDir + "/project-auto-refresh-backup.tsv";
    var beforePng = new File(outDir + "/ae-ar-before.png");
    var afterPng = new File(outDir + "/ae-ar-after.png");
    var originalText = null;

    try {
        var manifest = new File(manifestPath);
        manifest.open("r");
        originalText = manifest.read();
        manifest.close();

        var backup = new File(backupPath);
        backup.open("w");
        backup.write(originalText);
        backup.close();

        if (app.project) {
            app.project.close(CloseOptions.DO_NOT_SAVE_CHANGES);
        }
        app.newProject();

        var comp = app.project.items.addComp("AD_AutoRefresh", 1280, 720, 1, 2, 24);
        var solid = comp.layers.addSolid([0.08, 0.09, 0.12], "AD_Solid", 1280, 720, 1);
        solid.property("ADBE Effect Parade").addProperty("ADBE AnimationDesk");

        comp.time = 0.5;
        comp.saveFrameToPng(0.5, beforePng);
        log("BEFORE exists=" + beforePng.exists + " size=" + (beforePng.exists ? beforePng.length : 0));

        var lines = originalText.split("\n");
        var modified = [];
        for (var i = 0; i < lines.length; i++) {
            var parts = lines[i].split("\t");
            if (parts[0] === "L" && parts.length >= 5) {
                parts[4] = "0";
                modified.push(parts.join("\t"));
            } else {
                modified.push(lines[i]);
            }
        }

        var writeManifest = new File(manifestPath);
        writeManifest.open("w");
        writeManifest.write(modified.join("\n"));
        writeManifest.close();
        log("MANIFEST modified (layers invisible)");

        comp.saveFrameToPng(0.5, afterPng);
        log("AFTER exists=" + afterPng.exists + " size=" + (afterPng.exists ? afterPng.length : 0));
        log("DONE");
    } catch (e) {
        log("ERROR " + e.toString() + " line=" + e.line);
    } finally {
        try {
            if (originalText !== null) {
                var restore = new File(manifestPath);
                restore.open("w");
                restore.write(originalText);
                restore.close();
                log("MANIFEST restored");
            }
        } catch (e2) {
            log("RESTORE ERROR " + e2.toString());
        }
        try {
            if (app.project) {
                app.project.close(CloseOptions.DO_NOT_SAVE_CHANGES);
            }
        } catch (closeErr) { /* ignore */ }
        app.quit();
    }
}());
