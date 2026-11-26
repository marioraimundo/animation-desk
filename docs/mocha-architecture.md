# Arquitetura Mocha-like — Animation Desk

> Decisão: o Animation Desk será um **efeito nativo do After Effects** + um **app companion**, no modelo do Mocha Pro (sem tracking).
> O efeito é aplicado a um solid/layer; o botão no Effect Controls abre o app; o app salva o projeto; o efeito renderiza o resultado no layer.

## 1. Visão geral

```
AE
└─ Comp
   └─ Solid layer (ex.: 1280×720)
      └─ Effect: Animation Desk (.aex, C++ / AE SDK)
         ├─ [Launch Animation Desk]  → abre o companion app
         ├─ Enable / Opacity
         └─ lê %USERPROFILE%\Documents\AnimationDesk\project\project.tsv
            e compõe o frame atual sobre o solid

Companion app (Electron/Tauri — a construir)
├─ Canvas de desenho
├─ Layers / timeline / onion skin
├─ Brushes pixel + vetor + .ABR
└─ salva project.tsv + frames/*.png
```

**O efeito não desenha.** Ele lê o projeto e renderiza. O app é a interface pesada. É assim que o Mocha separa o plugin do app.

## 2. Status atual

| Componente | Status |
|---|---|
| Toolchain C++ | ✅ VS Build Tools 2022 / MSVC 14.44 / Windows SDK 10.0.26100 |
| AE SDK | ✅ em `vendor/AfterEffectsSDK` (gitignored) |
| Efeito `.aex` | ✅ build novo instalado no MediaCore (hash confere); playback validado com 4 frames distintos |
| Render do projeto | ✅ validado no AE 26.5: frame 0007 renderizado no solid (PNG de checagem salvo) |
| Custom ECW | ✅ botão “Launch Animation Desk” + botão padrão **Reload Project** (force re-render); clique manual pendente |
| Botão Launch | ✅ abre `Documents\AnimationDesk\AnimationDesk.exe`; fallback Notepad |
| Companion app | ✅ Electron empacotado e testado (carrega/salva 24 frames) |
| Atalhos | ✅ preset Toon Boom no app + Help → Keyboard Shortcuts |
| Brushes | ✅ Pixel + ABR v6.2/v10.2 (18 e 263 pontas testadas) + engine Vector v1; ⏳ persistência vetorial completa |
| Ferramentas de desenho | ✅ Brush, Pencil, Eraser, Paint, Eyedropper, Line/Rect/Ellipse/Polyline, Text, Select multi + marquee/lasso/Move/Scale/Rotate, Edit Points + Bézier + Width, Pan/Zoom; ⏳ Contour/envelope |
| Layers | ✅ opacity + blend + playback/MFR no build instalado; ⏳ confirmar visualmente o aviso de MFR no AE |

## 3. Arquivos

```
effect/AnimationDesk/
├─ AnimationDesk.cpp        # manifest, cache de PNGs, render, params
├─ AnimationDeskUI.cpp      # custom ECW (Drawbot) + botão Launch
├─ AnimationDesk.h
├─ AnimationDesk_Strings.*
├─ AnimationDeskPiPL.r      # PiPL
├─ stb_image.h
└─ Win/AnimationDesk.vcxproj

app/
├─ main.js                  # Electron main (janela, menu, IPC ABR, test mode)
├─ abr-parser.cjs           # bundle Node do parser ABR (gerado)
└─ dist/                    # app empacotado (gitignored)

scripts/
├─ build-effect.bat         # VsDevCmd + MSBuild
├─ install-effect.ps1       # copia o .aex com UAC
├─ build-and-install.bat    # build + install
├─ ae-test-effect.jsx       # cria comp/solid e aplica o efeito (manual)
├─ ae-validate-effect.jsx   # validação automática (sem diálogos)
└─ test-abr*.mjs/cjs        # testes do parser ABR

build/ae-plugins/AnimationDesk.aex
```

### 3.1 Companion app (Electron)

O app reutiliza a UI do protótipo CEP (`spikes/cep-canvas`) e adiciona:

- Janela Electron com `nodeIntegration` (protótipo interno).
- `projectDir` recebido por query string.
- Menu nativo: **File → Save Project**, Open Project Folder, DevTools.
- `saveProject()`:
  - carrega/exporta os desenhos para `project/frames/<Layer>_<Drawing>.png`;
  - escreve `project/project.tsv` no formato que o efeito lê;
  - copia PNGs originais quando o desenho não foi editado.
- `loadProject()`:
  - lê `project.tsv`, carrega os PNGs e reconstrói layers/timeline.
- Teste automático:
  ```powershell
  npm run app -- --test
  ```
  Resultado em `Documents\AnimationDesk\test-result.json`
  (`frames: 24` no último teste).

Empacotamento:

```powershell
npx electron-packager app/build-src AnimationDesk --platform=win32 --arch=x64 --electron-version=45.4.1 --out=app/dist --overwrite
```

O conteúdo de `app/dist/AnimationDesk-win32-x64` é copiado para
`C:\Users\<você>\Documents\AnimationDesk\`, deixando o executável em:

```
Documents\AnimationDesk\AnimationDesk.exe
```

É esse caminho que o botão **Launch Animation Desk** do efeito procura.

### 3.2 Atalhos — preset Toon Boom

O app implementa um preset inspirado no Toon Boom Harmony, ativo **somente quando a
janela do Animation Desk está em foco** (não registra hotkeys globais e não interfere
no After Effects). A referência completa fica em **Help → Keyboard Shortcuts** no app.

| Ação | Atalho |
|---|---|
| Select / Brush / Eraser | `Alt+S` / `Alt+B` / `Alt+E` · segurar `S`/`B`/`E` |
| Multi-select | `Shift+click` · marquee/lasso · `Ctrl+A` · `L` alterna marquee/lasso |
| Edit points / vértices | `Alt+Q` · `Ctrl+click` adiciona · arraste alças · `[`/`]` largura · `Delete` remove |
| Pencil | `Alt+/` |
| Paint bucket | `Alt+I` |
| Colour eyedropper | `Alt+D` |
| Line / Rectangle / Ellipse | toolbar |
| Polyline | clique pontos · `Enter` / duplo-clique |
| Text | toolbar · clique no canvas · duplo-clique para editar |
| Tamanho do brush | `[` / `]` |
| Desenho anterior / próximo | `F` / `G` |
| Frame anterior / próximo | `,` / `.` · `←` / `→` |
| Primeiro / último frame | `Home` / `End` |
| Play / stop | `Space` · `Shift+Enter` |
| Centralizar na seleção | `O` |
| Estender exposição | `F5` |
| Exposição +1 / -1 | `+` / `-` |
| Novo desenho | `F6` · `Alt+Shift+R` |
| Duplicar desenho | `Alt+Shift+D` |
| Deletar desenho | `F7` · `Delete` (sem seleção) |
| Deletar arte selecionada | `Delete` / `Backspace` (com Select) |
| Mover arte selecionada | setas · `Shift`+setas = 10 px |
| Nova layer | `Ctrl+R` · `Shift+N` |
| Mostrar / esconder layer | `A` / `D` |
| Travar / destravar layer | `Ctrl+Alt+L` |
| Onion skin on/off | `Alt+O` · `Shift+L` |
| Onion: 1/2/3 frames seguintes | `Ctrl+1/2/3` |
| Onion: 1/2/3 frames anteriores | `Shift+1/2/3` |
| Exposição padrão 1/2/3 | `1/2/3` |
| Undo / redo | `Ctrl+Z` / `Ctrl+Shift+Z` · `Ctrl+Y` |
| Fit camera | `Shift+M` |
| Zoom / pan | mouse wheel · toolbar Pan/Zoom |
| Cancelar ferramenta temporária / fechar menus | `Esc` |
| Salvar projeto | `Ctrl+S` |

Detalhes de implementação:

- Ferramentas temporárias: `keydown` em `S`/`B`/`E` troca a ferramenta e `keyup`
  restaura a anterior; combinações com `Alt`/`Ctrl` são ignoradas.
- Atalhos de teclado são ignorados quando o foco está em `input`, `select`,
  `textarea` ou elemento `contenteditable` (nomes de layer, sliders etc.).
- O handler está em `spikes/cep-canvas/js/main.js` (bloco
  “Toon Boom-inspired preset”).
- Ainda não há editor de atalhos nem perfil alternativo (Photoshop, TVPaint etc.).
- O teste automático `--test` valida os atalhos principais e grava o resultado em
  `Documents\AnimationDesk\test-result.json` (campo `shortcuts`).

### 3.3 Brushes — Pixel, Vector e ABR

**Engine Pixel**

- renderiza a ponta (round ou ABR) por *stamping* ao longo do traço;
- pressão do Pointer Events controla diâmetro (`0.2 + 0.8 × pressure`);
- opacidade no stroke, `destination-out` para borracha;
- ABR: spacing (`shape.spacing`), angle (`shape.angle`), roundness (`shape.roundness`);
- a ponta é tintada com a cor atual e cacheada por `brushId + cor`.

**Engine Vector (v1)**

- desenha uma fita de largura variável (polígono) em vez de stamps;
- usa os mesmos pontos com pressão; traço mais suave e redondo;
- pontas ABR são ignoradas no Vector por enquanto;
- o resultado é rasterizado no PNG exportado (edição vetorial fica para a próxima fase).

**Brush Library**

- `File → Brush Library...` ou botão **Brush** no painel de propriedades;
- **Load .ABR...** abre o diálogo nativo do Electron;
- o parser roda no main process (`app/abr-parser.cjs`) usando **ag-psd** (MIT) e
  devolve as pontas como data URLs;
- `abr:open` (diálogo) e `abr:parse-path` (testes) são os canais IPC;
- versões suportadas: **6, 7, 9 e 10** (minor 1/2), incluindo `Legacy Brushes.abr` v10.2;
- são listados apenas presets *sampled* com bitmap; o vínculo é feito por
  `shape.sampledData` → `sample.id`;
- cada preset usa `shape.size`, `shape.spacing`, `shape.angle` e `shape.roundness`;
- alpha do bitmap é convertido em PNG RGBA com `fast-png`;
- testes: `Default Brushes.abr` (v6.2, 18 pontas) e `Legacy Brushes.abr`
  (v10.2, 263 pontas / 264 cards incluindo o Round Brush).

**Limitações atuais**

- só presets *sampled*; brushes computed/dynamic (round, bristle) não geram bitmap;
- texturas, dual brush, dinâmicas, scattering e padrões não são aplicados;
- os strokes são persistidos em `strokes.json` e as pontas ABR usadas são embutidas,
  mas a biblioteca ABR completa não é salva entre sessões;
- Vector v1 é estilo de traço (fita de largura variável), ainda não é um modelo
  vetorial editável com pontos/contorno/preenchimento;
- o PNG em `frames/` continua sendo a saída final consumida pelo efeito.

### 3.4 Timeline — copiar/colar e reordenar

- **Ctrl+C / Ctrl+V** copiam/colam o desenho selecionado usando um clipboard interno
  (não mexe no clipboard do sistema).
- O desenho colado preserva strokes, engine, brush ABR, duração e imagem base,
  e recebe um novo nome (`0025`, etc.).
- **Duplicate Drawing** agora também preserva os strokes (antes copiava só o PNG).
- Botões **‹ / ›** movem o desenho selecionado uma posição; **↑ / ↓** movem a layer.
- Os mesmos comandos estão no menu **Edit**: Copy/Paste Drawing, Move Drawing
  Left/Right, Move Layer Up/Down.
- O paste funciona entre layers: copie em uma layer, selecione outra e cole.
- Ainda não há seleção múltipla, cut, nem reordenação por drag-and-drop.

### 3.5 Camera View — zoom e pan

- **Pan** (`toolbar ✋`): arraste para mover o frame; cursor grab/grabbing.
- **Zoom** (`toolbar ⌕`): clique para 125%; `Alt+clique` para 80%.
- **Mouse wheel** dá zoom em torno do cursor (10%–800%).
- **Shift+M** ou **View → Fit Camera** reseta zoom/pan.
- O zoom usa `transform: scale/translate` no `.camera-frame`; o mapeamento do
  ponteiro continua correto porque `getCanvasPoint` usa o `getBoundingClientRect`
  do canvas transformado.
- O canvas continua com resolução fixa (1280×720 por padrão); o zoom é
  magnificação de exibição, não re-render em resolução maior.

### 3.6 Paint, Eyedropper e formas

**Paint bucket** (`Alt+I`)

- flood fill scanline no canvas do desenho atual;
- `Tolerance` (0–128) controla a diferença de cor aceita; internamente usa
  `tolerance × 3` (soma dos canais);
- `Gap close` (0–3) dilata as bordas antes do fill, fechando pequenas aberturas;
- o fill é gravado como ação `tool=paint / action=fill` em `drawing.strokes`,
  então undo/redo, replay e `strokes.json` funcionam como nos traços;
- preencher uma área transparente funciona como paint de fundo;
- ainda é raster (não é o sistema de colour zones do Toon Boom).

**Colour Eyedropper** (`Alt+D`)

- lê o pixel do canvas do desenho atual e atualiza a cor corrente/paleta;
- pixel transparente é ignorado.

**Line / Rectangle / Ellipse**

- arraste para criar a forma; largura = `Brush Size`;
- preview ao vivo com snapshot do canvas;
- a forma vira uma ação `tool=shape` com `shape=line|rect|ellipse`, preservada
  em undo/redo e no `strokes.json`;
- são contornos (não preenchidas) nesta versão;
- Polyline e Text agora também existem (abaixo).

**Pencil** (`Alt+/`)

- desenha uma linha vetorial de espessura controlada pela pressão, sem textura/ABR;
- usa o renderer de fita do engine Vector, mas com `tool=pencil`;
- ainda não tem Pencil Editor (espessura por ponto) nem textura de lápis.

**Polyline**

- clique para adicionar pontos; o preview acompanha o cursor;
- `Enter` ou duplo-clique finaliza; clicar perto do primeiro ponto fecha a forma;
- `Esc` cancela e restaura o canvas;
- vira uma ação `tool=polyline` com `closed` e a lista de pontos.

**Text**

- clique no canvas abre o diálogo de texto (conteúdo + tamanho em px);
- aceita múltiplas linhas; usa a cor corrente;
- vira uma ação `tool=text` com `text`, `fontSize` e o ponto de inserção;
- **duplo-clique** no texto (Select/Edit Points) ou **Edit → Edit Text** reabre o
  diálogo para editar conteúdo/tamanho;
- a rotação é feita em torno do **centro do bloco de texto**, não do ponto de inserção.

### 3.7 Select / Transform

- **Select** (`Alt+S`) clica num stroke/shape/polyline/text e mostra a bounding box.
- **Shift+click** adiciona/remove strokes da seleção; arrastar numa área vazia
  cria um **marquee** ou **lasso** (botão Marquee/Lasso ou tecla `L`);
  **Ctrl+A** seleciona toda a arte.
- Arrastar dentro da box **move** o grupo; cantos **escalam**; a alça acima do topo
  **rotaciona** todos os elementos selecionados.
- Eraser strokes são selecionáveis e transformáveis como qualquer stroke.
- Paint fills agora são gravados também como **raster patch** (bounds + PNG do
  preenchimento); com isso são selecionáveis, movíveis, escaláveis e rotacionáveis.
  Fills antigos sem patch (legacy) só podem ser removidos com `Delete`/`Backspace`.
- `Delete`/`Backspace` remove a arte selecionada; setas movem 1 px (`Shift` = 10 px).
- `Esc` cancela um transform em andamento e limpa a seleção.
- Undo/redo usam um histórico unificado de snapshots (até 80 ações), cobrindo
  strokes, fills, shapes, polylines, textos, transforms e deletes.
- Text rotaciona em torno do centro do bloco; a bounding box é recalculada.

### 3.8 Edit Points (vértices)

- **Edit Points** (`Alt+Q`) edita a centerline de brush/pencil/polyline e os pontos
  de shape (line/rect/ellipse).
- Clique num traço para selecioná-lo; os vértices aparecem como quadrados.
- Arraste um vértice para mover; **`Ctrl+click`** num segmento **insere** um vértice
  (interpolando a pressão) — o mesmo atalho do Contour Editor do Toon Boom.
- O painel **Edit Points** também tem botões **Add Vertex**, **Remove Vertex** e
  **Smooth / Straighten**.
- Arraste as **alças Bézier** (out/in) para curvar o segmento; por padrão as alças
  são ligadas (espelhadas). `Alt+drag` numa alça quebra o vínculo e move só um lado.
- Duplo-clique num vértice alterna handles; `Alt+click` no vértice remove os handles
  (deixa os segmentos retos).
- Com um vértice de brush/pencil selecionado, o campo **Width** (ou `[` / `]`)
  define a **espessura naquele vértice**; **Reset Width** volta ao valor por pressão.
- Shapes (line/rect/ellipse) podem ser convertidos em **path editável** pelo botão
  **Convert Shape to Path**: rect vira 4 pontos, ellipse 24 pontos, line 2 pontos;
  depois disso recebem vértices, Bézier e width por ponto.
- `Delete` remove o vértice selecionado; setas movem o vértice; `Esc` cancela.
- Cada edição entra no histórico unificado (undo/redo) e em `strokes.json`.
- A curva Bézier é achatada em segmentos para renderizar brush/pencil/ABR e para
  hit-test. Shapes nativos ainda são paramétricos; para editar livremente, converta
  para path.

### 3.9 Layer opacity e blend

- Cada layer tem **Opacity** (0–100%) e **Blend**: Normal, Multiply, Screen ou Add.
- O app aplica isso no preview com `globalAlpha` + composite operation do canvas.
- O efeito aplica a opacidade da layer multiplicada pela opacidade global do efeito
  e faz a composição W3C (αs/αb) para cada blend mode, em 8 e 16 bits.
- No manifest, os campos são opcionais no fim da linha `L`; projetos antigos
  continuam carregando com opacity 100 e blend Normal.

### 3.10 Playback e Multi-Frame Rendering

- O efeito depende de `in_data->current_time`, então declara
  `PF_OutFlag_NON_PARAM_VARY` no `PF_Cmd_GLOBAL_SETUP`. Sem isso o AE pode reutilizar
  o primeiro frame em cache durante o playback.
- Declara `PF_OutFlag2_SUPPORTS_THREADED_RENDERING` em `out_flags2` para habilitar
  **Multi-Frame Rendering** e remover o aviso de efeito não otimizado.
- O cache de PNGs foi tornado thread-safe: `std::shared_ptr<AD_Image>` +
  `std::mutex` em `GetImage`, permitindo renders concorrentes sem invalidar
  ponteiros.
- O cache de imagens usa `mtime`; trocar o manifest/PNGs e clicar em **Reload
  Project** continua invalidando os frames necessários.
- **Projeto por efeito:** o path fica em `sequence_data` (`AD_SequenceData` com
  `magic`), validado por magic e drive. Se o render thread receber dados inválidos,
  cai no path padrão. O efeito implementa `PF_Cmd_GET_FLATTENED_SEQUENCE_DATA`
  (necessário para `FORCE_RERENDER` em eventos de mouse) e declara
  `PF_OutFlag2_MUTABLE_RENDER_SEQUENCE_DATA_SLOWER`.
- O ECW usa `IFileOpenDialog` (com barra de endereço e colar caminho) para escolher
  a pasta; o botão Launch abre o app com esse path.
- **Auto-refresh:** o `PF_ForceRerender` só roda dentro de `Render`. Se o AE usa o
  frame em cache, o efeito nem é chamado e a mudança não é detectada. A solução é
  externa: o companion app grava `%LOCALAPPDATA%\AnimationDesk\refresh.json` no
  save e o painel CEP **Animation Desk Bridge** incrementa o parâmetro interno
  `Refresh Token (internal)` de cada efeito. O parâmetro invalida o cache e o AE
  relê o manifest sem clicar em Reload. Detalhes em `docs/cep-bridge.md`.
  O botão **Reload Project** continua como fallback.
- **PiPL e código precisam declarar os mesmos flags.** O PiPL usa
  `AE_Effect_Global_OutFlags = 33588292` (`0x2008444`, inclui `NON_PARAM_VARY`)
  e `AE_Effect_Global_OutFlags_2 = 411041792` (`0x18800000`: `1 << 27`
  threaded rendering + `1 << 28` mutable render sequence data + `1 << 23`
  get flattened sequence data). Se divergirem, o AE mostra
  “has global outflags mismatch” e nem carrega o efeito.

## 4. Formato do projeto

Por padrão, o efeito lê `%USERPROFILE%\Documents\AnimationDesk\project\project.tsv`.
Cada instância do efeito pode apontar para outra pasta pelo botão **Project Folder**
(o path fica em `sequence_data`); o app é aberto com esse path.

```
V1
C<TAB>width<TAB>height<TAB>fps<TAB>frameCount<TAB>sceneName
L<TAB>layerId<TAB>name<TAB>color<TAB>visible<TAB>locked<TAB>opacity<TAB>blend
D<TAB>layerId<TAB>drawingName<TAB>absolutePngPath<TAB>durationFrames
```

- `C`: configuração da cena.
- `L`: uma camada. `opacity` (0–100) e `blend` (`normal`/`multiply`/`screen`/`add`)
  são opcionais para compatibilidade com manifests antigos.
- `D`: um desenho da camada, com caminho absoluto do PNG e duração em frames.
- O efeito usa `current_time / time_scale` e o `fps` do manifest para escolher o frame.
- Camadas são compostas de baixo para cima (a última `L` do manifest é desenhada primeiro? O renderer itera o manifest de trás para frente, então a primeira `L` fica no topo).
- O `project.tsv` de teste está em `C:\Users\mario\Documents\AnimationDesk\project\project.tsv`, com 24 frames de exemplo.

### 4.1 strokes.json e base/

O app grava dois artefatos extras para preservar a edição:

```
project/
├─ project.tsv        # manifest lido pelo efeito (PNGs compostos)
├─ strokes.json       # strokes, engine e brushes usados
├─ frames/            # PNG composto de cada desenho (o que o efeito renderiza)
└─ base/              # arte original sem os strokes
```

`strokes.json`:

```json
{
  "version": 1,
  "sceneName": "Example",
  "width": 1280,
  "height": 720,
  "fps": 24,
  "layers": [
    {
      "id": "layer_1",
      "name": "Character",
      "drawings": [
        {
          "name": "0001",
          "duration": 2,
          "base": "base/Character_0001.png",
          "strokes": [
            {
              "tool": "brush",
              "engine": "vector",
              "color": "#111111",
              "size": 12,
              "opacity": 1,
              "brushId": "round",
              "spacing": 25,
              "tipAngle": 0,
              "roundness": 100,
              "points": [{ "x": 120, "y": 80, "pressure": 0.55 }]
            }
          ]
        }
      ]
    }
  ],
  "brushes": [
    {
      "id": "abr_0_...",
      "name": "KYLE Ultimate Pencil Hard",
      "width": 55,
      "height": 59,
      "spacing": 1,
      "angle": 0,
      "roundness": 100,
      "dataUrl": "data:image/png;base64,..."
    }
  ]
}
```

- `base`: PNG original (fundo importado) copiado para `project/base/`; os strokes são
  reaplicados por cima ao abrir o projeto.
- `brushes`: somente as pontas ABR realmente usadas, embutidas como data URL, para
  os strokes continuarem idênticos depois de reiniciar o app.
- Projetos antigos sem `strokes.json` continuam abrindo: o PNG composto vira a base.
- O efeito ignora `strokes.json` e `base/`; ele lê apenas `project.tsv` + `frames/`.
- Se o antivírus bloquear a sobrescrita de PNGs em `project/frames`, o app grava os
  frames compostos em `%LOCALAPPDATA%\AnimationDesk\frames-cache\<hash>` e escreve
  caminhos absolutos no `project.tsv`. O formato do manifest não muda.

## 5. Build

Pré-requisitos:
- Visual Studio Build Tools 2022 com workload C++ e Windows SDK (instalado).
- AE SDK em `vendor/AfterEffectsSDK`.

```powershell
cmd /c call scripts\build-effect.bat
```

Saída: `build\ae-plugins\AnimationDesk.aex`.

Instalação (requer admin):

```
C:\Program Files\Adobe\Common\Plug-ins\7.0\MediaCore\AnimationDesk.aex
```

## 6. Teste no AE

**Validação automática (já executada em 24/11/2026):**

```powershell
& "C:\Program Files\Adobe\Adobe After Effects 2026\Support Files\AfterFX.exe" -r scripts\ae-validate-effect.jsx
```

Resultado em `Documents\AnimationDesk\ae-validation.txt`:

- `AE_VERSION 26.5x89`
- `EFFECT_OK name=Animation Desk matchName=ADBE AnimationDesk numProperties=5`
- `PROP 3 name=Animation Desk type=6419` (custom ECW)
- `PROP 4 name=Reload Project type=6412` (botão padrão)
- frame em `Documents\AnimationDesk\ae-validation.png` com o desenho `0007`
  (bolinha laranja + texto) renderizado no solid.
- render validado também quando o `project.tsv` aponta para os PNGs em
  `%LOCALAPPDATA%\AnimationDesk\frames-cache\...` (fallback de antivírus).

**Teste manual do botão Launch:**

1. Abra um **projeto novo e vazio** no AE 2026.5.
2. `File > Scripts > Run Script File...` → `scripts/ae-test-effect.jsx`.
3. O script cria comp `AD_Effect_Test` (1280×720, 24 fps, 2 s), solid `AD_Solid`,
   aplica o efeito e posiciona em `comp.time = 0.5`.
4. Selecione `AD_Solid` e abra o **Effect Controls**:
   `Enable Animation Desk`, `Opacity`, a área customizada com o botão e
   `Reload Project`.
5. No frame 13, o solid mostra o desenho `0007`.
6. Clique em **Launch Animation Desk**:
   - abre `Documents\AnimationDesk\AnimationDesk.exe` com o `project.tsv`;
   - se o executável não existir, abre o Notepad como fallback.
7. No app, desenhe/edite e use **Save Project** (`Ctrl+S`).
8. Volte ao AE e clique em **Reload Project** para forçar o AE a descartar o cache
   e reler o manifest/PNGs.

## 7. Próximos passos

1. Validar manualmente o clique dos botões **Launch** e **Reload Project** (os parâmetros e o build já foram conferidos).
2. Auto-refresh: implementado via painel CEP (`docs/cep-bridge.md`); próximo passo
   opcional é remover a dependência do painel com AEGP idle hook/BridgeTalk.
3. Texturas/dual brush/dinâmicas (ABR v10.2 já suportado).
4. Vector editável de verdade (pontos, contorno, preenchimento).
5. MFR (multi-frame rendering), installer e assinatura.

## 8. Observações

- O SDK usado é um mirror do AE SDK (2023, `PF_AE220_PLUG_IN_VERSION`); o efeito compila e deve carregar no AE 2026.5 por compatibilidade retroativa. Se houver algum flag/API novo necessário, trocamos pelo SDK oficial mais recente.
- O efeito é **não assinado**; para uso interno, o AE carrega normalmente. Para distribuição, será preciso assinatura/instalador.
- O custom ECW usa Drawbot e é compatível com Windows; macOS fica fora do escopo.
- O botão Launch usa `ShellExecuteW`; o app será procurado em `Documents\AnimationDesk\AnimationDesk.exe`.
- **Bloqueio de AV:** nesta máquina, Avast/Norton Ransomware Shield retorna `EPERM`
  quando o `AnimationDesk.exe` empacotado tenta sobrescrever PNGs existentes em
  `Documents\AnimationDesk\project`. O app detecta o bloqueio e grava os frames
  compostos em `%LOCALAPPDATA%\AnimationDesk\frames-cache\<hash>`, apontando o
  `project.tsv` para esses caminhos absolutos; `project.tsv`, `strokes.json` e
  `base/` permanecem no projeto. Validado no AE 2026.5. Antigos arquivos de
  fallback (`*__<sufixo>.png`) podem ser removidos manualmente.
