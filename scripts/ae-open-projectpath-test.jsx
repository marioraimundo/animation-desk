/* Abre um projeto de teste para o Project Folder por efeito */
(function () {
    var logPath = "C:/Users/mario/AppData/Local/Temp/opencode/ae-projectpath-open.txt";
    var logFile = new File(logPath);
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

        var comp = app.project.items.addComp("AD_ProjectPath_Test", 1280, 720, 1, 2, 24);
        var solid = comp.layers.addSolid([0.08, 0.09, 0.12], "AD_Solid", 1280, 720, 1);
        var fx = solid.property("ADBE Effect Parade").addProperty("ADBE AnimationDesk");
        log("EFFECT " + (fx ? fx.name : "null"));

        comp.time = 0.5;
        comp.openInViewer();
        solid.selected = true;
        fx.selected = true;

        var projectFile = new File("C:/Users/mario/Documents/AnimationDesk/ae-projectpath-test.aep");
        app.project.save(projectFile);
        log("SAVED " + projectFile.fsName);
    } catch (e) {
        log("ERROR " + e.toString() + " line=" + e.line);
    }
}());
