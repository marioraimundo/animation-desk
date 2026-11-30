# Manual de uso — Animation Desk

Este é o manual do companion app. Para instalar o efeito, o app e o painel CEP, veja **[INSTALL.md](INSTALL.md)**.

## 1. Visão geral

O Animation Desk é uma mesa de animação 2D frame a frame. O **After Effects** fornece a comp, o enquadramento e o render final; o app fornece o desenho, a timeline/Xsheet, o paint e as referências.

A janela tem cinco áreas:

- **Menubar**: File, Edit, View, Animation, Layer, Help.
- **Toolbar vertical**: ferramentas de desenho, seleção, pan/zoom, onion e flip.
- **Camera View**: o canvas onde você desenha; aceita pan, zoom, onion e light table.
- **Sidebar direita**: painéis dockáveis (Tool Properties, Colour, Light Table, Onion Skin, Guides, Log). Arraste cabeçalhos para reordenar ou soltar como painel flutuante.
- **Timeline / Xsheet**: exposição, layers, holds e navegação de frames.

Painéis podem ser escondidos com **Hide Panels / Panels**, flutuados com **⧉** e reorganizados. **View > Reset Layout** volta ao padrão. O layout fica em `localStorage`.

## 2. Projeto, save e sincronização

- O projeto vive em uma pasta própria em `Documents\AnimationDesk\projects\project_<timestamp>`.
- **Cada nova instância do efeito** ganha uma pasta nova automaticamente; efeitos já existentes mantêm a pasta salva no `sequence_data`.
- **Launch Animation Desk** prepara um projeto novo se a pasta ainda não tem `project.tsv` (ou se é a pasta legada compartilhada), grava as settings da comp e solicita o preview das layers abaixo do sólido.
- **New Project** no Effect Controls cria outra pasta, grava `comp.json` e pede ao painel CEP para capturar o preview da comp.
- **Reload Project** atualiza `comp.json`, pede a recaptura do preview e força o AE a reler o projeto; não apaga a animação existente.
- Se a pasta tiver `comp.json` mas ainda não tiver `project.tsv`, o app cria um **projeto vazio** com as settings da comp e carrega o preview quando existir; o `project.tsv` é gravado no primeiro Save.
- **File > Save Project** (`Ctrl+S`) grava:
  - `project.tsv` — manifest lido pelo efeito;
  - `strokes.json` — traços, brushes ABR usados, marks e bases;
  - `frames/` — PNGs compostos que o AE renderiza;
  - `base/` — arte base sem os strokes.
- No fluxo padrão, o Save **fecha o app** e traz o AE para frente (estilo Mocha).
- Se o efeito gravar `comp.json`, o app sincroniza **largura, altura, FPS e duração** da comp. O campo FPS fica bloqueado enquanto o `comp.json` existir.
- O app abre maximizado e é **instância única**: Launch repetido foca a janela existente.
- Se o antivírus bloquear a escrita em `frames/`, o app grava em `%LOCALAPPDATA%\AnimationDesk\frames-cache\<hash>` e atualiza o manifest; o projeto continua funcionando.

## 3. Ferramentas

| Ferramenta | Atalho | O que faz |
|---|---|---|
| Select | `Alt+S` / segurar `S` | Seleciona, move, escala e rotaciona arte |
| Edit Points | `Alt+Q` | Edita vértices, alças Bézier e largura |
| Brush | `Alt+B` / segurar `B` | Pincel pixel com pressão e pontas ABR |
| Pencil | `Alt+/` | Linha vetorial suave com pressão |
| Eraser | `Alt+E` / segurar `E` | Apaga com stroke de eraser |
| Cutter | `Alt+T` | Laço que remove o trecho interno dos traços |
| Paint | `Alt+I` | Balde de tinta (zonas fechadas) |
| Close Gap | `Alt+C` | Linha invisível que fecha vazamentos para o Paint |
| Invisible Stroke | `Alt+V` | Barreira invisível à mão livre para o Paint |
| Eyedropper | `Alt+D` | Pega a cor de um pixel |
| Line / Rect / Ellipse | — | Formas por arraste |
| Polyline | — | Pontos com Bézier; `Enter` finaliza |
| Text | — | Texto editável |
| Pan | `H` | Move a câmera (ou botão do meio) |
| Zoom | — | Clique 125%, `Alt+clique` 80%; wheel e Ctrl+meio |
| Onion | `Alt+O` / `Shift+L` | Liga/desliga o onion skin |
| Flip View | `Shift+F` | Espelha a exibição para checar simetria |

Passe o mouse sobre uma ferramenta para ver nome, atalho e descrição.

### Modificadores de desenho

- **Shift** antes/durante o traço: linha reta.
- **Shift+Alt**: trava horizontal/vertical.
- **Space** durante a linha reta: trava o ângulo; solte para liberar.
- **Ctrl** durante o traço: fecha a forma.
- **Alt** no início/fim perto de arte existente: conecta ao ponto mais próximo (até 16 px).
- **`[` / `]`**: diminui/aumenta o brush (ou a largura do vértice no Edit Points).
- **Pen Stabilizer**: Off, Average ou Pulled String; amount 1–24; persistido.

### Brush Library e ABR

O painel do Brush tem **Load .ABR...** para importar pontas do Photoshop. São usados tip, size, spacing, angle e roundness; texturas/dual brush ficam para uma fase futura. A biblioteca ABR completa não é salva entre sessões, mas as pontas usadas nos strokes são embutidas no `strokes.json`.

## 4. Paint, Ink e barreiras

O seletor **Mode** do Paint tem quatro modos:

- **Paint**: preenche a zona clicada; clicar numa área já pintada repinta.
- **Paint Unpainted**: ignora cliques em áreas já preenchidas.
- **Unpaint**: apaga a região preenchida clicada (usa patch com `destination-out`; funciona no undo/redo).
- **Ink**: recolore todos os traços da mesma cor do traço clicado.

Opções:

- **Tolerance**: diferença de cor aceita no flood fill.
- **Gap close**: dilata as bordas de 0 a 3 px para fechar pequenas aberturas.

### Close Gap e Invisible Stroke

São **barreiras invisíveis**: bloqueiam o Paint, mas não aparecem no desenho, no PNG salvo nem no render do AE.

- **Close Gap** (`Alt+C`): arraste uma linha reta sobre a abertura.
- **Invisible Stroke** (`Alt+V`): desenhe uma barreira à mão livre.
- No editor, as barreiras aparecem em **rosa tracejado** sobre o desenho selecionado.
- Elas entram no undo/redo e ficam em `strokes.json`; não são selecionáveis/cortáveis com Select/Cutter.
- Para remover, use undo ou um stroke de área seletiva compatível (a barreira não é desenhada no canvas).

### Hide lines

O layer tem **Hide lines (see fills only)**: mostra só os fills, escondendo as linhas. É uma opção de exibição persistida no `project.tsv`; não altera a arte.

## 5. Cor e paleta

- O painel **Colour** tem um color picker livre (**Current**), a paleta e os botões **+ Swatch**, **− Swatch** e **Reset**.
- Clique num swatch para usar a cor; o swatch ativo fica com borda laranja e o selecionado com anel branco.
- A paleta e a cor atual persistem em `localStorage`.
- **Eyedropper** (`Alt+D`) pega a cor de um pixel do desenho.

## 6. Seleção, transform e Edit Points

### Select / Transform

- Clique seleciona um stroke/shape/polyline/texto.
- **Shift+click** adiciona/remove; **Ctrl+A** seleciona toda a arte.
- Arraste numa área vazia para **marquee**; **L** alterna marquee/lasso.
- Arraste dentro da bounding box para mover; cantos/bordas escalam; arraste logo fora dos cantos (ou a alça do topo) para rotacionar.
- **Shift** no scale pelos cantos preserva a proporção.
- Setas movem 1 px (`Shift` = 10 px); `Delete`/`Backspace` remove; `Esc` cancela.
- Fills de paint são raster patches e também podem ser movidos/escalados/rotacionados.

### Edit Points

- **Alt+Q**: clique num traço para ver os vértices.
- Arraste vértices; `Ctrl+click` num segmento insere um ponto.
- **Shift+click** adiciona/remove vértices da seleção; arraste qualquer vértice selecionado para mover o grupo inteiro.
- `Delete` remove todos os vértices selecionados; **Width** (ou `[`/`]`) aplica a largura a todos.
- Arraste as alças Bézier; `Alt+drag` move só um lado.
- Duplo-clique no vértice alterna handles; `Alt+click` remove os handles.
- **Width** (ou `[`/`]`) edita a largura naquele vértice; **Reset Width** volta à pressão.
- **Smooth Stroke** (média móvel) e **Simplify** (RDP 1,5 px) limpam o traço.
- **Convert Shape to Path** transforma rect/ellipse/line em polyline editável.

## 7. Layers

- **Opacity** 0–100% e **Blend**: Normal, Multiply, Screen, Add (app e efeito).
- **Visible**, **Locked** e **Hide lines** por layer.
- **A** mostra / **D** esconde a layer selecionada; **Ctrl+Alt+L** trava/destrava.
- **Ctrl+R** cria layer; **Shift+N** também; **↑/↓** movem a layer na ordem; Edit menu tem duplicar/deletar.

## 8. Timeline e Xsheet

### Timeline horizontal

- Cada layer é uma linha; cada bloco é um desenho com sua duração.
- Clique num bloco seleciona o desenho; clique na régua/área move o playhead.
- Arraste a **borda direita** do bloco para mudar a exposição.
- Arraste o **corpo** do bloco para reordenar; solte sobre outra layer para mover o desenho para ela.
- **Duplo clique** no bloco abre o campo **Name** para renomear.
- Nomes repetidos recebem sufixo `_2`, `_3` etc.

### Xsheet vertical (`X`)

- Colunas por layer, linhas por frame.
- A célula inicial mostra o nome e o badge K/B/I; os holds mostram a linha de continuidade.
- Clique numa célula move o playhead para o frame e seleciona o desenho.
- Arraste a célula inicial para cima/baixo para ajustar a exposição.
- Clique no cabeçalho da coluna para selecionar a layer.

### Exposição

- **Hold +1** (`F5`): aumenta a exposição do desenho.
- **−1 / +1** e presets **1s / 2s / 3s**.
- Teclas `1`/`2`/`3` aplicam exposição; `+`/`-` aumentam/diminuem.
- **Insert / Overwrite** define o comportamento do **+ Drawing** (`F6`): insere depois do atual ou substitui o atual.
- **Key**: alterna o mark Key do desenho.
- **Clear**: esvazia a arte do desenho mantendo a célula.
- **F7** deleta o desenho; **Ctrl+C / Ctrl+V** copiam/colam o desenho (funciona entre layers).

### Marks e onion

- **M** cicla None → Key → Breakdown → In-between.
- Badge **K/B/I** na timeline/Xsheet; marks persistem.
- Onion: `Alt+O` / `Shift+L`; before/after 0–3; opacidade 5–60%; modo **Drawings** ou **Frames**; filtro **Marked only**; cores configuráveis.
- `Ctrl+1/2/3` ajusta onion **depois**; `Shift+1/2/3` ajusta **antes**.

## 9. Light Table e AE Comp Preview

- **Light Table**: escolha layer + desenho, marque **Pin reference** e ajuste a opacidade. O desenho aparece tingido de azul sob a arte. **Pin current drawing** fixa o desenho selecionado. O estado persiste em `localStorage`.
- **AE Comp Preview**: o painel CEP captura **apenas as layers abaixo do sólido com o efeito** (o sólido e as layers acima dele ficam ocultos durante a captura) e o app cria um layer de referência **AE Comp Preview** (travado, 55%). Ele não é salvo no projeto nem renderizado pelo AE.
- No app, use **View > Reload AE Comp Preview** (com o painel CEP aberto e uma comp ativa no AE).

## 10. Importar imagem

- **File > Import Image...** ou arraste um PNG/JPG para a janela.
- Cria um layer novo no topo, com o desenho durando a cena inteira (ou a duração da comp, se maior).
- A imagem é ajustada à comp mantendo a proporção.
- No save, o app grava o base e o frame composto; a imagem aparece no AE.
- Você pode desenhar por cima, pintar e usar Hide lines normalmente.

## 11. Camera View, guides e flip

- **Pan**: `H`, botão do meio, ou ferramenta Pan.
- **Zoom**: clique (125%), `Alt+clique` (80%), wheel; **Ctrl + botão do meio + arrastar ←/→** dá zoom temporário centrado no ponto.
- **Shift+M** ou View > Fit Camera reseta.
- **Brush ring**: anel do tamanho real do brush/pencil/eraser, acompanhando o zoom.
- **Guides** (painel Guides): grid quadrado (`Shift+G`), espaçamento, terços, centro, safe area 5%/10% e perspectiva de 2 pontos com horizonte/VP1/VP2. Tudo é overlay de exibição e persiste em `localStorage`.
- **Flip View** (`Shift+F`): espelha a exibição horizontalmente; não altera o desenho.

## 12. Atalhos

| Ação | Atalho |
|---|---|
| Salvar projeto | `Ctrl+S` |
| Undo / redo | `Ctrl+Z` / `Ctrl+Shift+Z` (ou `Ctrl+Y`) |
| Copiar / colar desenho | `Ctrl+C` / `Ctrl+V` |
| Selecionar toda a arte | `Ctrl+A` |
| Nova layer | `Ctrl+R` / `Shift+N` |
| Travar/destravar layer | `Ctrl+Alt+L` |
| Mostrar / esconder layer | `A` / `D` |
| Novo / deletar desenho | `F6` / `F7` |
| Hold +1 | `F5` |
| Desenho anterior / próximo | `F` / `G` |
| Frame anterior / próximo | `,` / `.` · `←` / `→` |
| Play / stop | `Space` / `Shift+Enter` |
| Primeiro / último frame | `Home` / `End` |
| Timeline / Xsheet | `X` |
| Mark Key/Breakdown/In-between | `M` |
| Onion | `Alt+O` / `Shift+L` |
| Onion after 1/2/3 | `Ctrl+1/2/3` |
| Onion before 1/2/3 | `Shift+1/2/3` |
| Grid | `Shift+G` |
| Flip View | `Shift+F` |
| Fit Camera | `Shift+M` |
| Pan | `H` |
| Brush size | `[` / `]` |
| Ferramentas temporárias | segurar `S` / `B` / `E` |
| Select / Brush / Pencil / Eraser | `Alt+S` / `Alt+B` / `Alt+/` / `Alt+E` |
| Paint / Close Gap / Invisible Stroke | `Alt+I` / `Alt+C` / `Alt+V` |
| Cutter / Eyedropper / Edit Points | `Alt+T` / `Alt+D` / `Alt+Q` |
| Cancelar / limpar seleção | `Esc` |

A referência também está em **Help > Keyboard Shortcuts** dentro do app.

## 13. Limitações atuais

- Paint é raster (colour zones ainda não são vetoriais).
- Brushes ABR usam tip/size/spacing/angle/roundness; texturas e dual brush ainda não.
- Blend modes disponíveis: Normal, Multiply, Screen, Add.
- Onion é da layer selecionada; não é global.
- Light Table fixa um desenho por vez.
- Auto-refresh depende do painel CEP aberto; sem ele, use **Reload Project**.
- O app ainda não tem cut de exposição nem drag-and-drop de desenho entre frames no Xsheet (copy/paste e arraste de bloco existem).
- O `.aex` e o app são alpha e não assinados.

## 14. Arquivos e recuperação

- `project.tsv`: manifest de layers/frames lido pelo efeito.
- `strokes.json`: traços, brushes, marks e bases; é o que permite reabrir e continuar editando.
- `frames/`: PNGs compostos usados pelo efeito.
- `base/`: imagens base sem strokes.
- `comp.json`: settings da comp (width/height/fps/duração).
- `preview/`: frames da comp capturados pelo painel CEP.
- `%LOCALAPPDATA%\AnimationDesk\refresh.json`: token de auto-refresh.
- `%LOCALAPPDATA%\AnimationDesk\frames-cache\`: fallback quando o antivírus bloqueia `frames/`.

Se algo parecer perdido, **não delete a pasta do projeto**: `project.tsv` e `strokes.json` são texto e podem ser inspecionados/backupados. O PNG composto em `frames/` é apenas o resultado renderizado.
