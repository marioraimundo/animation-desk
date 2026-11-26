/* Animation Desk — abre um projeto de teste pronto para inspeção manual
 *
 * Uso:
 *   AfterFX.exe -r scripts\ae-open-manual-test.jsx
 *
 * Cria comp/solid/efeito, salva em Documents\AnimationDesk\ae-manual-test.aep
 * e deixa o After Effects aberto no frame 13 (0.5 s).
 */
(function () {
    try {
        if (app.project) {
            app.project.close(CloseOptions.DO_NOT_SAVE_CHANGES);
        }
        app.newProject();

        var comp = app.project.items.addComp("AD_Manual_Test", 1280, 720, 1, 2, 24);
        var solid = comp.layers.addSolid([0.08, 0.09, 0.12], "AD_Solid", 1280, 720, 1);
        var effect = solid.property("ADBE Effect Parade").addProperty("ADBE AnimationDesk");

        comp.time = 0.5;
        comp.openInViewer();
        solid.selected = true;

        var projectFile = new File(Folder.myDocuments.fsName + "/AnimationDesk/ae-manual-test.aep");
        app.project.save(projectFile);

        alert(
            "Animation Desk pronto para teste.\n\n" +
            "1. Selecione o layer AD_Solid.\n" +
            "2. Abra o Effect Controls (F3 ou duplo-clique no efeito na Timeline).\n" +
            "3. No frame 13 deve aparecer o desenho 0007.\n" +
            "4. Clique em 'Launch Animation Desk' e confirme que o app abre.\n" +
            "5. No app, altere algo (layer opacity/blend, desenho) e use Save Project.\n" +
            "6. Volte ao AE e clique em 'Reload Project' para atualizar.\n\n" +
            "Projeto salvo em:\n" + projectFile.fsName
        );
    } catch (e) {
        alert("Falha ao preparar o teste:\n" + e.toString());
    }
}());
