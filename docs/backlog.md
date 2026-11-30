# Backlog — Animation Desk

Atualizado em 30/11/2026, após a modularização da UI, testes em paralelo e seleção múltipla de vértices.

## Concluído nesta sessão

- Playback no AE: `PF_OutFlag_NON_PARAM_VARY` + `PF_OutFlag2_SUPPORTS_THREADED_RENDERING`,
  PiPL sincronizado e build instalado no MediaCore.
- Modificadores de desenho: `Shift` linha reta, `Shift+Alt` H/V, `Space` trava o
  ângulo, `Ctrl` fecha a forma e `Alt` conecta ao ponto mais próximo da arte.
- Pen Stabilizer: Average e Pulled String, amount 1–24, persistido.
- Onion Skin avançado: cores before/after, modo por desenho ou frame, filtro
  **Marked only** e preferências persistidas.
- Marked drawings: Key / Breakdown / In-between (`M`), badge K/B/I na timeline e
  persistência em `strokes.json`.
- Select/Transform: alças no meio das bordas, `Shift` preserva a proporção e
  rotação arrastando logo fora dos cantos.
- Smooth Stroke + Simplify (RDP) no painel Edit Points.
- Cutter (`Alt+T`): laço remove o trecho interno e divide os strokes em partes.
- Guides: grid quadrado, terços, centro e perspectiva de 2 pontos com horizonte e
  VPs ajustáveis; tudo persistido em `localStorage`.
- Paint Unpainted: ignora cliques em áreas já pintadas.
- Tooltips customizados na toolbar: nome, atalho e descrição curta ao passar o mouse
  (ou focar pelo teclado).
- Flip View (`Shift+F`) e Safe Area (5%/10%) no painel Guides; o Flip apenas espelha
  a exibição, sem alterar o desenho.
- Efeito **179.712 bytes instalado**: project path por effect instance
  (`sequence_data` + `PF_Cmd_GET_FLATTENED_SEQUENCE_DATA`) e **Project Folder**
  usando `IFileOpenDialog` (barra de endereço + colar). O ECW mostra o nome da
  pasta do projeto em destaque e o caminho completo em linha menor.
- Project path validado: `project-testpath` (layers invisíveis) renderiza em branco;
  `project` traz o desenho de volta; a troca ao vivo funciona.
- Parâmetro interno **Refresh Token (internal)** dentro do grupo recolhido
  **Advanced (bridge)** — invisível no dia a dia, usado só pela ponte.
- **Auto-refresh via CEP validado nos dois sentidos** (desenho some/aparece sem
  Reload): o app grava `%LOCALAPPDATA%\AnimationDesk\refresh.json` no save, o
  painel **Animation Desk Bridge** detecta o token e incrementa o Refresh Token
  de cada efeito, invalidando o cache. Ver `docs/cep-bridge.md`.
- App reempacotado em `Documents\AnimationDesk\AnimationDesk.exe` com o token
  de auto-refresh.
- Testes: `--test`, `--test-modifiers`, `--test-xsheet`, `--test-layout`,
  `--test-comp`, `--test-preview`, `--test-paint`, `--test-vertex` e `--test-persist` passando.
- **Infra**: repositório público no GitHub (`marioraimundo/animation-desk`), README,
  `docs/INSTALL.md` e `docs/MANUAL.md`; UI dividida em 25 fragmentos em
  `spikes/cep-canvas/src/` com build `scripts/build-ui.js`; `npm run test:all`
  roda a suíte inteira em paralelo (userData e cópias de projeto isoladas) e
  `scripts/build-app.ps1` empacota/instala de forma reproduzível.
- **Xsheet** (`X` ou Timeline/Xsheet no toolbar): grid vertical com uma coluna por
  layer, uma linha por frame, nome do desenho na célula inicial, linha de
  continuidade nos holds, badges K/B/I, linha do frame atual e clique que leva o
  playhead para o frame mantendo a seleção do desenho.
- **Layout responsivo e dockável**: splitters arrastáveis (ferramentas, sidebar e
  timeline), ferramentas com 1 coluna mínima e ícones que encolhem até 20 px,
  botão **Hide Panels/ Panels** com colapso automático abaixo de 1000 px, painéis
  flutuantes (arraste o cabeçalho ou use **⧉**) que dockam de volta ao soltar sobre
  a sidebar, e **Reset Layout** no menu View. Tamanhos, floats e **ordem dos
  painéis** em `localStorage`.
- **Zoom temporário**: **Ctrl + botão do meio + arrastar ←/→** (zoom centrado no
  ponto do clique), sem trocar de ferramenta.
- **Sincronização com a comp**: o efeito grava `comp.json` (width/height/fps/duração)
  e o app aplica ao canvas, FPS e manifest; o campo FPS fica bloqueado. Testado com
  comp 1920×1080@30 → app mudou ao vivo e voltou ao renderizar a comp 1280×720@24.
- **Projeto por instância**: cada novo efeito ganha uma pasta própria em
  `Documents\AnimationDesk\projects\project_<timestamp>`; efeitos antigos com a
  pasta legada migram no **Launch**. **Launch** prepara um projeto vazio com as
  settings da comp e pede o preview das **layers abaixo do sólido**; **New Project**
  cria outra pasta; **Reload Project** grava `comp.json` e pede a recaptura.
  Se a pasta tem `comp.json` mas não tem `project.tsv`, o app cria o projeto
  vazio com as settings/preview da comp.
- **Fundo transparente**: o efeito não copia mais o layer de origem — com Enable ON
  o output é alpha 0 + desenhos (sólido some); com Enable OFF o sólido volta.
  Testado: ON = 0,35% de cobertura (desenho), OFF = branco 100% (sólido).
- **Extensões unificadas**: Bridge e Spike viraram uma única extensão CEP
  **Animation Desk** (`spikes/cep-canvas`), com auto-refresh, preview da comp e o
  app dentro do AE. O `install-cep.ps1` remove as antigas e instala só essa
  (reinicie o AE depois).
- **App: instância única, maximizado e save estilo Mocha**: Launch repetido foca a
  janela existente; o app abre maximizado; ao salvar ele fecha, grava o token e traz
  o AE para primeiro plano (o efeito atualiza via painel). Testado: 1 janela, Zoom
  maximizado, Ctrl+S → app fecha, AE em foreground, token atualizado.
- **Preview com vídeo (teste real)**: comp de **30 s a 30 fps** (900 frames) com um
  vídeo em loop + sólido com efeito → captura amostrada a cada 8 frames = **113
  PNGs** cobrindo os 30 s; app carregou os **113 frames** no layer AE Comp Preview.
  `--test-preview` cobre o layer; comps longas agora usam passo automático.
- **Comandos de exposição** no toolbar: Hold +1, −1/+1, presets **1s/2s/3s** e modo
  **Insert/Overwrite** para o `+ Drawing`. Estado do modo persistido.
- **Exposição editável direto na timeline/Xsheet**: arraste a célula inicial no
  Xsheet (↑/↓) ou a borda direita do bloco na timeline (←/→) para ajustar a duração;
  arraste o corpo do bloco para reordenar ou mover o desenho para outro layer
  (marcador de inserção); **Key** alterna o mark do desenho e **Clear** esvazia a
  arte mantendo a célula; **duplo clique** no bloco abre o campo de nome (nomes
  repetidos ganham sufixo `_2`, `_3`…).
- **Paint/Ink**: **Unpaint** apaga a região preenchida (patch com
  `destination-out`, funciona no undo/redo), **Ink** recolore todos os traços da
  cor clicada e **Hide lines** por layer mostra só os fills (flag persistida no
  `project.tsv`, coluna 9). `--test-paint` cobre os três.
- **Edit Points múltiplo**: **Shift+clique** adiciona/remove vértices, arrastar
  move o grupo, largura/nudge/Delete aplicam a todos; overlay marca o ativo em
  laranja e os demais em amarelo. `--test-vertex` cobre.
- **Paleta editável** no painel Colour: color picker livre (`Current`), **+ Swatch**
  para guardar a cor atual, **− Swatch** e **Reset**; paleta e cor atual persistem
  em `localStorage`. O swatch selecionado ganha um anel branco e o ativo fica com a
  borda laranja.
- **Light Table** (painel próprio): fixa um desenho de qualquer layer como referência
  azul desenhada sob a arte, com opacidade ajustável, **Pin current drawing** e
  persistência em `localStorage`.
- **Import Image**: **File → Import Image...** (ou arraste PNG/JPG para a janela)
  cria um layer novo no topo, com o desenho durando a cena inteira (ou a duração da
  comp, se maior); o save grava o base e o frame composto, então a imagem aparece
  no AE.
- **Brush ring**: anel com o tamanho real do pincel (brush/pencil/eraser) que
  acompanha o zoom e some ao pan/zoom/play.
- Correção de layout: o canvas (`#preview`) cobria o toolbar da timeline em janelas
  menores; o workspace agora recorta o canvas e a timeline fica acima no stacking.
- Pesquisa de UI/workflow do Harmony consolidada em `docs/toonboom-ui-research.md`
  (mapa de views, Timeline vs Xsheet, exposição, onion, câmera e vídeos oficiais).

## Próximas tarefas (ordem sugerida)

### Precisa do usuário (AE/UAC)

1. Confirmar visualmente que o banner de **Multi-Frame Rendering** sumiu ao abrir
   o efeito no AE 2026.5.
2. Validar manualmente **Launch Animation Desk** e **Reload Project** no Effect
   Controls.
3. Reabrir o painel **Animation Desk** (Window > Extensions) ou reiniciar o AE
   para carregar a UI nova: Ink, Hide lines, paleta editável, Light Table,
   Import Image, renomear desenhos, brush ring, Close Gap/Invisible Stroke,
   seleção múltipla de vértices e arrastar exposição/blocos.
4. Instalar builds futuros do `.aex` (UAC). O atalho **Instalar Animation Desk
   (admin)** está na área de trabalho.

### Autônomas (app Electron)

4. **Auto-refresh**: feito via painel CEP (`docs/cep-bridge.md`). O next opcional é
   remover a dependência do painel aberto com AEGP idle hook ou BridgeTalk.
   - O botão **Reload Project** permanece como fallback.
5. **Timeline/Xsheet**: Hold, −1/+1, presets 1s/2s/3s, Insert/Overwrite, Key,
   Clear, arrastar para exposição, reordenar e mover entre layers já feitos.
   Próximo: copiar/colar exposição e seleção por coluna no Xsheet.
6. **Xsheet**: view vertical com colunas por layer, holds, clique no frame e arraste
   vertical para exposição feitos. Próximo: seleção por coluna e drag entre colunas.
7. **Contour/Centerline**: seleção múltipla de vértices com Shift feita. Faltam
   lasso de vértices, Show Contour Editor Control e Pencil Editor com textura.
8. **Paint/Ink**: Paint Unpainted, Unpaint, Ink, Hide lines, Close Gap e
   Invisible Stroke feitos. Próximo: stencil/overlay brush, edit gradient/texture
   e Repaint explícito (hoje o Paint já repinta a zona).
9. **Guides**: ruler, isometric e perspectiva 1/3/4/5 pontos.
10. **Brushes**: texturas/dual brush/dinâmicas do ABR, scattering.
11. **Vector editável de verdade**: formas paramétricas + contorno.

### Efeito/AE (exige rebuild + UAC)

12. Mais blend modes (Overlay, Softlight, Hardlight, Difference etc.).
13. Auto-refresh sem painel (AEGP idle hook / BridgeTalk).
14. Assinatura/instalador do `.aex`.

## Comandos úteis

```powershell
npm run test:all
npm run app -- --test
npm run app -- --test-modifiers
npm run app -- --test-xsheet
npm run app -- --test-layout
npm run app -- --test-comp
npm run app -- --test-preview
npm run app -- --test-paint
npm run app -- --test-vertex
npm run app -- "<tempDir>" --test-persist

# Build/instalação reproduzível
powershell -ExecutionPolicy Bypass -File scripts\build-app.ps1 -Install -InstallCep

# Auto-refresh (painel CEP, sem admin)
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\install-cep.ps1
```

Resultados dos testes:

- `Documents\AnimationDesk\test-result.json`
- `Documents\AnimationDesk\test-modifiers-result.json`
- `Documents\AnimationDesk\test-vertex-result.json`
- `<tempDir>\test-persist-result.json`
