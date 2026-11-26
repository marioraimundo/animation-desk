# Animation Desk

Plugin de animação 2D frame a frame para **After Effects 2025+ no Windows**, no modelo **Mocha-like**: um **efeito nativo** aplicado ao layer/solid + um **companion app** com a interface de desenho.

> Status: build **instalado no AE 2026.5** com **project path por instância** (`sequence_data` + Project Folder com barra de endereço/colar) e **auto-refresh via painel CEP validado** (o desenho aparece/some sem clicar em Reload). O companion app está atualizado com modificadores, stabilizer, onion avançado, marked drawings, select com bordas, smooth/simplify, cutter, guides, flip view e paint unpainted, e grava o token de auto-refresh no save. Falta confirmar o aviso de MFR e validar Launch/Reload. Ver `docs/backlog.md` e `docs/cep-bridge.md`.

## O que já existe

| Artefato | O que é |
|---|---|
| `effect/AnimationDesk/` | Efeito C++ (AE SDK) com custom ECW, botão "Launch" e render do `project.tsv` |
| `build/ae-plugins/AnimationDesk.aex` | Build novo instalado no MediaCore (playback/MFR + opacity/blend); hash confere |
| `scripts/install-effect-admin.bat` | Instala o `.aex` como admin (duplo-clique; pede UAC) |
| `scripts/watch-install-and-validate.ps1` | Espera a instalação e roda a validação de playback sozinho |
| `scripts/ae-validate-playback.jsx` | Salva 4 frames da animação para comparar hashes |
| `app/main.js` | Companion app Electron (janela, menu, IPC ABR, `Save Project`) |
| `app/abr-parser.cjs` | Bundle Node do parser ABR (gerado por `npm run build:abr:app`) |
| `app/dist/` | App empacotado (`AnimationDesk.exe`) |
| `scripts/build-effect.bat` | Build via VsDevCmd + MSBuild |
| `scripts/build-and-install.bat` | Build + cópia do `.aex` com UAC |
| `scripts/ae-test-effect.jsx` | Cria comp/solid e aplica o efeito (manual) |
| `scripts/ae-validate-effect.jsx` | Validação automática do efeito, sem diálogos |
| `spikes/cep-canvas/` | App + painel CEP único (**Animation Desk**): layers, timeline, onion, brushes, ABR, auto-refresh e preview |
| `scripts/install-cep.ps1` | Instala o painel CEP (sem admin) |
| `docs/cep-bridge.md` | Como o auto-refresh funciona e como instalar |
| `docs/mocha-architecture.md` | Arquitetura, formato do projeto, build e teste |
| `docs/toonboom-ui-research.md` | Mapa da UI/workflow do Harmony e gaps priorizados |
| `docs/toonboom-manual-notes.md` | Resumo do manual Harmony 21 e lacunas priorizadas |
| `docs/backlog.md` | Estado da sessão autônoma e próximas tarefas priorizadas |
| `docs/pesquisa-mercado.md` | Pesquisa de concorrentes/repos |
| `docs/plano.md` | Plano por fases (com nota da mudança para o modelo Mocha) |

## Teste rápido

### Build instalado

O MediaCore já tem o build novo (playback/MFR + opacity/blend). O atalho
**Instalar Animation Desk (admin)** e `scripts\install-effect-admin.bat`
continuam disponíveis para reinstalar depois de um rebuild.

O watcher `scripts/watch-install-and-validate.ps1` detecta o hash novo e roda a
validação sozinho após uma reinstalação. Ele salva 4 frames (0 / 25% / 50% / 75%
da animação) e compara os hashes — se o playback estiver certo, os frames são
diferentes.

### Testar no After Effects

1. Abra o **After Effects 2026.5** e crie um **projeto novo e vazio**.
2. `File → Scripts → Run Script File...` → `scripts/ae-test-effect.jsx`.
3. Selecione `AD_Solid` e abra o **Effect Controls**:
   - `Enable Animation Desk`
   - `Opacity`
   - área customizada com o botão **Launch Animation Desk**
   - botão **Reload Project**
4. No frame 13 (0.5 s), o solid deve mostrar o desenho `0007` do projeto de teste.
5. O botão **Launch** abre `Documents\AnimationDesk\AnimationDesk.exe` com o `project.tsv`.
6. No app, desenhe/edite, use **Save Project** (`Ctrl+S`) e volte ao AE.
7. Clique em **Reload Project** para forçar o AE a reler o manifest e os PNGs.
8. Dê **play**: o desenho deve mudar a cada frame. O aviso de efeito
   "não otimizado para Multi-Frame Rendering" não deve mais aparecer.

Validação automática de playback (fecha o AE no fim):

```powershell
& "C:\Program Files\Adobe\Adobe After Effects 2026\Support Files\AfterFX.exe" -r scripts\ae-validate-playback.jsx
```

Resultado: `Documents\AnimationDesk\ae-playback-validation.txt` e
`ae-playback-0..3.png`.

O projeto fica em:

```
C:\Users\<você>\Documents\AnimationDesk\project\project.tsv
```

## Companion app

Desenvolvimento:

```powershell
npm run app
```

Teste automático (carrega, salva 24 frames e fecha):

```powershell
npm run app -- --test
```

Resultado em `Documents\AnimationDesk\test-result.json`.

> **Nota (máquina atual):** Avast/Norton Ransomware Shield bloqueia o
> `AnimationDesk.exe` **empacotado** de sobrescrever PNGs existentes em
> `Documents\AnimationDesk\project` (erro `EPERM`). O app detecta isso e passa a
> gravar os frames compostos em
> `%LOCALAPPDATA%\AnimationDesk\frames-cache\<hash>`, atualizando o `project.tsv`
> para os caminhos do cache. `project.tsv`, `strokes.json` e `base/` continuam no
> projeto. O efeito lê os caminhos absolutos normalmente — validado no AE 2026.5.
> Não é necessário liberar o executável no antivírus.

Empacotamento:

```powershell
npx electron-packager app/build-src AnimationDesk --platform=win32 --arch=x64 --electron-version=45.4.1 --out=app/dist --overwrite
```

O conteúdo de `app/dist/AnimationDesk-win32-x64` é copiado para
`Documents\AnimationDesk\`, deixando o executável em
`Documents\AnimationDesk\AnimationDesk.exe` — o caminho que o efeito procura.

## Brushes e ABR

O painel de propriedades tem um seletor de engine e um botão **Brush** que abre a
**Brush Library**.

- **Pixel**: stamping da ponta ao longo do traço, com pressão, opacidade e spacing.
- **Vector v1**: fita de largura variável, mais suave; as pontas ABR ficam para o Pixel.
- **Load .ABR...**: importa pontas Photoshop via diálogo nativo do Electron.
  - ABR **v6.2, v7, v9 e v10.2** funcionam via `ag-psd`;
  - testado com `Default Brushes.abr` (18 pontas) e `Legacy Brushes.abr` (263 pontas);
  - são usados tip, size, spacing, angle e roundness; texturas/dual brush ficam para depois;
  - apenas presets *sampled* com bitmap aparecem na biblioteca.

Limitações atuais:

- brushes computed/dynamic (round, bristle) não geram bitmap;
- texturas/dual brush/dinâmicas/scattering ficam para depois;
- Vector v1 é estilo de traço; ainda não é um modelo vetorial editável;
- a biblioteca ABR completa não é salva entre sessões, mas as pontas usadas nos
  strokes são embutidas em `strokes.json`.

Persistência:

- `project.tsv` + `frames/` continuam sendo a saída lida pelo efeito;
- `strokes.json` guarda os traços, engine e brushes ABR usados;
- `base/` guarda a arte original sem os strokes;
- ao reabrir, o app reconstrói o canvas com base + strokes; projetos antigos sem
  `strokes.json` continuam funcionando (o PNG composto vira a base).

O teste automático importa o ABR padrão do Photoshop 2026 e desenha um traço com a
primeira ponta; o resultado aparece no campo `abr` de `test-result.json`.
O teste `--test-persist` valida o ciclo desenhar → salvar → reabrir com strokes,
base e brush ABR restaurados.

## Layout responsivo e dockável

- **Splitters**: arraste a divisória entre o canvas e os painéis (largura) ou entre
  o canvas e a timeline (altura). Duplo-clique reseta para 300 px / 248 px.
- **Menu de ferramentas**: arraste a divisória à direita dele para mudar a largura
  (40–120 px). Ele tem **no mínimo 1 coluna**; quando os ícones não cabem na altura,
  eles encolhem de 32 px até 20 px para continuar visíveis. 2 ou 3 colunas aparecem
  só quando você alarga a barra.
- **Zoom temporário**: **Ctrl + botão do meio + arrastar ←/→** dá zoom in/out
  centrado no ponto onde você pressionou (igual ao pan temporário).
- **Hide Panels / Panels**: o botão no menubar colapsa ou reabre a sidebar inteira.
  Em janelas com menos de 1000 px a sidebar colapsa sozinha (até você usar o botão).
- **Painéis flutuantes**: arraste o cabeçalho de um painel (ou clique em **⧉**) para
  soltá-lo como janela flutuante; arraste de volta sobre a sidebar para dockar.
  Duplo-clique no cabeçalho alterna entre dockado e flutuante. O canto inferior
  direito redimensiona a janela.
- **Menu de ferramentas flutuante**: arraste o **⠿** no topo da barra de ferramentas
  para soltá-la como paleta flutuante; solte perto da borda esquerda para dockar.
  Duplo-clique alterna. O botão **⤓** também docka.
- **Reset Layout** no menu View volta tudo ao padrão.
- Tamanhos, sidebar colapsada, **ordem dos painéis** e posição dos flutuantes ficam
  em `localStorage` (`ad.layout`).

## Sincronização com a comp do After Effects
- Quando o efeito renderiza, ele grava `comp.json` na pasta do projeto com
  **largura, altura, fps e duração em frames** da comp onde o efeito está aplicado.
- O app lê esse arquivo ao abrir o projeto, a cada save e em polling (3 s):
  o canvas, o FPS e o cabeçalho passam a usar os valores da comp.
- Com `comp.json` presente, o campo **FPS** fica bloqueado (sincronizado) e o
  `project.tsv` é salvo com o mesmo `C width height fps`.
- Sem `comp.json` (efeito nunca renderizou), o app mantém o comportamento antigo.

## Companion app: janela e save

- O app abre **maximizado** e traz a janela para frente (mesmo quando lançado pelo
  botão **Launch Animation Desk** no AE).
- **Instância única**: clicar Launch várias vezes foca a janela existente em vez de
  abrir outra.
- **Save estilo Mocha**: ao salvar (Ctrl+S / menu File → Save Project), o app grava
  o projeto, o token de auto-refresh e **fecha**; em seguida traz o **After Effects**
  para primeiro plano. Com o painel **Animation Desk** aberto no AE, o efeito
  atualiza sozinho.

## Preview da comp no Animation Desk

- O app cria um layer **AE Comp Preview** (referência, travado, 55% de opacidade)
  com o render da comp do AE **sem o layer do efeito** — no seu fluxo, o vídeo de
  fundo aparece para você animar por cima.
- A captura é feita pelo painel CEP **Animation Desk** (menu **View → Reload AE
  Comp Preview** dentro do painel): o JSX desativa o layer do efeito e salva frames
  com `CompItem.saveFrameToPng` (com espera/retry por arquivo). Comps com mais de
  120 frames são amostradas com passo (ex.: 30 s a 30 fps = 900 frames → um frame a
  cada 8, cobrindo a comp inteira em 113 PNGs); cada frame guarda a duração do passo.
- Ao abrir o projeto, o app **pede** uma captura automaticamente (o painel precisa
  estar aberto). **View → Reload AE Comp Preview** pede de novo.
- O app **não captura ao abrir**: ele só carrega os PNGs que já existem. A captura
  acontece quando você pede (menu acima). Diferente do Mocha, que recebe do host o
  frame atual da layer onde está aplicado; como o efeito fica num sólido, o vídeo
  está em outra layer e o AE não entrega isso ao efeito — por isso a captura é um
  render sob demanda (o layer do efeito é desativado durante ela).
- O layer de referência **não é salvo** no `project.tsv`/`strokes.json` e **não é
  renderizado** pelo efeito; ele existe só no app. A opacidade pode ser ajustada
  (padrão 55%) e o olho liga/desliga. O cadeado é fixo.
- Limitações: o painel precisa estar aberto e a captura usa o **comp ativo** no AE
  (ou o primeiro comp com o efeito). A comp fica bloqueada durante o render.

## Fundo transparente

- O efeito **não copia mais o layer de origem**: com o efeito ligado, o output é
  limpo para alpha 0 e só os desenhos do Animation Desk aparecem.
- O sólido/footage usado como base serve apenas de “container” — ele não aparece
  no render. Para ter um fundo, coloque outro layer abaixo ou use o Comp Background.
- Com **Enable Animation Desk** desligado, o efeito volta a passar o layer original
  (o sólido reaparece) — útil para comparar.

## Timeline e Xsheet

- **X** (ou o seletor **Timeline / Xsheet** no toolbar) troca entre a timeline
  horizontal e o **Xsheet** vertical: colunas por layer, frames por linha, nome do
  desenho na célula inicial, linha de continuidade nos holds e badges **K/B/I**.
  Clicar numa célula move o playhead para o frame e seleciona o desenho.
- **Hold +1**, **−1/+1** e presets **1s/2s/3s** ajustam a exposição do desenho.
- **Insert/Overwrite** define o que o **+ Drawing** faz: insere depois do desenho
  atual (empurrando os seguintes) ou substitui o desenho selecionado.
- **Ctrl+C / Ctrl+V** copiam/colam o desenho selecionado (clipboard interno).
- **Duplicate Drawing** preserva strokes, engine e brush ABR.
- **M** cicla o **mark** do desenho: None → Key → Breakdown → In-between. O badge
  **K/B/I** aparece na timeline e o mark persiste em `strokes.json`.
- Botões **‹ / ›** movem o desenho; **↑ / ↓** movem a layer.
- O paste funciona entre layers.
- Ainda não há cut ou drag-and-drop de desenhos, nem arrastar a exposição no Xsheet.

## Onion Skin

- **Alt+O** / **Shift+L** liga/desliga; `Ctrl+1/2/3` (depois) e `Shift+1/2/3` (antes).
- **By**: `Drawings` (padrão) ou `Frames` — em frames, usa o desenho ativo em cada
  frame e deduplica holds.
- **Cores** configuráveis para before/after (padrão vermelho/verde), com fade por
  distância.
- **Marked only** mostra só desenhos com mark (Key/Breakdown/In-between).
- **Opacity** global 5–60%.
- As preferências (on/off, counts, opacity, mode e cores) ficam em `localStorage`.

## Guides

- **Shift+G** liga/desliga o grid quadrado; o painel **Guides** controla o espaçamento.
- **Thirds** mostra as linhas de terços; **Center** mostra a cruz central.
- **Safe area** desenha os limites de ação (5%) e título (10%).
- **Perspective** desenha uma guia de 2 pontos com horizonte e dois VPs ajustáveis.
- As guias são overlay de exibição (não entram no PNG nem no render do AE) e ficam
  persistidas em `localStorage`.

## Camera View

- **Pan** (`✋`): arraste para mover o frame.
- **Zoom** (`⌕`): clique para 125%, `Alt+clique` para 80%.
- **Mouse wheel** dá zoom em torno do cursor (10%–800%).
- **Shift+M** ou **View → Fit Camera** reseta.
- **Flip View** (`Shift+F`): espelha a Camera View horizontalmente para checar
  simetria; não altera o desenho.
- O zoom é magnificação de exibição; o canvas mantém a resolução fixa.

## Toolbar

- Passe o mouse sobre uma ferramenta para ver **nome**, **atalho** e uma descrição
  curta do que ela faz.
- O tooltip também aparece no foco por teclado; o `title` nativo foi removido para
  não duplicar.

## Paint, Eyedropper e formas

- **Paint bucket** (`Alt+I`): preenche zonas fechadas com a cor atual.
  - `Tolerance`: diferença de cor aceita no fill.
  - `Gap close`: dilata as bordas para fechar pequenas aberturas.
  - `Mode`: **Paint** (repinta) ou **Paint Unpainted** (ignora áreas já preenchidas).
- **Colour Eyedropper** (`Alt+D`): pega a cor de um pixel do desenho.
- **Cutter** (`Alt+T`): desenhe um laço; o trecho dos strokes dentro do laço é
  removido e o resto é dividido em partes. Funciona em brush, pencil, eraser e
  polyline; shapes, text e paint fills não são cortados.
- **Pencil** (`Alt+/`): linha vetorial de espessura por pressão, sem textura/ABR.
- **Line / Rectangle / Ellipse**: arraste para criar; a espessura vem do Brush Size.
- **Polyline**: clique para adicionar pontos; `Enter`/duplo-clique finaliza; `Esc` cancela; clicar no primeiro ponto fecha.
- **Text**: clique no canvas, digite o texto e o tamanho no diálogo; aceita múltiplas linhas. **Duplo-clique** no texto ou **Edit → Edit Text** reabre para editar conteúdo/tamanho; a rotação é em torno do centro do bloco.
- Fills, formas, polylines e textos entram na pilha de strokes: undo/redo, copy/paste e `strokes.json` funcionam normalmente.
- Limitações: paint raster (sem colour zones), formas só com contorno, sem Pencil Editor/Contour/Centerline.

## Desenho: modificadores e estabilizador

- **Shift** antes ou durante o traço → linha reta do ponto inicial até o cursor.
- **Shift+Alt** → trava a linha em horizontal ou vertical.
- **Space** durante a linha reta → trava o ângulo; solte para liberar. Fora de um
  traço, `Space` continua dando play/stop.
- **Ctrl** durante o traço → fecha a forma (liga o fim ao início).
- **Alt** no início ou no fim perto de arte existente → conecta o traço ao ponto
  mais próximo (até 16 px).
- **Pen Stabilizer** no painel do brush: `Off`, `Average` (média dos últimos N
  pontos) ou `Pulled String` (o traço segue o cursor a uma distância fixa).
  `Amount` vai de 1 a 24 e fica salvo em `localStorage`.
- O stabilizer vale para brush, pencil e eraser; a linha reta ignora o stabilizer.
- Teste: `npm run app -- --test-modifiers` →
  `Documents\AnimationDesk\test-modifiers-result.json`.

## Select / Transform

- **Select** (`Alt+S`): clique num stroke, shape, polyline ou texto para selecionar.
- **Shift+click** adiciona/remove; arraste numa área vazia para um **marquee** ou
  **lasso** (botão Marquee/Lasso ou `L`); **Ctrl+A** seleciona toda a arte.
- Arraste dentro da bounding box para **mover** o grupo.
- Arraste os cantos ou as **alças no meio das bordas** para **escalar**.
- `Shift` durante o scale pelos cantos preserva a **proporção**.
- **Rotação**: alça acima do topo ou arraste **logo fora dos cantos**.
- **Eraser strokes** são selecionáveis e transformáveis.
- **Paint fills** são gravados como **raster patch** (bounds + PNG), então também
  podem ser movidos, escalados e rotacionados. Fills legacy sem patch só podem ser
  removidos com `Delete`/`Backspace`.
- `Delete`/`Backspace` remove a arte selecionada; setas movem 1 px (`Shift` = 10 px).
- `Esc` cancela o transform e limpa a seleção.
- Undo/redo agora usam um histórico unificado de até 80 snapshots, cobrindo
  strokes, fills, formas, polylines, textos, transforms e deletes.
- Limitação restante: texto rotaciona em torno do centro do bloco; a bounding box é recalculada.

## Edit Points (vértices)

- **Edit Points** (`Alt+Q`): clique num traço para ver os vértices.
- Arraste um vértice para mover.
- **`Ctrl+click`** num segmento para **inserir** um vértice (pressão interpolada).
  É o mesmo atalho do Contour Editor do Toon Boom.
- O painel **Edit Points** também tem **Add Vertex**, **Remove Vertex** e **Smooth / Straighten**.
- **Smooth Stroke** aplica média móvel (2 passadas) nos pontos internos, preservando as pontas.
- **Simplify** usa RDP (tolerância 1,5 px) para remover pontos redundantes do traço.
- Arraste as **alças Bézier** (out/in) para curvar; por padrão são espelhadas.
  `Alt+drag` numa alça move só um lado.
- Duplo-clique no vértice alterna handles; `Alt+click` remove os handles (segmentos retos).
- Com um vértice de brush/pencil selecionado, o campo **Width** (ou `[` / `]`)
  edita a espessura naquele vértice; **Reset Width** volta à pressão.
- **Convert Shape to Path** transforma rect (4 pontos), ellipse (24 pontos) ou line
  (2 pontos) em polyline editável com vértices, Bézier e width.
- `Delete` remove o vértice selecionado; setas movem; `Esc` cancela.
- Funciona em brush, pencil, polyline e shapes convertidos.
- Shapes nativos continuam paramétricos; converta para path para editar livremente.

## Layers

- **Opacity** por layer (0–100%) e **Blend**: Normal, Multiply, Screen, Add.
- O preview do app e o efeito nativo usam a mesma composição (8/16-bit no efeito).
- Projetos antigos sem esses campos carregam com opacity 100 / Normal.

## Playback e MFR

- O efeito declara `PF_OutFlag_NON_PARAM_VARY`, necessário porque o frame renderizado
  depende de `current_time`; sem isso o AE reaproveita o frame em cache no playback.
- Declara `PF_OutFlag2_SUPPORTS_THREADED_RENDERING` para **Multi-Frame Rendering**.
- O cache de PNGs é protegido por `std::mutex` e usa `shared_ptr`, para render
  concorrente seguro.

## Atalhos (preset Toon Boom)

O app inclui um preset inspirado no **Toon Boom Harmony** para que um animador já
familiarizado consiga trabalhar sem reaprender os comandos. Os atalhos só valem
quando a janela do Animation Desk está em foco; eles não sobrescrevem os atalhos do
After Effects. A referência completa está em **Help → Keyboard Shortcuts**.

| Ação | Atalho |
|---|---|
| Select / Brush / Eraser | `Alt+S` / `Alt+B` / `Alt+E` · ou segurar `S`/`B`/`E` |
| Desenho anterior / próximo | `F` / `G` |
| Frame anterior / próximo | `,` / `.` · `←` / `→` |
| Play / stop | `Space` · `Shift+Enter` |
| Novo / duplicar / deletar desenho | `F6` / `Alt+Shift+D` / `F7` |
| Estender exposição | `F5` |
| Nova layer | `Ctrl+R` |
| Mostrar / esconder layer | `A` / `D` |
| Onion skin | `Alt+O` · `Shift+L` |
| Onion 1/2/3 frames | `Ctrl+1/2/3` (depois) · `Shift+1/2/3` (antes) |
| Linha reta / H-V / travar ângulo | `Shift` / `Shift+Alt` / `Space` durante o traço |
| Fechar forma / conectar | `Ctrl` durante o traço / `Alt` no início ou fim |
| Pen stabilizer | painel do Brush (Average / Pulled String) |
| Undo / redo | `Ctrl+Z` / `Ctrl+Shift+Z` |
| Salvar projeto | `Ctrl+S` |

## Build do efeito

Pré-requisitos:
- Visual Studio Build Tools 2022 com workload C++ e Windows SDK.
- AE SDK em `vendor/AfterEffectsSDK` (não versionado).

```powershell
cmd /c call scripts\build-effect.bat
```

Saída:

```
build\ae-plugins\AnimationDesk.aex
```

Instalação (admin):

```
C:\Program Files\Adobe\Common\Plug-ins\7.0\MediaCore\AnimationDesk.aex
```

## Estrutura

```
effect/AnimationDesk/     # efeito nativo (C++ / AE SDK)
app/                      # companion app Electron (main.js + dist)
build/ae-plugins/         # .aex compilado
scripts/                  # build, install, teste AE, parser ABR
src/abr/                  # parser ABR (MIT, brush-viewer)
spikes/cep-canvas/        # UI compartilhada
docs/                     # pesquisa, plano, arquitetura
vendor/AfterEffectsSDK/   # SDK (gitignored)
```

## Decisões atuais

- **Modelo Mocha:** efeito nativo + companion app; o efeito é o renderer, o app é a UI.
- **Windows-only**; AE 2025+ (validado no AE 2026.5 / 26.5).
- **Pixel + Vector v1** nos brushes; ABR v6.2/v10.2 integrado.
- **Uso interno/estúdio**; licença a definir.

## Próximo marco

- [x] Build Tools + Windows SDK instalados.
- [x] Efeito compila e exporta `EffectMain`/`PluginDataEntryFunction`.
- [x] Companion app Electron empacotado e testado (24 frames salvos).
- [x] Preset de atalhos Toon Boom + diálogo Help → Keyboard Shortcuts.
- [x] `.aex` 1.0 instalado no MediaCore.
- [x] Render validado no AE 2026.5 (frame 0007 no solid).
- [x] Brushes Pixel + Vector v1 + ABR v6.2/v10.2 (18 e 263 pontas testadas).
- [x] Botão **Reload Project** (`PF_OutFlag_FORCE_RERENDER`) no Effect Controls.
- [x] Persistência de strokes/engine/ABR em `strokes.json` + `base/`.
- [x] Copy/paste de desenho + reordenar desenho/layer.
- [x] Fallback de frames em cache quando o antivírus bloqueia `project/frames` (validado no AE).
- [x] Zoom/pan na Camera View + fit camera.
- [x] Paint bucket (tolerance/gap close), eyedropper e formas Line/Rect/Ellipse.
- [x] Pencil, Polyline e Text.
- [x] Select/Move/Scale/Rotate + histórico unificado de undo/redo.
- [x] Select: alças de borda, Shift preserva proporção e rotação fora dos cantos.
- [x] Multi-select: Shift+click, marquee e Ctrl+A.
- [x] Lasso selection, eraser strokes selecionáveis e paint fills removíveis.
- [x] Paint fills como raster patch: transformáveis (move/scale/rotate).
- [x] Edição de texto por duplo-clique/Edit Text + rotação no centro do bloco.
- [x] Layer opacity + blend modes (Normal/Multiply/Screen/Add) no app e no código do efeito.
- [x] Onion skin avançado: cores configuráveis, modo desenho/frame e preferências persistidas.
- [x] Marked drawings: Key/Breakdown/In-between (M), badge na timeline e filtro Marked only no onion.
- [x] Shift linha reta, Shift+Alt H/V, Space trava o ângulo; Ctrl fecha a forma; Alt conecta.
- [x] Pen stabilizer Average/Pulled String (amount persistido).
- [x] Fix playback (`NON_PARAM_VARY`) + MFR compilados no build novo.
- [x] Instalar o `.aex` novo no MediaCore (hash confere).
- [x] Validar playback: 4 frames, 4 hashes diferentes.
- [x] Project path por efeito + Project Folder com IFileOpenDialog (colar caminho).
- [x] Auto-refresh via painel CEP (app grava token → painel invalida o cache; validado nos dois sentidos).
- [x] Xsheet vertical (`X`) com holds, badges K/B/I e clique no frame.
- [x] Comandos de exposição: Hold, ±1, presets 1s/2s/3s e Insert/Overwrite.
- [x] Correção de layout: canvas não cobre mais o toolbar da timeline.
- [ ] Confirmar visualmente que o aviso de MFR sumiu no AE.
- [x] Edit Points (vértices de brush/pencil/polyline/shape).
- [x] Smooth Stroke + Simplify (RDP) nos traços selecionados.
- [x] Cutter (`Alt+T`) com corte por interseção e divisão em partes.
- [x] Guides: grid quadrado, terços, centro e safe area (`Shift+G`), persistidos.
- [x] Perspective guide de 2 pontos (horizonte + VP1/VP2 ajustáveis).
- [x] Flip View (`Shift+F`) para checar simetria sem alterar o desenho.
- [x] Paint Unpainted: ignora áreas já preenchidas.
- [x] Tooltips com nome, atalho e descrição nas ferramentas da toolbar.
- [x] Alças Bézier no Edit Points (linked, Alt+drag independente).
- [x] Width por vértice no brush/pencil (slider, `[`/`]`, Reset Width).
- [x] Convert Shape to Path (rect/ellipse/line → polyline editável).
- [ ] Validar manualmente os cliques de Launch e Reload Project.
- [x] Auto-refresh: app salva → efeito atualiza sem clique (painel CEP aberto).
- [ ] Remover a dependência do painel aberto (AEGP idle hook / BridgeTalk).
- [ ] Texturas/dual brush/dinâmicas dos brushes (ABR v10.2 já ok).
- [ ] Vector editável de verdade.
