  /* ------------------------------------------------------------ colour */

  function isPaletteColor(value) {
    return /^#[0-9a-f]{6}$/i.test(String(value || ''));
  }

  function savePaletteState() {
    try { localStorage.setItem('ad.palette', JSON.stringify(state.palette)); } catch (err) { /* ignore */ }
  }

  function loadPaletteState() {
    try {
      var saved = JSON.parse(localStorage.getItem('ad.palette') || 'null');
      if (Array.isArray(saved) && saved.length) {
        var clean = saved.filter(isPaletteColor).slice(0, 48);
        if (clean.length) state.palette = clean;
      }
    } catch (err) { /* ignore */ }

    if (!state.palette.length) state.palette = PALETTE.slice();
    state.paletteIndex = clamp(state.paletteIndex, 0, state.palette.length - 1);

    try {
      var savedColor = localStorage.getItem('ad.currentColor');
      if (isPaletteColor(savedColor)) state.currentColor = savedColor;
    } catch (err) { /* ignore */ }
  }

  function addPaletteSwatch() {
    var color = String(state.currentColor || '').toLowerCase();
    if (!isPaletteColor(color)) return;

    var existing = state.palette.indexOf(color);
    if (existing >= 0) {
      state.paletteIndex = existing;
    } else {
      if (state.palette.length >= 48) state.palette.shift();
      state.palette.push(color);
      state.paletteIndex = state.palette.length - 1;
    }
    savePaletteState();
    renderPalette();
    log('Palette: ' + color.toUpperCase() + ' adicionada.', 'ok');
  }

  function removePaletteSwatch() {
    if (state.palette.length <= 1) {
      log('Palette: mantenha pelo menos uma cor.', 'accent');
      return;
    }
    var index = clamp(state.paletteIndex, 0, state.palette.length - 1);
    var removed = state.palette[index];
    state.palette.splice(index, 1);
    state.paletteIndex = clamp(index, 0, state.palette.length - 1);
    savePaletteState();
    renderPalette();
    log('Palette: ' + removed.toUpperCase() + ' removida.', 'ok');
  }

  function resetPalette() {
    state.palette = PALETTE.slice();
    state.paletteIndex = 0;
    savePaletteState();
    renderPalette();
    log('Palette restaurada.', 'ok');
  }

  function setCurrentColor(color) {
    var value = String(color || '').toLowerCase();
    if (!isPaletteColor(value)) return;
    state.currentColor = value;
    els.currentColorSwatch.style.background = value;
    els.currentColorValue.textContent = value.toUpperCase();
    if (els.currentColorInput) els.currentColorInput.value = value;

    try { localStorage.setItem('ad.currentColor', value); } catch (err) { /* ignore */ }

    var buttons = els.palette.querySelectorAll('.swatch-btn');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].classList.toggle('active', buttons[i].dataset.color === value);
    }
  }

  function renderPalette() {
    els.palette.innerHTML = '';

    state.palette.forEach(function (color, index) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'swatch-btn' +
        (color === state.currentColor ? ' active' : '') +
        (index === state.paletteIndex ? ' selected' : '');
      button.style.background = color;
      button.dataset.color = color;
      button.title = color.toUpperCase() + ' (clique para usar)';
      button.addEventListener('click', function () {
        state.paletteIndex = index;
        setCurrentColor(color);
        renderPalette();
      });
      els.palette.appendChild(button);
    });

    setCurrentColor(state.currentColor);
  }

