/* Animation Desk — teste do efeito no AE
 *
 * Como rodar:
 *  1. Abra um projeto NOVO e vazio no After Effects.
 *  2. File > Scripts > Run Script File... > este arquivo.
 *
 * O script cria uma comp 1280x720 / 24 fps / 2 s, um solid e aplica
 * o efeito "ADBE AnimationDesk". O efeito lê:
 *   %USERPROFILE%\Documents\AnimationDesk\project\project.tsv
 */
(function () {
    if (!app.project) {
        alert("Abra um projeto no After Effects antes de rodar.");
        return;
    }

    app.beginUndoGroup("Animation Desk: Effect Test");

    var comp = app.project.items.addComp("AD_Effect_Test", 1280, 720, 1, 2, 24);
    var solid = comp.layers.addSolid([0.08, 0.09, 0.12], "AD_Solid", 1280, 720, 1);

    var effect = null;
    try {
        effect = solid.property("ADBE Effect Parade").addProperty("ADBE AnimationDesk");
    } catch (e) {
        app.endUndoGroup();
        alert(
            "Não consegui aplicar o efeito.\n\n" +
            "Confira se AnimationDesk.aex está em:\n" +
            "C:\\Program Files\\Adobe\\Common\\Plug-ins\\7.0\\MediaCore\\\n\n" +
            "Erro: " + e.toString()
        );
        return;
    }

    comp.time = 0.5;
    comp.openInViewer();

    app.endUndoGroup();

    alert(
        "OK — comp AD_Effect_Test criada.\n\n" +
        "Efeito: " + effect.name + "\n" +
        "Match name: ADBE AnimationDesk\n\n" +
        "Selecione o layer AD_Solid e abra o Effect Controls para ver o botão 'Launch Animation Desk'.\n\n" +
        "Depois de salvar no app, clique em 'Reload Project' para o AE reler os PNGs."
    );
}());
