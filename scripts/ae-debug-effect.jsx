/* Debug — onde o efeito novo falha */
(function () {
    var outDir = Folder.myDocuments.fsName + "/AnimationDesk";
    var logFile = new File(outDir + "/ae-debug-effect.txt");
    function log(t) {
        logFile.open("a");
        logFile.writeln(t);
        logFile.close();
    }

    logFile.open("w");
    logFile.writeln("START " + new Date().toString());
    logFile.close();

    try {
        if (app.project) {
            app.project.close(CloseOptions.DO_NOT_SAVE_CHANGES);
        }
        app.newProject();
        log("PROJECT");

        var comp = app.project.items.addComp("AD_Debug", 1280, 720, 1, 2, 24);
        log("COMP");

        var solid = comp.layers.addSolid([0.08, 0.09, 0.12], "AD_Solid", 1280, 720, 1);
        log("SOLID");

        var fx = solid.property("ADBE Effect Parade").addProperty("ADBE AnimationDesk");
        log("EFFECT " + (fx ? fx.name : "null"));

        try {
            var names = [];
            for (var i = 1; i <= fx.numProperties; i++) {
                names.push(fx.property(i).name);
            }
            log("PROPS " + names.join(" | "));
        } catch (propErr) {
            log("PROPS ERROR " + propErr.toString());
        }

        comp.time = 0.5;
        var png = new File(outDir + "/ae-debug-effect.png");
        comp.saveFrameToPng(0.5, png);
        log("RENDER exists=" + png.exists + " size=" + (png.exists ? png.length : 0));
        log("DONE");
    } catch (e) {
        log("ERROR " + e.toString() + " line=" + e.line);
    }

    app.quit();
}());
