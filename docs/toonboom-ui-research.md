# Pesquisa de UI e workflow — Toon Boom Harmony

Objetivo: entender como animadores 2D trabalham no Harmony para espelhar a
organização da interface e o fluxo (não o código) no Animation Desk.

Fontes: documentação oficial Harmony 21/25 e canal oficial da Toon Boom.
Pesquisa feita em 25/11/2026. Resumo de atalhos e ferramentas de desenho em
`docs/toonboom-manual-notes.md`.

## 1. Mapa da interface

O Harmony é organizado em **views** (painéis) dockáveis, cada uma com sua aba.
As principais:

| View | Papel | Equivalente no Animation Desk |
|---|---|---|
| **Camera** | Palco principal: desenhar, compor, ver a câmera, preview | Canvas principal |
| **Drawing** | Só o desenho selecionado + light table/onion | Canvas (modo "só layer atual") |
| **Tool Properties** | Opções da ferramenta ativa | Painel de propriedades da tool (toolbar + painéis) |
| **Timeline** | Layers, exposição, keyframes, ordem, efeitos | Timeline atual (layers + frames) |
| **Xsheet** | Exposição vertical, colunas por layer, frames por linha | **Não existe ainda** |
| **Drawing Substitutions** | Thumbnails dos desenhos do layer | Lista de drawings (parcial) |
| **Colour** | Paletas, cores, paint | Cores/brush color |
| **Library** | Biblioteca de assets/símbolos | Import de imagens/ABR |
| **Node** | Grafo de composição (cut-out) | Fora do escopo (AE faz a composição) |

Toolbars: **Tools** (barra vertical de ferramentas), **Playback**, **View**,
**Deformation**, **Mark Drawing**, **Xsheet**. As toolbars de view ficam dentro
da própria view.

Detalhe de UX importante: o Harmony é **context sensitive** — a view sob o mouse
vira a ativa (opção "Focus on Mouse Enter"). Isso acelera muito o fluxo com
mesa digitalizadora e vale considerar no app.

## 2. Fluxo paperless típico

1. Selecionar a layer e o frame na **Timeline/Xsheet**.
2. Desenhar no **Camera/Drawing** com **Brush** (`Alt+B`); o desenho é criado
   automaticamente na célula.
3. Ativar **Onion Skin** (`Alt+O`) para ver desenhos anteriores/próximos.
4. Marcar **key drawings** (Mark Drawing > Key) e criar **breakdowns/inbetweens**
   entre eles.
5. Ajustar **exposição** (hold, extend, set exposure 1/2/3, insert/overwrite).
6. Limpar (clean-up) e pintar na **Colour** view.
7. Conferir na **Camera** (light table, safe area) e tocar o playback.

## 3. Timeline vs Xsheet

| | Timeline | Xsheet |
|---|---|---|
| Leitura | Horizontal (esquerda → direita) | Vertical (cima → baixo) |
| Colunas | Layers + efeitos + pegs + hierarquia | Colunas de desenho (e funções) |
| Mostra pegs/efeitos | Sim | Não |
| Melhor para | Animação digital/cut-out, composição | Animação tradicional/paperless |
| Exposição | Células com nome do desenho | Células com nome + linha vertical de continuidade |

Os dois editam o mesmo timing; a escolha é preferência do animador. O Animation
Desk hoje tem só a timeline horizontal — um **Xsheet** vertical é o gap de UX
mais visível para quem vem do papel.

## 4. Exposição (o coração do workflow)

Controles que aparecem nas duas views:

- **Increase/Decrease Exposure** (setas): muda quantos frames o desenho ocupa.
- **Set Exposure to 1/2/3/custom**: aplica exposição fixa (1s, 2s, 3s).
- **Hold Exposure**: mantém o desenho atual nos frames seguintes.
- **Extend Exposure**: estende até o próximo desenho.
- **Clear Exposure**: limpa a célula.
- **Key Exposure**: marca a célula como key.
- **Insert / Overwrite modes**: insert empurra o timing; overwrite sobrescreve.
- Criar desenho vazio: `Alt+Shift+R`.
- Nomear desenho pelo frame atual (preferência "Use Current Frame as Drawing
  Name") ajuda a organizar a library.

No Animation Desk já temos duração por drawing e scrub; faltam os comandos
explícitos de exposição (hold/extend/set/insert/overwrite) e o Xsheet.

## 5. Desenho

Ferramentas: Brush (`Alt+B`), Pencil, Textured Pencil, Polyline, Line, Rectangle,
Ellipse, Contour Editor (`Alt+Q`), Centerline Editor (`Alt+W`), Pencil Editor,
Smooth Editor, Cutter (`Alt+T`), Perspective/Envelope, Paint/Ink.

Modificadores (já implementados no app): `Shift` linha reta, `Shift+Alt` H/V,
`Space` trava ângulo, `Ctrl` fecha forma, `Alt` conecta, `O` + arrastar ajusta o
tamanho do brush, Pen Stabilizer Average/Pulled String.

Detalhes e atalhos completos: `docs/toonboom-manual-notes.md`.

## 6. Onion skin

- `Alt+O` liga/desliga; padrão 2 desenhos antes e 2 depois.
- Marcadores vermelho (antes) e verde (depois) arrastáveis na timeline.
- Advanced Onion Skin: desenhos específicos, opacidade por desenho, marked
  drawings (key/breakdown/in-between/retake), por frame ou por desenho.
- Funciona na Camera e na Drawing view; na Drawing view dá para filtrar só keys
  ou breakdowns.

No app: cores before/after, modo por desenho/frame, marked only e opacidade
global já existem; falta opacidade por desenho.

## 7. Câmera, light table e preview

- **Camera view**: mostra o enquadramento da câmera; zoom/pan e safe area.
- **Light table**: mostra os layers não selecionados em tom lavado para
  referência.
- **OpenGL view**: playback rápido, sem o resultado final dos efeitos.
- **Render view**: resultado final, mas não toca em tempo real (Render and Play).

No app: Flip View, Safe Area e Guides cobrem parte disso; falta um "light table"
dos outros layers e um modo de preview rápido vs final.

## 8. O que já cobrimos e o que falta

| Área | Estado no Animation Desk | Próximo passo |
|---|---|---|
| Camera/canvas | OK (zoom, pan `H`, botão do meio) | Light table dos outros layers |
| Timeline horizontal | OK (layers, frames, scrub, duração, Hold, ±1, 1s/2s/3s, Insert/Overwrite) | Key/clear exposure explícitos |
| Xsheet vertical | **OK** (`X`): colunas por layer, holds, badges, clique no frame | Arrastar para ajustar exposição |
| Drawing tools | Brush/Pencil/Eraser/Line/Rect/Ellipse/Polyline/Text | Textured Pencil, Smooth Editor dedicado |
| Modificadores | Shift/Shift+Alt/Space/Ctrl/Alt + stabilizer | `O` para tamanho do brush |
| Edição de pontos | Vértices, Bézier, width por vértice | Lasso de vértices, Show Contour Editor Control |
| Onion | Cores, modo, marked only | Opacidade por desenho |
| Paint/Ink | Paint, Paint Unpainted, bucket | Repaint/Unpaint, Ink, Close Gap, Stroke invisível |
| Colour | Cor do brush + paleta simples | Paletas por projeto, swatches |
| Camera/peg | Safe area, guides, flip | Peg/hierarquia de câmera |
| Preview | Canvas + AE render | Modo OpenGL vs Render |

## 9. Vídeos e links

Documentação:

- Interface (Harmony 21 Essentials): <https://docs.toonboom.com/help/harmony-21/essentials/getting-started/interface.html>
- Xsheet view (Harmony 21): <https://docs.toonboom.com/help/harmony-21/essentials/reference/view/xsheet-view.html>
- Timing / exposição (Harmony 21 Advanced): <https://docs.toonboom.com/help/harmony-21/advanced/timing/about-timing.html>
- Onion skin (Harmony 25): <https://docs.toonboom.com/help/harmony-25/advanced/paperless-animation/enable-onion-skin.html>
- Animação paperless passo a passo (Harmony 25): <https://docs.toonboom.com/help/harmony-25/advanced/getting-started/animation.html>
- Getting started (Help Centre): <https://helpcentre.toonboom.com/hc/en-ca/articles/53700044345363-Getting-started-with-Harmony>

Vídeos oficiais:

- Playlist "Toon Boom Harmony: Official Tutorials": <https://www.youtube.com/playlist?list=PLYRPVtOhCRnmvVriOTcS5LfRjBtzI4Jcy>
- Playlist "Toon Boom Harmony Tutorials for Beginners": <https://www.youtube.com/playlist?list=PLYRPVtOhCRnlJvgadv6GMHhqZeNtSb6_C>
- "How to Customize Preferences and Shortcuts for Paperless Animation with Harmony" (foco por hover, extend exposure, nomear desenho pelo frame): <https://www.youtube.com/watch?v=hi6PkN-SF00>

## 10. Decisões de UX para o Animation Desk

1. **Xsheet** implementado como view alternativa da timeline (`X`), com colunas
   por layer e frames por linha, linha de continuidade nos holds e badges K/B/I.
   Próximo: arrastar na coluna para ajustar exposição.
2. **Comandos de exposição** na timeline: Hold +1, −1/+1, presets 1s/2s/3s e
   Insert/Overwrite no `+ Drawing`. Faltam key/clear exposure explícitos.
3. **Focus on mouse enter** opcional (como no Harmony) para alternar o painel
   ativo sem clique.
4. **Light table** dos layers não selecionados no canvas.
5. **Mostrar nome do desenho** ao passar o mouse na célula da timeline (hoje só
   o número).
