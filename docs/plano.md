# Plano de implementação — Animation Desk para After Effects

> Versão: 1.0 — 21/11/2026
> Produto: plugin de animação 2D frame a frame para After Effects, inspirado no AnimDessin2 (Photoshop) e no Grease Pencil (Blender).
> Uso: interno / estúdio.
> Ambiente alvo: Windows 11 + After Effects 2025 ou superior (CEP 12).
> Ambiente de teste atual: After Effects 2026.5, Node 24.22.2, npm 11.19.1.
> Hardware de entrada: Wacom Intuos Pro.
> Disponibilidade de feedback: contínua.
>
> **Status em 24/11/2026:** protótipo 0.2 com timeline, onion skin, playback, exposição e comp builder. Falta validar a criação de comp no AE e o teste físico de pressão.
>
> **Mudança de arquitetura (24/11/2026):** o produto final será um **efeito nativo do AE + companion app**, no modelo Mocha. Ver `docs/mocha-architecture.md`. O protótipo CEP abaixo continua válido como a UI do companion app, mas não é a entrega final.

---

## 0. Decisões já tomadas

| Decisão | Escolha |
|---|---|
| Visão do produto | Mesa de animação 2D dentro do AE: desenhar, organizar, timing, onion skin e playback |
| Estratégia | Fase 1 organiza sequências; Fase 2 adiciona o canvas de desenho; Fase 3 evolui para recursos "Grease Pencil-like" |
| Distribuição | Uso interno/estúdio (não é produto comercial no curto prazo) |
| Plataforma | **CEP-first** com núcleo portátil em TypeScript; UXP estudado em paralelo |
| Alvo AE | **AE 2025+** (CEP 12); teste principal no AE 2026.5 |
| Sistema | **Windows-only** por enquanto (macOS fora de escopo) |
| Tablet | **Wacom Intuos Pro** (validar pressão/latência no spike S1) |
| Desenho | Raster primeiro (PNG por frame); vetor/nativo depois |
| IA | Fora do MVP; Fase 3 (inbetweening/cleanup) se fizer sentido |

### 0.1 Compatibilidade

- Runtime: **CEP 12** (AE 2025+).
- Manifest: `<Host Name="AEFT" Version="[25.0,99.0]" />`.
- Nesta máquina, o AE 2026.5 está instalado; as pastas do AE 2024/2025 existem, mas sem `AfterFX.exe`. A validação no AE 2025 fica pendente de instalação.
- **Windows-only** no escopo atual; macOS não será testado nem suportado.
- **Wacom Intuos Pro** é o dispositivo de referência para o spike de pressão/latência.

### Por que CEP-first, e não UXP-first

- O AE 2026.5 é estável e usa CEP 12; o UXP no AE ainda é **beta público** (desde 17/11/2026).
- O canvas de desenho depende de `<canvas>`/Pointer Events, que funcionam no Chromium do CEP. No UXP, isso precisa ser validado (UXP não é um browser completo).
- O CEP tem data de validade (desativado por padrão em dez/2028, removido em dez/2029), então o núcleo precisa ser portátil desde o dia 1.
- Para uso interno, a prioridade é entregar valor agora sem apostar em uma API beta que ainda vai mudar.

---

## 1. Visão e princípios

### 1.1 O que estamos construindo

Um painel dentro do After Effects que funciona como uma **mesa de animação 2D**:

- Importar/organizar desenhos feitos fora (PNG/PSD) **ou** desenhar dentro do painel (Fase 2).
- Controlar exposição (1s, 2s, 3s, hold), ordem, loop e reverse.
- Ver onion skin (frames anteriores/próximos) enquanto anima.
- Navegar e fazer "flip" com teclado, como em uma mesa de luz.
- Gerar uma composição nativa do AE com layers, tempos e markers — não um vídeo "baked".
- Exportar a sequência ou a comp para o pipeline normal do AE.

### 1.2 Princípios de produto

1. **Nativo:** o resultado são layers/comps reais do AE, editáveis e reutilizáveis.
2. **Não destrutivo:** o projeto guarda a sequência e o estado; nada é sobrescrito sem confirmação.
3. **Rápido:** atalhos de teclado, resposta imediata, sem modais desnecessários.
4. **Offline:** funciona sem internet; sem dependência de serviços externos no MVP.
5. **Recuperável:** autosave, backups e reconstrução a partir dos arquivos.
6. **Honesto:** o que não dá para fazer com CEP é dito claramente (ex.: desenhar por cima do viewer do AE).

### 1.3 Limite importante do CEP

O CEP não consegue desenhar **por cima do viewer** do After Effects. O canvas de desenho fica dentro do painel, com preview do frame e onion skin. Para desenhar diretamente no viewport, seria necessário um plugin nativo C++/AEGP — fica como possibilidade futura, não como promessa do MVP.

---

## 2. Escopo por fases

### Fase 0 — Descoberta técnica (3–5 dias)

Objetivo: validar as premissas mais arriscadas antes de escrever o produto.

| Spike | Pergunta | Como validar | Critério de sucesso |
|---|---|---|---|
| S1. Canvas no CEP | Consegue desenhar com pressão e latência aceitável? | Painel CEP mínimo com `<canvas>`, Pointer Events, `getCoalescedEvents()`, `pressure`, export PNG | Traço suave a 60 fps em canvas 1920×1080; PNG correto |
| S2. Bridge AE | Criar comp, importar 100 PNGs, definir tempos e markers | Script JSX chamado pelo painel | 100 layers criados em < 20 s, tempos corretos, um único undo |
| S3. Onion skin | Dá para mostrar frames anteriores/próximos no painel? | Renderizar PNGs com tint/opacidade em canvas | Troca de frame < 100 ms; sem flicker |
| S4. Armazenamento | O projeto sobrevive a mover a pasta? | Sidecar JSON + caminhos relativos + cópia de assets | Mover a pasta não quebra nada |
| S5. UXP | O UXP no AE suporta canvas, import e shape layers? | AE Beta 27.1 + UXP docs/UDT | Relatório go/no-go para a migração futura |

**Entregável:** `docs/spikes.md` com resultados, benchmarks e decisão CEP vs. UXP para a Fase 2.

### Fase 1 — Animation Desk (MVP, 3–4 semanas)

O que o usuário consegue fazer:

- Criar/abrir um projeto do Animation Desk dentro do AE.
- Importar uma sequência de PNGs (ou PSD exportado) com detecção de padrão de nome.
- Ver a lista de desenhos e o exposure sheet.
- Definir exposição: 1s, 2s, 3s, custom; hold; duplicate; reorder; reverse.
- Criar uma comp do AE com um layer por desenho, tempos corretos e markers.
- Ver onion skin no preview do painel (1–3 frames antes/depois, com tint).
- Navegar com teclado: próximo/anterior, novo, duplicar, hold, play/stop, flip.
- Salvar/abrir o estado do projeto (JSON sidecar).
- Exportar a sequência (PNG) e/ou deixar a comp pronta para o Render Queue.

**Não entra no MVP:**

- Desenhar no painel.
- IA/inbetweening.
- Vetor/shape layers.
- Colaboração/multi-usuário.
- Integração com Duik/RubberHose.
- macOS (fora do escopo atual).

### Fase 2 — Drawing Canvas (6–8 semanas)

O que o usuário consegue fazer:

- Desenhar frame a frame no painel, com pincel, borracha, cor, tamanho, opacidade e pressão.
- Ver onion skin ao vivo enquanto desenha.
- Criar, duplicar, limpar e deletar frames.
- Camadas dentro do frame (rascunho, line art, cor) — começando com 1–2 camadas.
- Playback/flip dentro do painel, sincronizado com o playhead do AE.
- Salvar cada frame como PNG e importar automaticamente na comp do AE.
- Desfazer/refazer strokes no canvas (separado do undo do AE).
- Exportar a sequência para o AE ou para arquivos.

**Decisões técnicas da Fase 2:**

- Raster primeiro; vetor depois.
- Canvas 2D + `perfect-freehand` (MIT) para strokes com pressão.
- Undo/redo por comando (strokes vetoriais), não por snapshot de bitmap.
- Um PNG por frame + um JSON de strokes para reedição.
- Onion skin no canvas do painel; opcionalmente guias no AE (Fase 3).

### Fase 3 — Grease Pencil-like / IA (8–12 semanas, opcional)

- Strokes vetoriais que viram shape layers editáveis do AE.
- Preenchimento (fill), taper, line boil, wiggle, trim.
- Camadas de personagem/cenário e estrutura de cena.
- Inbetweening assistido por IA (nuvem primeiro; local opcional).
- Colorização/cleanup assistidos.
- Guias de onion skin dentro do AE (não só no painel).

### Fase 4 — Longevidade (quando necessário)

- Migração para UXP ou híbrido nativo, conforme o calendário da Adobe.
- Avaliar um companion app (Tauri/Electron) para desenho, se o CEP ficar limitado.

---

## 3. Arquitetura

### 3.1 Visão geral

```
┌──────────────────────────────────────────────────────────┐
│ Painel CEP (React + Vite + TypeScript)                   │
│  ┌────────────────┐  ┌────────────────┐  ┌────────────┐  │
│  │ Exposure Sheet │  │ Canvas / Preview│  │ Inspector  │  │
│  └────────────────┘  └────────────────┘  └────────────┘  │
│  Estado da UI (Zustand) · i18n · temas · atalhos          │
└───────────────┬──────────────────────────────────────────┘
                │ CSInterface.evalScript / eventos
┌───────────────▼──────────────────────────────────────────┐
│ Host Adapter — ExtendScript (jsx)                         │
│  - Criar comp/layers · importar footage · markers         │
│  - Playhead · undo groups · validação de projeto          │
└───────────────┬──────────────────────────────────────────┘
                │
┌───────────────▼──────────────────────────────────────────┐
│ Core — TypeScript puro (sem dependência do AE)            │
│  - Modelo de projeto/sequência/frame                      │
│  - Exposição, hold, loop, reverse                         │
│  - Padrões de nome, validação, cálculos de tempo          │
│  - Persistência (JSON) e migrações                        │
└──────────────────────────────────────────────────────────┘
```

**Regra de ouro:** o Core não conhece AE, CEP nem canvas. Ele só calcula e valida. Isso permite testar com Vitest e migrar para UXP sem reescrever a lógica.

### 3.2 Estrutura de pastas proposta

```
2D_Animation_plugin/
├─ docs/
│  ├─ pesquisa-mercado.md
│  ├─ plano.md
│  └─ spikes.md
├─ src/
│  ├─ core/
│  │  ├─ model/
│  │  │  ├─ project.ts
│  │  │  ├─ sequence.ts
│  │  │  └─ frame.ts
│  │  ├─ timeline/
│  │  │  ├─ exposure.ts
│  │  │  └─ timing.ts
│  │  ├─ naming/
│  │  │  └─ pattern.ts
│  │  ├─ persistence/
│  │  │  ├─ projectFile.ts
│  │  │  └─ migrations.ts
│  │  └─ validation/
│  │     └─ rules.ts
│  ├─ panel/
│  │  ├─ App.tsx
│  │  ├─ components/
│  │  │  ├─ ExposureSheet.tsx
│  │  │  ├─ FrameStrip.tsx
│  │  │  ├─ OnionSkinPreview.tsx
│  │  │  ├─ TransportBar.tsx
│  │  │  └─ ImportDialog.tsx
│  │  ├─ stores/
│  │  │  └─ projectStore.ts
│  │  ├─ bridge/
│  │  │  ├─ csInterface.ts
│  │  │  └─ hostClient.ts
│  │  └─ styles/
│  ├─ canvas/                  # Fase 2
│  │  ├─ engine/
│  │  │  ├─ renderer.ts
│  │  │  ├─ stroke.ts
│  │  │  └─ onionSkin.ts
│  │  └─ tools/
│  │     ├─ brush.ts
│  │     └─ eraser.ts
│  └─ jsx/
│     ├─ host.ts               # compilado para host.jsx
│     ├─ ae/
│     │  ├─ comp.ts
│     │  ├─ import.ts
│     │  └─ markers.ts
│     └─ lib/
│        └─ json2.js
├─ CSXS/
│  └─ manifest.xml
├─ scripts/
│  ├─ build.mjs
│  ├─ symlink.mjs
│  └─ package-zxp.mjs
├─ tests/
│  ├─ core/
│  └─ fixtures/
├─ package.json
├─ tsconfig.json
├─ vite.config.ts
└─ README.md
```

### 3.3 Modelo de dados

```ts
// core/model/project.ts
export interface AnimationDeskProject {
  version: 1;
  name: string;
  createdAt: string;
  updatedAt: string;
  comp: {
    width: number;
    height: number;
    fps: number;
    pixelAspect: number;
  };
  sequences: Sequence[];
  settings: ProjectSettings;
}

export interface ProjectSettings {
  onionSkin: {
    before: number;          // 1..3
    after: number;           // 1..3
    opacity: number;         // 0..100
    tintBefore: string;      // ex.: "#ff5a5f"
    tintAfter: string;       // ex.: "#2f80ed"
  };
  autosaveSeconds: number;
  copyAssetsIntoProject: boolean;
}

// core/model/sequence.ts
export interface Sequence {
  id: string;
  name: string;
  frames: Frame[];
  exposure: number;          // frames de comp por desenho (1 = 1s, 2 = 2s...)
  loop: boolean;
  reverse: boolean;
  notes?: string;
}

// core/model/frame.ts
export interface Frame {
  id: string;
  index: number;
  imagePath: string;         // relativo à pasta do projeto
  durationOverride?: number; // em frames de comp
  hold?: boolean;            // repete o desenho anterior
  notes?: string;
  drawing?: DrawingData;     // Fase 2
}

example Frame:
{
  id: "f_0007",
  index: 7,
  imagePath: "sequences/seq_01/frames/0007.png",
  durationOverride: 2
}
```

### 3.4 Persistência

Estrutura no disco:

```
MeuProjeto.aep
MeuProjeto.animationdesk/
├─ project.json
├─ project.json.bak
├─ sequences/
│  └─ seq_01/
│     ├─ frames/
│     │  ├─ 0001.png
│     │  ├─ 0001.strokes.json    # Fase 2
│     │  ├─ 0002.png
│     │  └─ ...
│     └─ thumbnails/
├─ exports/
└─ logs/
    └─ animationdesk.log
```

Regras:

- Caminhos **relativos** no `project.json`.
- Ao importar arquivos externos, **copiar** para `sequences/.../frames/` por padrão (configurável).
- Escrita atômica: gravar `.tmp` e renomear.
- Autosave a cada N segundos e ao fechar o painel.
- Se o `project.json` corromper, reconstruir a sequência a partir dos PNGs e do padrão de nome.
- Logs em arquivo, com rotação simples.

### 3.5 Bridge painel ↔ AE

- `CSInterface.evalScript(script, callback)` com JSON.
- Incluir `json2.js` no host (ExtendScript é ES3; não confiar em `JSON` nativo).
- Protocolo:

```ts
// painel → host
{ id: "req_123", method: "createCompFromSequence", params: { ... } }

// host → painel
{ id: "req_123", ok: true, data: { compId: 42 } }
{ id: "req_123", ok: false, error: { code: "COMP_CREATE_FAILED", message: "..." } }
```

- Nunca enviar base64 de imagens grandes pelo bridge. O painel (Node) grava o PNG no disco e passa o caminho para o host importar.
- Timeout de 30 s por chamada; se estourar, mostrar erro e permitir tentar de novo.
- Uma chamada por ação de usuário; evitar loops de chamadas por frame.

### 3.6 Geração da comp no AE

Algoritmo:

1. Validar a sequência (frames existentes, exposição > 0, fps > 0).
2. Criar a comp: `app.project.items.addComp(name, width, height, pixelAspect, duration, fps)`.
3. Para cada frame:
   - Importar o PNG como footage (ou reutilizar um footage já importado).
   - Adicionar o layer na comp.
   - Calcular `start` e `duration`:
     - `duration = frame.durationOverride ?? sequence.exposure`
     - `start = soma das durações anteriores`
   - `layer.inPoint = start * frameDuration`
   - `layer.outPoint = (start + duration) * frameDuration`
   - `layer.startTime = 0` (still)
   - Nomear `seq_0001`.
4. Adicionar markers na comp nos tempos de início, com comentário do frame.
5. Ordenar layers (primeiro frame no topo ou no fim, configurável).
6. `app.beginUndoGroup` / `app.endUndoGroup` em volta de tudo.

Cuidados:

- Still images no AE têm duração padrão; sempre definir `inPoint`/`outPoint` explicitamente.
- Para 100+ frames, importar em lote e evitar atualizar a UI a cada layer.
- Se o usuário rodar de novo, criar uma comp nova com sufixo (`_v2`) em vez de sobrescrever.
- Suprimir diálogos do AE durante a operação, se a API permitir, e restaurar no `finally`.

### 3.7 Onion skin (Fase 1)

Duas camadas de implementação:

1. **Preview no painel (MVP):** o painel renderiza o frame atual + N anteriores/próximos em um canvas, com tint e opacidade. É simples, rápido e não polui a comp.
2. **Guias no AE (Fase 3):** layers de referência com opacidade/tint, atualizados conforme o playhead. Mais complexo; só se o fluxo exigir.

O MVP usa a opção 1. O onion skin do painel é suficiente porque o desenho (Fase 2) também acontece no painel.

### 3.8 Canvas de desenho (Fase 2)

- **Engine:** Canvas 2D, `devicePixelRatio` limitado a 2.
- **Input:** Pointer Events; `getCoalescedEvents()` para suavidade; `pressure` com fallback para velocidade.
- **Strokes:** `perfect-freehand` (MIT) para contorno variável; ou renderer próprio se precisar de mais controle.
- **Undo/redo:** pilha de comandos com strokes vetoriais; re-render completo do frame a cada mudança (frames pequenos o suficiente).
- **Borracha:** stroke com `globalCompositeOperation = "destination-out"`.
- **Camadas:** cada frame tem `layers: DrawingLayer[]`; composição em offscreen canvases.
- **Onion skin:** renderizar frames vizinhos com tint/alpha antes do frame atual.
- **Export:** `canvas.toBlob("image/png")` → Buffer via `arrayBuffer()` → `fs.writeFile` (Node do CEP). Evitar `toDataURL` em 4K.
- **Performance:** renderizar só a área suja quando possível; throttle de UI; testar 1920×1080 e 3840×2160.

### 3.9 Sincronização com o AE

- O painel mantém seu próprio "playhead" para desenho/playback.
- Um botão "Sync" (ou toggle) faz o playhead do AE seguir o do painel e vice-versa.
- Polling de 100–200 ms via `getPlayhead` é suficiente para o MVP; eventos nativos, se existirem, ficam para depois.
- Ao criar/atualizar a comp, o painel não deve roubar o foco do usuário.

---

## 4. UX

### 4.1 Wireframe do painel (Fase 1)

```
┌──────────────────────────────────────────────────────────────┐
│ Animation Desk   [Projeto ▾]  [Importar]  [Criar Comp]  [⚙] │
├───────────────┬──────────────────────────────┬───────────────┤
│ SEQUÊNCIAS    │  PREVIEW / ONION SKIN        │  INSPECTOR    │
│ ▸ seq_01      │                              │  FPS: 24      │
│ ▸ seq_02      │      ┌──────────────┐        │  Exposição: 2s│
│               │      │   frame 07   │        │  Loop: on     │
│ EXPOSURE      │      │  + fantasmas │        │  Reverse: off │
│ 0001  ██      │      └──────────────┘        │               │
│ 0002  ██      │                              │  ONION SKIN   │
│ 0003  ████    │  [◀] [▶] [⏵] [⏸] [⟲]        │  antes: 1     │
│ 0004  ██      │  00:00:07:12 / 00:00:12:00   │  depois: 1    │
│ ...           │                              │  opacidade 35%│
├───────────────┴──────────────────────────────┴───────────────┤
│ [Novo] [Duplicar] [Hold] [Deletar]  [1s] [2s] [3s] [Custom]  │
└──────────────────────────────────────────────────────────────┘
```

### 4.2 Fluxos principais

**Importar sequência:**
1. Clica em Importar.
2. Seleciona pasta/arquivos.
3. O painel detecta o padrão (`nome_0001.png`, `nome_0002.png`...).
4. Mostra preview da lista e opções: copiar arquivos, exposição inicial, FPS.
5. Confirma → sequência criada no projeto.

**Criar comp:**
1. Seleciona a sequência.
2. Clica em Criar Comp.
3. Escolhe nome, tamanho, FPS, exposição.
4. O host cria a comp e os layers.
5. O painel mostra "Comp criada" com botão "Abrir comp".

**Animar/desenhar (Fase 2):**
1. Seleciona o frame no exposure sheet.
2. Desenha no canvas.
3. `→` avança; onion skin mostra o anterior.
4. `Espaço` faz playback; `F` faz flip.
5. Salva automaticamente; o PNG é atualizado no AE.

### 4.3 Atalhos (proposta)

| Tecla | Ação |
|---|---|
| `←` / `→` | Frame anterior/próximo |
| `Shift + ←/→` | Pular 5 frames |
| `Espaço` | Play/pause |
| `F` | Flip (play reverso rápido) |
| `N` | Novo frame em branco |
| `D` | Duplicar frame |
| `H` | Hold (segurar o frame atual) |
| `Delete` | Deletar frame |
| `1` / `2` / `3` | Exposição 1s/2s/3s |
| `Ctrl/Cmd + Z` | Desfazer (canvas quando focado; AE fora) |
| `Ctrl/Cmd + S` | Salvar projeto |
| `O` | Toggle onion skin |
| `[` / `]` | Diminuir/aumentar onion skin |

### 4.4 Estados de erro

- Pasta vazia / padrão não detectado → mensagem clara + exemplo de nomes aceitos.
- Arquivo faltando → marcar frame em vermelho, permitir relink.
- Comp não criada → mostrar erro do AE + log.
- Projeto corrompido → oferecer reconstrução a partir dos PNGs.
- Bridge sem resposta → timeout, botão "tentar de novo", não travar a UI.

---

## 5. Roadmap e entregáveis

> Estimativas em **semanas de trabalho efetivo**, assumindo 1 pessoa + assistência de IA. Ajustar conforme disponibilidade.

| Fase | Duração | Entregável | Critério de aceite |
|---|---|---|---|
| 0. Spikes | 3–5 dias | `docs/spikes.md` + protótipo de canvas/bridge | S1–S5 respondidos; decisão CEP vs. UXP documentada |
| 1. Fundação | 1 semana | Repo, build, manifest, painel vazio, bridge, logs | Painel abre no AE 2026.5; `ping` host responde; build reproduzível |
| 2. Core + import | 1 semana | Modelo, persistência, detecção de padrão, importação | Importa 24 PNGs, salva/abre projeto, testes unitários passando |
| 3. Exposure + comp | 1–1,5 semana | Exposure sheet, hold/duplicate/reorder, criação de comp | Comp com 24 layers, tempos 2s corretos, markers, undo único |
| 4. Onion skin + playback | 0,5–1 semana | Preview com onion skin, atalhos, play/pause/flip | Onion skin troca em < 100 ms; atalhos funcionam |
| 5. Polimento MVP | 0,5–1 semana | Erros, autosave, docs, sample project, ZXP | Instalação limpa; checklist de QA completo |
| **MVP total** | **3–4 semanas** | **Animation Desk Fase 1** | Uso real em uma cena curta |
| 6. Canvas engine | 2–3 semanas | Canvas, brush, eraser, pressão, undo | Desenhar 12 frames a 24 fps com traço estável |
| 7. Frames/camadas | 1–2 semanas | Criar/duplicar/limpar, camadas, thumbnails | Frame com 2 camadas, export PNG correto |
| 8. Integração AE | 1–2 semanas | Salvar PNGs, atualizar comp, sync de playhead | Desenho aparece no AE sem ação manual |
| 9. Polimento Fase 2 | 1 semana | Atalhos, performance, docs | 100 frames sem degradação grave |
| **Fase 2 total** | **6–8 semanas** | **Drawing Canvas** | Animação curta desenhada inteira no AE |
| 10. Vetor/IA | 8–12 semanas | Shape layers, fills, inbetweening | A definir com o uso real |

### Marcos de decisão (go/no-go)

- **Após a Fase 0:** o canvas do CEP é viável? O bridge aguenta 100 frames? Se não, repensar a Fase 2 (companion app ou nativo).
- **Após o MVP:** o fluxo de organização já economiza tempo? Se não, não investir em desenho ainda; entrevistar o usuário interno.
- **Após a Fase 2:** o desenho no painel é bom o suficiente para produção? Se não, manter o desenho fora e focar em organização + IA.

---

## 6. Riscos e mitigações

| Risco | Impacto | Probabilidade | Mitigação |
|---|---|---|---|
| Latência/pressão ruins no canvas CEP | Alto | Média | Spike S1; fallback para velocidade; testar tablet real; limitar DPR |
| Performance do AE com 100+ layers | Alto | Média | Spike S2; importar em lote; opção de precomp; medir |
| CEP descontinuado em 2028/2029 | Alto (longo prazo) | Certa | Núcleo portátil; spike UXP; plano de migração |
| UXP sem canvas | Alto (se UXP-first) | Média | CEP-first; validar antes de migrar; companion nativo se necessário |
| Escopo "Grease Pencil" grande demais | Alto | Alta | Fases com go/no-go; raster primeiro; não prometer vetor no MVP |
| Undo confuso (painel vs. AE) | Médio | Alta | Undo separado e explícito; atalhos contextuais; documentação |
| Arquivos movidos/quebrados | Médio | Média | Copiar assets; caminhos relativos; relink; reconstrução |
| Projeto JSON corrompido | Médio | Baixa | Escrita atômica; backup; reconstrução por PNGs |
| Licenças GPL/AGPL | Médio (se distribuir) | Média | Código próprio; libs MIT/Apache; revisar antes de distribuir |
| Mudanças de API do AE | Médio | Baixa | Testar 2026.5 + 2025/2024; pinar versões; CI manual |
| Falta de tempo do usuário | Alto | Média | MVP pequeno; entregas semanais; priorização P0 |

---

## 7. Testes e qualidade

### 7.1 Unitários (Vitest)

- Cálculo de exposição: 1s/2s/3s, hold, override, loop, reverse.
- Detecção de padrão de nome: `foo_0001.png`, `foo_1.png`, `foo-001.png`, gaps, duplicados.
- Validação de projeto: fps > 0, frames existentes, exposição > 0.
- Persistência: round-trip JSON, migração de versão, caminhos relativos.
- Reconstrução de projeto a partir de PNGs.

### 7.2 Integração com AE

- Smoke test via script: criar comp, importar 24 frames, validar:
  - contagem de layers;
  - `inPoint`/`outPoint` de cada layer;
  - markers;
  - nome dos layers;
  - undo group.
- Podemos usar o **MCP de After Effects** disponível no ambiente (218 operações: comp, layer, footage, marker, render etc.) para criar comps, importar imagens, ajustar tempos e inspecionar o resultado automaticamente.
- Teste manual: abrir o painel, importar uma sequência real, criar comp, navegar, salvar, fechar, reabrir.

### 7.3 Performance

- Importação de 24, 100 e 300 frames.
- Criação de comp com 24, 100 e 300 layers.
- Canvas 1920×1080 e 3840×2160, 60 fps.
- Tempo de troca de frame/onion skin.
- Uso de memória do painel após 30 min de uso.

### 7.4 Matriz de testes

| Ambiente | Status |
|---|---|
| Windows 11 + AE 2026.5 | Principal (instalado) |
| Windows 11 + AE 2025 | Obrigatório pelo requisito; pendente de instalação |
| Windows 11 + AE 2024 | Fora do escopo |
| macOS | Fora do escopo |
| AE Beta 27.1 (UXP) | Spike, não produção |

### 7.5 Definition of Done (MVP)

- [ ] Painel instala via ZXP ou symlink e abre no AE 2026.5 (e no AE 2025 quando instalado).
- [ ] Importa 24 PNGs com padrão de nome e mostra a lista.
- [ ] Cria comp com layers, tempos e markers corretos.
- [ ] Exposure sheet permite 1s/2s/3s, hold, duplicate, reorder, reverse.
- [ ] Onion skin no preview funciona.
- [ ] Atalhos principais funcionam.
- [ ] Salva/abre projeto; autosave; recuperação de falha.
- [ ] Um undo group por ação no AE.
- [ ] Testes unitários passando; smoke test no AE documentado.
- [ ] README com instalação, uso e limitações.
- [ ] Sample project incluído.
- [ ] Sem erros no console do painel.

---

## 8. Licenças e propriedade

- **Uso interno:** obrigações de GPL/AGPL só entram em jogo na distribuição (em geral). Ainda assim, evitar copiar código GPL para o núcleo se houver planos de compartilhar.
- **Bibliotecas permitidas:** MIT/Apache-2.0 (React, Vite, Zustand, perfect-freehand, Vitest).
- **Evitar:** copiar código do Duik (GPL-3.0), EISAI (AGPL-3.0), AnimeInbet (não comercial), Bezier Curve Editor (licença restritiva), AirBoard (sem licença).
- **Se um dia distribuir:** revisar licenças de todos os assets, fontes e libs; incluir NOTICE; decidir se o plugin será GPL compatível ou fechado.
- **Nome do produto:** definir antes do lançamento; evitar conflito com marcas existentes. "Animation Desk" é um nome descritivo; verificar disponibilidade.

---

## 9. Backlog inicial

### Épicos P0 (MVP)

| # | Épico | Histórias principais |
|---|---|---|
| 1 | Fundação | Repo, build Vite, manifest CEP, painel, bridge, logs, lint |
| 2 | Core | Modelo, exposição, padrões de nome, validação, persistência |
| 3 | Importação | Selecionar pasta, detectar padrão, copiar assets, preview, erros |
| 4 | Exposure Sheet | Lista, 1s/2s/3s, hold, duplicate, reorder, reverse, notes |
| 5 | Comp Builder | Criar comp, layers, tempos, markers, undo, abrir comp |
| 6 | Onion Skin | Preview antes/depois, tint, opacidade, toggle |
| 7 | Transporte | Play/pause, próximo/anterior, flip, sync com AE |
| 8 | Persistência | Save/load, autosave, backup, reconstrução |
| 9 | Polimento | Erros, empty states, README, sample, ZXP |

### Épicos P1 (Fase 2)

| # | Épico | Histórias principais |
|---|---|---|
| 10 | Canvas | Engine, resize, DPR, render loop |
| 11 | Brush | Tamanho, cor, opacidade, pressão, stabilizer |
| 12 | Eraser | Borracha, undo/redo |
| 13 | Frames | Novo, duplicar, limpar, deletar, thumbnails |
| 14 | Camadas | 2 camadas por frame, visibilidade, opacidade |
| 15 | Onion Skin Live | Antes/depois durante o desenho |
| 16 | AE Sync | Salvar PNG, atualizar comp, sync de playhead |
| 17 | Performance | 100 frames, 4K, memória |

### Épicos P2 (Fase 3)

| # | Épico | Histórias principais |
|---|---|---|
| 18 | Vetor | Strokes → shape layers, edição |
| 19 | Fill | Preenchimento, taper, line boil |
| 20 | IA | Inbetweening, cleanup, colorização |
| 21 | Guias no AE | Onion skin na comp |
| 22 | UXP | Adaptador e migração |

---

## 10. Critérios de sucesso

### MVP

- Uma cena de 5–10 segundos (120–240 frames) pode ser organizada e montada no AE **sem sair do painel**.
- Tempo de montagem reduzido em pelo menos **50%** vs. o fluxo manual (importar, renomear, ajustar tempos).
- Zero corrupção de projeto em testes de mover pasta/abrir/fechar.
- O usuário interno prefere o fluxo novo ao antigo para a tarefa de montagem.

### Fase 2

- Uma animação curta (3–5 s, 12–24 desenhos) pode ser **desenhada inteiramente no painel** e entregue no AE.
- Latência de traço percebida como "boa" em 1920×1080.
- Undo/redo confiável em sessões de 30+ min.
- O PNG exportado abre corretamente no AE e em outros apps.

### Fase 3

- Inbetweening gera frames utilizáveis em pelo menos um caso real.
- O custo (tempo/GPU/nuvem) é menor que desenhar manualmente.
- O resultado é editável, não um vídeo fechado.

---

## 11. Próximos passos

1. **Aprovar este plano** (ou ajustar escopo/prazo).
2. **Fase 0 — Spike 1:** criar um painel CEP mínimo com canvas, testar pressão/latência e export PNG.
3. **Fase 0 — Spike 2:** script JSX que cria comp, importa 24/100 PNGs e define tempos; medir.
4. **Fase 0 — Spike 3:** sidecar JSON + caminhos relativos + mover pasta.
5. **Fase 0 — Spike 4:** UXP no AE Beta (canvas, import, shape layers) — relatório go/no-go.
6. **Revisão dos spikes** e decisão final CEP vs. UXP para a Fase 2.
7. **Início da Fase 1:** fundação + core + importação.

---

## 12. Perguntas em aberto

- O desenho precisa ser **raster** (pincel com textura) ou **vetor** (shape layers editáveis) é essencial desde o começo?
- Qual o **tamanho típico** das animações (frames, resolução, duração)?
- O projeto fica em pasta local ou rede/Drive?
- Há preferência de **nome/marca** para o plugin?
- O AE 2025 será instalado nesta máquina para validarmos a compatibilidade, ou o teste fica no 2026.5 por enquanto?

---

## 13. Referências internas

- `docs/pesquisa-mercado.md` — pesquisa de mercado, concorrentes, repos e licenças.
- `docs/spikes.md` — a criar na Fase 0.
- **AnimDessin2** (instalado em `C:\Program Files (x86)\Common Files\Adobe\CEP\extensions\AnimDessin2`): referência de UX de frame a frame, mas é extensão de Photoshop (CEP 5) e usa o pincel nativo; não tem canvas próprio.
- AE Scripting Guide: https://ae-scripting.docsforadobe.dev/
- CEP Cookbook: https://github.com/Adobe-CEP/CEP-Resources
- Bolt CEP: https://github.com/hyperbrew/bolt-cep
- Types for Adobe: https://github.com/docsforadobe/Types-for-Adobe
- UXP no AE: https://developer.adobe.com/after-effects/uxp/
