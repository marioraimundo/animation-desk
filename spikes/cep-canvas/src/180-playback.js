  /* ------------------------------------------------------------ playback */

  function startPlayback() {
    var total = sceneDurationFrames();
    if (!total) {
      log('Carregue uma sequência antes de dar play.', 'err');
      return;
    }
    if (state.currentFrame >= total - 1) state.currentFrame = 0;
    state.playing = true;
    hideBrushRing();
    els.play.textContent = '⏸';
    state.lastTime = performance.now();
    state.accumulator = 0;
    state.rafId = requestAnimationFrame(tick);
  }

  function stopPlayback() {
    state.playing = false;
    els.play.textContent = '▶';
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = 0;
    }
  }

  function togglePlay() {
    if (state.playing) stopPlayback();
    else startPlayback();
  }

  function tick(now) {
    if (!state.playing) return;

    var dt = now - state.lastTime;
    state.lastTime = now;
    state.accumulator += dt;

    var frameMs = 1000 / state.fps;
    while (state.accumulator >= frameMs) {
      state.accumulator -= frameMs;
      var total = sceneDurationFrames();
      var next = state.currentFrame + 1;

      if (next >= total) {
        if (state.loop) {
          next = 0;
        } else {
          setCurrentFrame(total - 1, { silent: true });
          stopPlayback();
          break;
        }
      }

      setCurrentFrame(next, { silent: true });
    }

    if (state.playing) state.rafId = requestAnimationFrame(tick);
  }

