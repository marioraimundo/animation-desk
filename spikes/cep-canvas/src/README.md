# UI source fragments

O arquivo `spikes/cep-canvas/js/main.js` é **gerado** por `scripts/build-ui.js` a partir destes fragmentos.

Os fragmentos:

- são pedaços **contíguos** do antigo `main.js`;
- são concatenados na ordem numérica (`000`, `010`, ...);
- **não são módulos independentes** e **não têm escopo próprio** — todos vivem dentro do mesmo IIFE;
- não devem ser reordenados sem revisar as dependências de execução no topo do arquivo.

Isso permite editar features diferentes em arquivos diferentes sem conflito no arquivo gigante, mantendo o runtime como um único script clássico (compatível com CEP e Electron).

## Fluxo

```powershell
# editar um ou mais fragmentos em src/
npm run build:ui

# rodar o app/testes (o npm run app também reconstrói antes)
npm run app -- --test-paint
```

O `js/main.js` gerado é versionado para que a extensão CEP funcione sem Node. **Não edite `js/main.js` diretamente**: a próxima build sobrescreve.

## Mapa dos fragmentos

| Arquivo | Conteúdo |
|---|---|
| `000-header.js` | Header, constantes, estado, TOOL_INFO, helpers, paths, imagens e criação de layers/drawings |
| `010-loading.js` | Exemplo, folder loader e montagem de cena de exemplo |
| `020-render.js` | Lista de layers, cabeçalho da timeline e grid |
| `030-xsheet.js` | Timeline/Xsheet, exposição, reordenação, propriedades e labels |
| `040-selection-state.js` | Seleção de layer/desenho, frame atual e scrub |
| `050-preview.js` | `drawImageFit`, onion ghosts e preview |
| `060-light-table.js` | Light table, Hide lines, helpers de barreira e `drawPreview` |
| `070-view.js` | Câmera, pan, zoom, fit e zoom temporário |
| `080-brushes.js` | Brush library, ABR, tips, estabilizador e UI de brush |
| `090-stroke-render.js` | Canvas do desenho, stabilizer, strokes, patches e barreiras |
| `100-paint.js` | Flood fill, Paint/Unpaint/Ink e eyedropper |
| `110-shapes.js` | Line/Rect/Ellipse/Polyline/Text |
| `120-hit-test-guides.js` | Bounds, hit tests, Ink e handles de seleção |
| `130-overlays-cutter.js` | Guides, overlays, cutter, lasso e helpers de seleção |
| `140-selection-transform.js` | Move/scale/rotate/delete/nudge e fim de seleção |
| `150-vertex.js` | Edit Points, Bézier, width, smooth/simplify e overlay |
| `160-strokes-history.js` | Persistência do desenho, start/continue/finish stroke e undo/redo |
| `170-tools.js` | Brush ring e troca de ferramenta |
| `180-playback.js` | Playback e tick |
| `190-layers.js` | Layers, drawings, exposição, imagem importada e rename |
| `200-colour.js` | Paleta e cor atual |
| `210-ae-bridge.js` | Ponte AE/CEP, manifest, strokes, comp settings, save/load e preview |
| `220-ui-events.js` | Ações de menu, onion/guides UI, shortcuts helpers |
| `230-layout.js` | Layout, splitters, painéis, toolbar, teclado e `init()` |
| `240-init.js` | `__AD_DEBUG__`, `init()` e fechamento do IIFE |
