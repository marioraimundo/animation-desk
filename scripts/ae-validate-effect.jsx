/* Animation Desk — validação automática do efeito no AE
 *
 * Roda sem diálogos e grava o resultado em:
 *   Documents\AnimationDesk\ae-validation.txt
 * e um frame em:
 *   Documents\AnimationDesk\ae-validation.png
 *
 * Uso:
 *   AfterFX.exe -r scripts\ae-validate-effect.jsx
 */
(function () {
    var outDir = Folder.myDocuments.fsName + "/AnimationDesk";
    var logFile = new File(outDir + "/ae-validation.txt");
    var pngFile = new File(outDir + "/ae-validation.png");

    function log(text) {
        logFile.open("a");
        logFile.writeln(text);
        logFile.close();
    }

    logFile.open("w");
    logFile.writeln("START " + new Date().toString());
    logFile.close();

    try {
        log("AE_VERSION " + app.version);

        if (app.project) {
            app.project.close(CloseOptions.DO_NOT_SAVE_CHANGES);
        }
        app.newProject();
        log("PROJECT_OK");

        var comp = app.project.items.addComp("AD_Effect_Test", 1280, 720, 1, 2, 24);
        var solid = comp.layers.addSolid([0.08, 0.09, 0.12], "AD_Solid", 1280, 720, 1);
        log("COMP_OK " + comp.name);

        var effect = solid.property("ADBE Effect Parade").addProperty("ADBE AnimationDesk");
        log("EFFECT_OK name=" + effect.name + " matchName=" + effect.matchName + " numProperties=" + effect.numProperties);

        for (var i = 1; i <= effect.numProperties; i++) {
            var prop = effect.property(i);
            if (prop) {
                log("PROP " + i + " name=" + prop.name + " type=" + prop.propertyValueType);
            }
        }

        comp.time = 0.5;
        comp.openInViewer();
        log("TIME_OK " + comp.time);

        comp.saveFrameToPng(0.5, pngFile);
        $.sleep(800);
        log("PNG path=" + pngFile.fsName + " exists=" + pngFile.exists + " size=" + (pngFile.exists ? pngFile.length : 0));

        app.project.close(CloseOptions.DO_NOT_SAVE_CHANGES);
        log("DONE");
    } catch (e) {
        log("ERROR " + e.toString() + " line=" + e.line);
    }

    app.quit();
}());
