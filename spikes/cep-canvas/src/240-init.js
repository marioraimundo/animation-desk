    window.__AD_DEBUG__ = {
      state: state,
      buildManifest: buildManifest,
      buildStrokeData: buildStrokeData,
      sceneDurationFrames: sceneDurationFrames,
      renderBrushGrid: renderBrushGrid,
      updateBrushUi: updateBrushUi,
      patchImageCache: patchImageCache,
      beginStabilizer: beginStabilizer,
      stabilizePoint: stabilizePoint,
      setStabilizer: setStabilizer,
      updateStabilizerUi: updateStabilizerUi,
      updateOnionUi: updateOnionUi,
      drawPreview: drawPreview,
      setDrawingMark: setDrawingMark,
      setSelectedVertices: setSelectedVertices,
      toggleSelectedVertex: toggleSelectedVertex,
      selectedVertexIndicesFor: selectedVertexIndicesFor,
      nudgeSelectedVertex: nudgeSelectedVertex,
      setSelectedVertexWidth: setSelectedVertexWidth,
      removeSelectedVertex: removeSelectedVertex,
      updateVertexInfo: updateVertexInfo,
      smoothStrokePoints: smoothStrokePoints,
      floodFill: floodFill,
      drawRasterPatch: drawRasterPatch,
      drawBarrierHelpers: drawBarrierHelpers,
      barrierStrokes: barrierStrokes,
      applyInk: applyInk,
      linesHiddenImage: linesHiddenImage,
      setCurrentColor: setCurrentColor,
      addPaletteSwatch: addPaletteSwatch,
      removePaletteSwatch: removePaletteSwatch,
      resetPalette: resetPalette,
      savePaletteState: savePaletteState,
      loadPaletteState: loadPaletteState,
      renderPalette: renderPalette,
      drawLightTable: drawLightTable,
      lightTableTarget: lightTableTarget,
      renderLightTableUi: renderLightTableUi,
      saveLightTableState: saveLightTableState,
      loadLightTableState: loadLightTableState,
      addImageLayer: addImageLayer,
      updateBrushRing: updateBrushRing,
      hideBrushRing: hideBrushRing,
      simplifyStrokePoints: simplifyStrokePoints,
      cutStrokeWithPolygon: cutStrokeWithPolygon,
      updateGuidesUi: updateGuidesUi,
      toggleFlipView: toggleFlipView,
      resetView: resetView,
      selectionBounds: selectionBounds,
      selectionHandleAt: selectionHandleAt,
      selectionCursorAt: selectionCursorAt,
      setTimelineView: setTimelineView,
      renderXsheet: renderXsheet,
      setExposurePreset: setExposurePreset,
      layout: layoutState,
      setSidebarWidth: setSidebarWidth,
      setDockHeight: setDockHeight,
      setToolsWidth: setToolsWidth,
      applyToolsFit: applyToolsFit,
      toggleSidebar: toggleSidebar,
      floatPanel: floatPanel,
      dockPanel: dockPanel,
      floatToolPalette: floatToolPalette,
      dockToolPalette: dockToolPalette,
      readCompSettings: readCompSettings,
      applyCompSettings: applyCompSettings,
      loadCompPreviewLayer: loadCompPreviewLayer,
      removeCompPreviewLayer: removeCompPreviewLayer,
      requestCompPreviewCapture: requestCompPreviewCapture,
      resetLayout: resetLayout,
      saveLayoutState: saveLayoutState
    };

    if (isCEP()) pingAE();

    if (hasNodeFs()) {
      log('Projeto: ' + getProjectDir());
      loadProject().then(function () {
        checkProjectWritable();
      }).catch(function (err) {
        log('Projeto não carregado (' + err.message + '). Carregando exemplo.', 'accent');
        applyExample();
      });
    } else {
      applyExample();
    }
  }

  init();
}());
