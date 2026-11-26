# Fase 0 — Spikes e protótipo

> Status em 24/11/2026
> Alvo: AE 2025+ (Windows), Wacom Intuos Pro.

## 1. Ambiente verificado

| Item | Resultado |
|---|---|
| Sistema | Windows 11 |
| After Effects instalado | **2026.5** (26.5); pastas de 2024/2025 existem, mas sem `AfterFX.exe` |
| Runtime CEP | 12 (AE 2025+) |
| Node | v24.22.2 |
| npm | 11.19.1 |
| PlayerDebugMode | Já habilitado em `CSXS.10`, `CSXS.11` e `CSXS.12` |
| Extensões CEP do usuário | `com.mcp.premiere.bridge`, `com.mds.motion-tools-pro.cep`, `com.uiflow.panel`, `com.animationdesk.spike` |
| Extensões CEP do sistema | AnimDessin2, Motion Tools Pro, Overlord, Timelord, etc. |
| Wacom | Intuos Pro (teste físico de pressão adiado) |
| MCP After Effects | 218 operações disponíveis (comp, layer, footage, marker, render, etc.) |

### Observações

- O **AnimDessin2** instalado é a versão de **Photoshop** (CEP 5). Ele não tem canvas próprio: usa o pincel nativo do Photoshop e botões que chamam JSX. Serve como referência de UX (frames, onion skin, in-between, atalhos), não como código reaproveitável.
- Em 21/11 o AE estava aberto com um diálogo modal de importação no projeto de produção; não mexemos. Em 24/11 o AE está fechado, então o teste do protótipo no AE fica para quando o usuário abrir.
- O `instance.list` do MCP não encontrou instâncias registradas e o agente residente não está instalado. A automação de uma instância separada fica pendente; o teste do protótipo será manual.

## 2. Spikes e status

| # | Spike | Status | Artefato |
|---|---|---|---|
| S1 | Canvas + pressão no CEP | Canvas validado no Chromium com pressão sintética; **teste físico com a Wacom adiado** | protótipo / Fase 2 |
| S2 | Bridge CEP → AE (ping + comp) | Código pronto; **falta validar no AE** | `spikes/cep-canvas/jsx/host.jsx` |
| S3 | Importar 24 frames, tempos e markers | Código pronto (painel + JSX); **falta validar no AE** | `spikes/cep-canvas` + `spikes/ae-bridge` |
| S4 | Onion skin no preview | **Validado no navegador** | `spikes/cep-canvas` |
| S5 | Persistência/caminhos relativos | Não iniciado | — |
| S6 | UXP (canvas/import/shape layers) | Não iniciado | — |

## 3. Protótipo 0.2 — Animation Desk

O spike simples de canvas foi evoluído para um protótipo funcional de **timeline + onion skin + playback + exposição + criação de comp**.

### Funcionalidades

- Carrega 24 PNGs de exemplo automaticamente.
- Timeline horizontal com thumbnails, números e badge de exposição.
- Onion skin configurável: antes/depois (0–3), opacidade, tint vermelho/azul, toggle.
- Playback com play/pause; timeline acompanha; loop no fim.
- Exposição 1/2/3 frames por desenho; duração total recalculada.
- FPS configurável (1–60).
- Atalhos: `←`/`→` frame, `Espaço` play, `O` onion, `1/2/3` exposição.
- `Criar comp no AE`: cria comp, 1 layer por desenho, tempos, markers, background branco e undo group.
- `Escolher pasta...`: carrega uma pasta de PNGs do usuário (CEP).
- `Ping AE`: mostra versão e projeto aberto.

### Validação no navegador (24/11/2026)

- 24 frames carregados, 1280×720, sem erros de console.
- Onion skin visível: frame anterior em vermelho, próximo em azul.
- Playback avançou de `Frame 0007` para `0009`; play/pause funcionou.
- Exposição mudou para `3 frames`: timeline passou a `24 desenhos · 3 frames cada · 3.00s @ 24 fps` e os badges para `3f`.
- Toggle do onion skin alternou `ON → OFF → ON`.
- A criação de comp e o escolher pasta ficam desabilitados no navegador (sem AE/CEP).

![Protótipo 0.2](assets/prototype-0.2.jpeg)

## 4. Como testar no After Effects

1. Abra o **After Effects 2025+**.
2. Crie um **projeto novo e vazio** (não use o projeto de produção).
3. Vá em **Window → Extensions → Animation Desk**.
4. O painel carrega o exemplo de 24 frames automaticamente.
5. Teste:
   - navegação `←`/`→`;
   - onion skin (vermelho = anterior, azul = próximo);
   - playback;
   - exposição 1/2/3;
   - **Criar comp no AE**.
6. Confira no AE:
   - comp com o nome `Exemplo (24 frames)`;
   - 1280×720, 24 fps, 2 s;
   - **25 layers**: 24 desenhos + `AD_Background`;
   - cada desenho com **2 frames** de duração;
   - **24 markers**;
   - um único `Ctrl+Z` desfaz tudo;
   - a comp abre no viewer.

### Testar com seus desenhos

1. Use PNGs com fundo transparente, mesma dimensão e nomes em ordem.
2. **Escolher pasta...** → selecione a pasta.
3. A timeline e o onion skin usam os frames.
4. **Criar comp no AE** importa os PNGs da pasta.

### Se algo falhar

- Painel não aparece: feche e reabra o AE; confira o link em `%APPDATA%\Adobe\CEP\extensions\com.animationdesk.spike`.
- Exemplo não carrega: use **Escolher pasta...** e selecione `spikes/cep-canvas/example-frames`.
- `Criar comp` retorna erro: confira se há um projeto aberto e se a pasta ainda existe.
- Log do painel e console (`Ctrl+Shift+I`) são as melhores fontes de erro.

## 5. JSX standalone (backup do S3)

Se o painel não funcionar, o script `spikes/ae-bridge/test-create-comp.jsx` testa a mesma lógica sem CEP:

1. Abra um projeto novo e vazio.
2. **File → Scripts → Run Script File...** → `spikes/ae-bridge/test-create-comp.jsx`.
3. Confira o alerta e `spikes/ae-bridge/last-run.txt`.
4. Esperado: comp `AD_Bridge_Test` com 24 desenhos + background, 2 frames cada, 24 markers.

## 6. Critérios de go/no-go

| Critério | Status | Se falhar |
|---|---|---|
| Timeline carrega 24 frames | ✅ navegador | Revisar listagem/ordenação de arquivos |
| Onion skin antes/depois | ✅ navegador | Revisar tint/composição do canvas |
| Playback e timeline sincronizados | ✅ navegador | Revisar loop de `requestAnimationFrame` |
| Exposição altera duração/badges | ✅ navegador | Revisar cálculo de tempo |
| Comp criada no AE | ⏳ pendente | Revisar `ad_createCompFromFolder` e o bridge |
| Tempos/markers corretos | ⏳ pendente | Corrigir `inPoint`/`outPoint`/markers |
| Um único undo | ⏳ pendente | Revisar begin/endUndoGroup |
| Pressão da Wacom | ⏳ adiado | Testar driver/Windows Ink; fallback por velocidade |

## 7. Próximos passos

1. Usuário abre o AE e testa o protótipo 0.2 (timeline, onion skin, playback, criar comp).
2. Registrar resultados: layers, tempos, markers, undo, erros.
3. Corrigir o que falhar no bridge/comp.
4. Implementar S5 (persistência do projeto) e cache de thumbnails.
5. Iniciar a Fase 1 formal (modelo de projeto, importação, exposure sheet, comp builder).
6. Quando a caneta estiver disponível, retomar o teste de pressão/latência para a Fase 2 (canvas de desenho).
