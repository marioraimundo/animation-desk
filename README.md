# Animation Desk

Animação 2D **frame a frame** dentro do After Effects, no modelo **Mocha-like**: um **efeito nativo** renderiza os desenhos na comp e um **companion app** (Electron) é a mesa de animação. O fluxo e a organização da interface são inspirados no **Toon Boom Harmony**.

> **Status:** alpha funcional, Windows x64, After Effects 2025+ (validado no AE 2026.5).
> O `.aex` ainda não é assinado; a instalação do efeito pede admin (UAC).
> Os binários não ficam no histórico do Git — veja **Instalação** e a página de **Releases**.

## Destaques

**Desenho**
- Brush pixel com pressão e suporte a pontas **ABR** do Photoshop; Pencil vetorial; Eraser; Line, Rectangle, Ellipse, Polyline e Text.
- Modificadores estilo Harmony: `Shift` linha reta, `Shift+Alt` H/V, `Space` trava ângulo, `Ctrl` fecha a forma, `Alt` conecta à arte.
- Pen Stabilizer (Average / Pulled String), brush ring com o tamanho real e paleta de cores editável.
- Seleção por clique, Shift, marquee ou lasso; move, escala, rotaciona e edita vértices/Bézier/width, com seleção múltipla de vértices no Edit Points.
- Smooth Stroke, Simplify (RDP), Cutter e conversão de shapes para path editável.

**Paint**
- Paint, Paint Unpainted, Unpaint e Ink.
- **Close Gap** (`Alt+C`) e **Invisible Stroke** (`Alt+V`): barreiras invisíveis que fecham vazamentos para o Paint, mostradas em rosa tracejado apenas no editor.
- Hide lines por layer (vê só os fills) e tolerância/gap close no bucket.

**Timeline / Xsheet**
- Timeline horizontal e **Xsheet vertical** (`X`), com holds, badges K/B/I e clique no frame.
- Exposição: Hold, ±1, presets 1s/2s/3s, Insert/Overwrite, Key e Clear.
- Arraste a borda do bloco (ou a célula no Xsheet) para ajustar a duração; arraste o corpo para reordenar ou mover o desenho para outro layer.
- Onion Skin avançado, marks Key/Breakdown/In-between e renomear desenhos com duplo clique.

**Referência e composição**
- **AE Comp Preview**: o painel CEP captura **as layers abaixo do sólido com o efeito** e o app mostra como layer de referência.
- **Light Table**: fixa um desenho de qualquer layer como referência azul.
- **Import Image** por seletor ou arrastando PNG/JPG para a janela.
- Guides (grid, terços, centro, safe area, perspectiva 2 pontos), Flip View, pan e zoom.

**Integração com o After Effects**
- Efeito nativo com ECW, botão **Launch**, **Reload Project** e **Project Folder** (com colar caminho).
- Fundo transparente: com o efeito ligado só os desenhos aparecem; use uma layer de fundo abaixo.
- Sincronização de resolução/FPS/duração da comp via `comp.json`.
- **Auto-refresh** pelo painel CEP ao salvar (token em `%LOCALAPPDATA%\AnimationDesk\refresh.json`).
- Save estilo Mocha: `Ctrl+S` grava, fecha o app e traz o AE para frente.

## Como funciona

O projeto tem três partes:

| Componente | Função | Onde fica |
|---|---|---|
| `AnimationDesk.aex` | Efeito nativo que lê o projeto e renderiza os desenhos | `C:\Program Files\Adobe\Common\Plug-ins\7.0\MediaCore\` |
| `AnimationDesk.exe` + arquivos Electron | Companion app: desenho, timeline, Xsheet, paint | `%USERPROFILE%\Documents\AnimationDesk\` |
| Extensão CEP **Animation Desk** | Painel dentro do AE: auto-refresh e captura do preview da comp | `%APPDATA%\Adobe\CEP\extensions\AnimationDesk\` |

```mermaid
flowchart LR
  AE["After Effects<br/>comp + solid com o efeito"] --> FX["AnimationDesk.aex"]
  FX -->|"lê project.tsv + frames"| PROJ[("Project Folder<br/>project.tsv, strokes.json, frames/, base/")]
  APP["AnimationDesk.exe<br/>companion app"] -->|"grava no save"| PROJ
  CEP["Painel CEP<br/>Animation Desk"] -->|"captura preview<br/>incrementa refresh token"| FX
  APP -.->|"refresh.json"| CEP
```

O **Project Folder** é escolhido no Effect Controls e é a fonte de verdade do projeto. Cada **nova instância do efeito** ganha automaticamente uma pasta própria em `Documents\AnimationDesk\projects\project_<timestamp>` (efeitos já existentes mantêm a pasta salva). **Launch Animation Desk** prepara um projeto novo se a pasta ainda não tem `project.tsv` (ou se ainda é a pasta legada compartilhada), grava as settings da comp e solicita o preview. O botão **New Project** cria outra pasta; **Reload Project** atualiza `comp.json` e solicita a recaptura do preview.

## Requisitos

- **Windows 10/11 x64**.
- **After Effects 2025 ou mais novo** (testado no 2026.5 / `26.5x89`).
- Permissão de **administrador** para copiar o `.aex` para o MediaCore.
- Para usar o companion app pronto: nenhum runtime extra (Electron empacotado).
- Para compilar do zero: **Node.js 20+**, **Visual Studio Build Tools 2022** (workload C++) e o **AE SDK**.
- Opcional: Photoshop `Default Brushes.abr` para testar a biblioteca ABR.

## Instalação

O passo a passo completo, com instalação via release, build do zero, primeiro projeto e troubleshooting, está em **[docs/INSTALL.md](docs/INSTALL.md)**.

Resumo:

1. Feche o After Effects.
2. Instale `AnimationDesk.aex` em `C:\Program Files\Adobe\Common\Plug-ins\7.0\MediaCore\` (admin).
3. Coloque o companion app em `%USERPROFILE%\Documents\AnimationDesk\` (o `AnimationDesk.exe` deve ficar diretamente nessa pasta).
4. Instale o painel CEP com `scripts\install-cep.ps1` (sem admin) ou copie `spikes\cep-canvas` para `%APPDATA%\Adobe\CEP\extensions\AnimationDesk`.
5. Abra o AE e confirme `Window > Extensions > Animation Desk`.

Se estiver compilando do zero, veja também a seção **Desenvolvimento** abaixo.

## Primeiro projeto

1. Crie um projeto e uma comp no AE com a resolução/FPS/duração desejados.
2. Crie um **solid** (Layer > New > Solid) e aplique **Effect > Animation Desk > Animation Desk**.
3. No Effect Controls, o efeito já cria uma pasta nova em `Documents\AnimationDesk\projects\...`. Se quiser escolher outra, use **Project Folder...**; **New Project** cria uma pasta nova a qualquer momento.
4. Clique em **Launch Animation Desk**. O app abre maximizado; desenhe e use a timeline/Xsheet.
5. `Ctrl+S` no app grava, fecha e traz o AE para frente. Com o painel CEP aberto, o efeito atualiza sozinho; sem o painel, use **Reload Project**.
6. O output do efeito é transparente: para ter fundo, coloque outra layer abaixo do solid.

O manual de uso (ferramentas, atalhos, onion, paint, exposição, light table etc.) está em **[docs/MANUAL.md](docs/MANUAL.md)**.

## Desenvolvimento

```powershell
git clone <url-do-repo>
cd animation-desk
npm ci
```

Rodar o app em modo desenvolvimento (o `npm run app` reconstrói a UI antes):

```powershell
npm run app
```

A UI é composta por fragmentos em `spikes/cep-canvas/src/` e concatenada em `spikes/cep-canvas/js/main.js` por `scripts/build-ui.js`. Edite os fragmentos, não o `main.js` gerado. Detalhes em [spikes/cep-canvas/src/README.md](spikes/cep-canvas/src/README.md).

Build da UI e do parser ABR:

```powershell
npm run build
```

Build do efeito (requer o AE SDK em `vendor/AfterEffectsSDK`):

```powershell
cmd /c call scripts\build-effect.bat
```

Saída: `build\ae-plugins\AnimationDesk.aex`. Instalação com UAC:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\install-effect.ps1
```

Empacotar o companion app (build da UI + ABR, sync do `build-src`, packager e cópia opcional):

```powershell
powershell -ExecutionPolicy Bypass -File scripts\build-app.ps1 -Install
```

Para instalar também o painel CEP no fim:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\build-app.ps1 -Install -InstallCep
```

Sem `-Install`, o script só gera `app/dist/AnimationDesk-win32-x64`.

Instalar/atualizar o painel CEP:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\install-cep.ps1
```

## Testes

Os testes abrem o app Electron de verdade e gravam JSON em `Documents\AnimationDesk\`. Para rodar tudo (read-only em paralelo + testes que escrevem em sequência):

```powershell
npm run test:all
```

Ou individualmente:

```powershell
npm run app -- --test
npm run app -- --test-modifiers
npm run app -- --test-xsheet
npm run app -- --test-layout
npm run app -- --test-comp
npm run app -- --test-preview
npm run app -- --test-paint
npm run app -- --test-vertex
npm run app -- "<pasta-temporaria>" --test-persist
```

`--test-paint` cobre Paint/Unpaint/Ink, Hide lines, Close Gap/Invisible Stroke, paleta, Light Table, Import Image, brush ring e rename.
`--test-vertex` cobre seleção múltipla de vértices (Shift), movimento em grupo, largura e remoção.
`--test-preview` valida o layer de preview da comp; `--test-comp` a sincronização de settings.

Os testes usam um `userData` isolado por flag e cada teste que escreve recebe uma **cópia isolada do projeto**. Por isso a suíte inteira roda em paralelo, sem os testes que salvam sobrescreverem o projeto real.

## Estrutura

```
effect/AnimationDesk/     # efeito nativo (C++ / AE SDK)
app/                      # companion app Electron (main.js)
spikes/cep-canvas/src/    # fragmentos-fonte da UI (concatenados na ordem)
spikes/cep-canvas/        # UI compilada + extensão CEP (HTML/CSS/JS/JSX)
scripts/                  # build, instalação, testes e helpers
src/abr/                  # parser ABR (licenças em src/abr)
docs/                     # instalação, manual, arquitetura, pesquisa e backlog
build/                    # .aex compilado (gitignored)
vendor/                   # AE SDK (gitignored)
```

## Documentação

- **[docs/INSTALL.md](docs/INSTALL.md)** — instalação, primeiro projeto, update, uninstall e troubleshooting.
- **[docs/MANUAL.md](docs/MANUAL.md)** — manual de uso e referência de atalhos.
- [spikes/cep-canvas/src/README.md](spikes/cep-canvas/src/README.md) — mapa dos fragmentos da UI e fluxo de build.
- [docs/mocha-architecture.md](docs/mocha-architecture.md) — arquitetura e formato do projeto.
- [docs/cep-bridge.md](docs/cep-bridge.md) — auto-refresh e captura de preview.
- [docs/backlog.md](docs/backlog.md) — estado atual e próximos passos.
- [docs/toonboom-ui-research.md](docs/toonboom-ui-research.md) — mapa de UI/workflow do Harmony.

## Roadmap

- [x] Efeito nativo com playback correto + Multi-Frame Rendering.
- [x] Project Folder por instância e auto-refresh via CEP.
- [x] Timeline + Xsheet, exposição arrastável e reordenação/movimentação de desenhos.
- [x] Paint/Unpaint/Ink, Close Gap/Invisible Stroke, Hide lines, paleta e Light Table.
- [x] Import Image, renomear desenhos, brush ring e preview da comp.
- [ ] Confirmar visualmente o aviso de MFR em todas as versões do AE.
- [ ] Auto-refresh sem depender do painel aberto (AEGP idle hook / BridgeTalk).
- [ ] Seleção múltipla de vértices e Centerline/Pencil Editor completos.
- [ ] Texturas/dual brush/dinâmicas dos brushes ABR.
- [ ] Vector editável de verdade (formas paramétricas com contorno).
- [ ] Instalador único assinado (efeito + CEP + app) e release automatizada.

## Licença

A licença do projeto ainda está **a definir**. Até que uma licença seja adicionada, o código está sob copyright do autor (todos os direitos reservados). As dependências e o parser ABR mantêm suas licenças originais em `src/abr/` e `node_modules`.

## Créditos

- Inspiração de fluxo/UI: **Toon Boom Harmony** (sem código ou assets proprietários).
- SDK de plugins: **Adobe After Effects SDK**.
- Parser ABR e bibliotecas de imagem: ver `src/abr/` e `package.json`.
