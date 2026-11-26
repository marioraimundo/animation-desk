# Notas do manual Toon Boom Harmony 21 Premium

Fonte: <https://docs.toonboom.com/help/harmony-21/premium/book/about-user-guide.html>
Lido em 24/11/2026. Resumo dos pontos relevantes para o Animation Desk.

## 1. Desenho

### Brush vs Pencil

- **Brush**: pode ser vetorial ou bitmap; no vetor é uma forma preenchida com contorno
  editável; no bitmap os traços são achatados.
- **Pencil**: somente vetorial; é uma centerline com espessura e textura aplicáveis
  depois. É mais leve e fácil de ajustar que o brush.
- **Textured Pencil**: vetorial, textura leve; boa opção intermediária.
- **Textured Vector Brush**: textura bitmap dentro de um brush vetorial; pesa mais e
  perde qualidade ao escalar.
- **Bitmap Brush**: achatado, editável só pixel a pixel.

### Modificadores ao desenhar (importante para “feel”)

- `Shift` antes/durante o traço → linha reta.
- `Space` durante a linha reta → trava o ângulo.
- `Shift+Alt` → linha reta horizontal/vertical.
- `Ctrl` durante o traço → fecha a forma.
- `Alt` no início perto de arte existente → conecta o início ao traço existente.
- `Alt` no fim perto de arte existente → conecta o fim.
- Segurar `O` e arrastar → ajusta o tamanho do brush; com a ponta borracha do tablet,
  ajusta o eraser.
- **Pen Stabilizer**: Average ou Pulled String, com distância configurável; funciona
  com Brush, Pencil, Stamp e Stroke (opcionalmente Eraser).

### Edição de linhas

- **Contour Editor** (`Alt+Q`): edita contorno/vértices e alças Bézier.
- **Centerline Editor** (`Alt+W`): edita a linha central de brush strokes.
- **Pencil Editor**: espessura, pontas e textura de linhas de lápis.
- `Ctrl+click` no contorno → adiciona ponto.
- Selecionar ponto + `Delete/Backspace` → remove ponto.
- `Alt+click` no ponto → remove as alças Bézier e deixa reto.
- `Alt+drag` numa alça → move só um lado.
- Selecionar vários pontos: `Shift+click` ou lasso.
- **Show Contour Editor Control** (`Alt+F5`): mostra box para escalar/rotacionar
  vários pontos selecionados.

### Polyline

- Clique → ponto sem Bézier.
- Clique e arraste → ponto com alças Bézier já na criação.
- `Alt` ao arrastar → muda só um lado da alça.
- `Shift` ao arrastar → trava o ângulo em 15°.
- `Ctrl+click` no espaço → solta a polyline e começa outra.

### Outras ferramentas

- **Cutter** (`Alt+T`): lasso corta arte; `Ctrl` corta em todas as layers visíveis.
- **Smooth Editor**: remove pontos extras e otimiza contornos.
- **Perspective / Envelope**: deformação por perspectiva ou grade.
- **Reposition All Drawings / Drawing Pivot**.
- **Paint modes**: Paint, Paint Unpainted, Repaint, Unpaint.
- **Ink**: recolore segmentos de linhas de lápis.
- **Close Gap** (`Alt+C`): fecha pequenas aberturas com um stroke invisível.
- **Stroke** (`Alt+V`): cria linhas invisíveis que delimitam zonas de cor.
- **Edit Gradient/Texture** (`Shift+F3`).
- **Repaint Brush / Stencil Brush / Overlay Brush Mode**.

### Drawing guides

- Ruler, Square Grid, Isometric Perspective, 1/2/3/4/5-point Perspective.
- Visíveis apenas com Brush/Pencil/Stroke/Line selecionado.

## 2. Seleção e transformação

- **Select** (`Alt+S`).
- Clique seleciona stroke; `Shift+click` adiciona; **lasso** seleciona vários.
- Mover: arrastar.
- Rotacionar: agarrar **logo fora dos cantos** do box.
- Escalar: cantos **ou meio das bordas**; `Shift` preserva proporção.
- **Skew**: arrastar laterais/topo entre os control points.
- Setas movem; `Shift+setas` move mais rápido.
- `Delete/Backspace` apaga.

## 3. Timeline / Xsheet

- **Timeline**: layers, exposição, keyframes, ordem, efeitos; leitura horizontal.
- **Xsheet**: exposição vertical, colunas por layer, frames por linha; otimizado para
  animação tradicional.
- Controles: Increase/Decrease Exposure, Set Exposure to 1/2/3/custom, Hold Exposure,
  Extend Exposure, Clear Exposure, Key Exposure.
- **Insert / Overwrite modes**.
- **Onion Skin**:
  - `Alt+O`; funciona em Camera e Drawing view;
  - por padrão 2 desenhos antes/depois;
  - cores configuráveis (antes vermelho, depois verde por padrão);
  - Advanced Onion Skin: escolher desenhos específicos, opacidade por desenho,
    marked drawings (key/breakdown/in-between/retake), por frames ou por drawings;
  - onion por layer.

## 4. Layers, câmera e composição

- Layers de desenho têm Line Art e Colour Art; cada uma pode ser vetorial ou bitmap.
- Em bitmap layers, várias ferramentas vetoriais ficam indisponíveis (Pencil,
  Contour/Pencil/Smooth Editor, Perspective, Envelope, Ink, Stroke, Close Gap,
  Polyline).
- **Blending node** tem muitos modos: Normal, Add, Burn, Darken, Linear Burn,
  Multiply, Dodge, Erase, Lighten, Linear Dodge, Screen, Vividlight, Hardlight,
  Linearlight, Overlay, Pin Light, Softlight, Difference, Divide, Exclusion,
  Subtract, Alpha, Colour, Hue, Invert, Luminosity, Replace, Saturation.
- Layers são compostas por alpha padrão; Blending node altera a composição.
- **Composite nodes**: Bitmap, Seamless Bitmap, Vector, Pass Through.
- Effects podem usar matte layer e parâmetros animáveis.
- **Camera View**:
  - OpenGL: playback rápido, mas não mostra o resultado final dos efeitos;
  - Render View: resultado final, mas não toca playback; usar Render and Play.

## 5. Lacunas e prioridades para o Animation Desk

Já temos: brush pixel/ABR, pencil vetorial, eraser, paint bucket raster, eyedropper,
line/rect/ellipse/polyline, text, select multi/marquee/lasso, move/scale/rotate,
vértices + Bézier + width, layer opacity/blend (4 modos), onion básico, timeline.

Prioridades sugeridas pelo manual:

1. **Modificadores de desenho**: Shift linha reta, Shift+Alt H/V, Ctrl fechar forma,
   Alt conectar, pen stabilizer (Average/Pulled String) e `O` para tamanho.
2. **Select mais próximo do Harmony**: escalar pelas bordas, skew, `Shift` preservar
   proporção, rotação agarrando fora dos cantos.
3. **Contour/Centerline completos**: seleção múltipla de vértices com lasso,
   Show Contour Editor Control, Pencil Editor com textura.
4. **Onion Skin avançado**: cores antes/depois, opacidade por desenho, marked
   key/breakdown/in-between, por frame ou por desenho.
5. **Timeline**: insert/overwrite, key exposure, extend/clear exposure, marked drawings.
6. **Mais blend modes** no efeito (Overlay, Softlight, Hardlight, Difference etc.).
7. **Cutter, Smooth, Perspective/Envelope**.
8. **Paint/Ink avançados**: close gap dedicado, stroke invisível, paint unpainted,
   repaint/unpaint, stencil/overlay brush, edit gradient/texture.
9. **Guias de desenho**: grid e perspectivas 1/2/3 pontos.
10. **Câmera/preview**: distinguir preview rápido de render final e “render and play”.

## 6. Implementado no Animation Desk

- **Modificadores de desenho**: `Shift` linha reta (inclusive se pressionado no meio
  do traço), `Shift+Alt` H/V e `Space` trava o ângulo enquanto a linha reta está
  ativa. `Ctrl` fecha a forma e `Alt` no início/fim conecta ao ponto mais próximo da
  arte existente (até 16 px). `[`/`]` continua ajustando o tamanho; `O` ainda não.
- **Pen Stabilizer**: modos `Average` e `Pulled String`, amount 1–24, persistido em
  `localStorage`.
- **Onion Skin**: cores before/after configuráveis, modo por desenho ou por frame
  (deduplicando holds), opacity global, filtro **Marked only** e preferências
  persistidas. Ainda falta opacidade por desenho.
- **Marked drawings**: mark Key/Breakdown/In-between por desenho (`M` cicla), badge
  K/B/I na timeline e persistência em `strokes.json`.
- **Select/Transform**: alças no meio das bordas, `Shift` preserva a proporção no
  scale pelos cantos e rotação arrastando logo fora dos cantos. Ainda falta skew e
  o Show Contour Editor Control.
- **Smooth / Simplify**: botões no painel Edit Points; smooth usa média móvel
  preservando as pontas e simplify usa RDP (1,5 px). Ainda não há um Smooth Editor
  separado como no Harmony.
- **Cutter**: `Alt+T` desenha um laço; o trecho dos strokes dentro do laço é
  removido e o resto é dividido em partes (brush, pencil, eraser e polyline).
  Shapes, text e paint fills ficam de fora.
- **Guides**: grid quadrado com espaçamento configurável, linhas de terços, cruz
  central, safe area (5%/10%), guia de perspectiva de 2 pontos com horizonte/VP1/VP2
  ajustáveis e **Flip View** (`Shift+F`); overlay de exibição persistido. Ainda
  faltam ruler, isometric e perspectives de 1/3/4/5 pontos.
- **Paint**: modo **Paint Unpainted** além do Paint normal; o unpainted ignora
  cliques em áreas já preenchidas. Ainda faltam Repaint/Unpaint, Ink, Close Gap
  dedicado e Stroke invisível.
- **Teste**: `npm run app -- --test-modifiers` cobre linha reta, H/V, stabilizer,
  as cores do onion (conta pixels vermelhos/verdes no preview), alças de borda,
  scale pela borda e proporção com Shift.
