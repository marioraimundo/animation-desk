# Pesquisa: plugin de animação 2D para After Effects

> Data da pesquisa: 21/11/2026
> Objetivo: entender o que já existe, o que dá para reaproveitar no GitHub e onde há espaço real para um plugin novo.

---

## 1. Resumo executivo

**Sim, já existem muitos plugins de "animação 2D" para After Effects — mas o termo cobre coisas muito diferentes.** O mercado está saturado em rigging de personagens e em utilidades de motion design. As lacunas mais claras estão em:

1. **Animação frame a frame / desenho dentro do AE** — o AE não tem um ambiente de desenho e exposure sheet de verdade; o fluxo comum é desenhar no Photoshop/Krita/TVPaint e importar.
2. **Inbetweening assistido por IA** — existem modelos open-source bons, mas quase nada integrado de forma nativa ao AE.
3. **Assistente de animação para rigs existentes** — overlap, follow-through, smear frames, pose library, retargeting; complementar ao Duik em vez de competir com ele.

**Conclusão estratégica:** não vale a pena fazer "mais um Duik". O Duik é gratuito, open source, tem 15+ anos e é o padrão da indústria. O caminho com mais chance é um plugin de **workflow de animação** (frame a frame + timing + onion skin + inbetweening), não um concorrente frontal de rigging.

**Decisão técnica importante:** a Adobe está migrando de CEP para UXP. O beta público de UXP no After Effects abriu em **17/11/2026**. CEP será desativado por padrão em **dezembro/2028** e removido em **dezembro/2029**. Para um plugin novo, o ideal é UXP-first ou uma arquitetura com núcleo portátil + adaptadores CEP/UXP.

---

## 2. O que já existe

### 2.1 Rigging e animação de personagens (cutout)

> Preços aproximados, coletados de páginas públicas na data da pesquisa; podem ter mudado.

| Produto | Preço | O que faz | Observação competitiva |
|---|---|---|---|
| **Duik Ángela** (RxLaboratory) | Grátis, GPL-3.0 | IK, bones, controllers, auto-rig, constraints, automações (wiggle, spring, walk/run), ferramentas de keyframe | Padrão da indústria, 15+ anos, v17.1.21, código aberto e ativo. Concorrer de frente é muito difícil. |
| **RubberHose 2/3** (Battle Axe) | ~US$ 45 | Membros "de borracha", rigging rápido e estilizado | Muito popular para cartoon; forte em simplicidade. |
| **Limber** | Pago | Membros flexíveis, IK/FK/FreeK, foreshortening | Concorrente direto do RubberHose. |
| **Joysticks 'n Sliders** | US$ 39,95 | Rigging baseado em poses (joysticks e sliders), rosto, mãos, switch de assets | Padrão para rig facial/pose-based. |
| **PuppetTools 3** | ~US$ 39 | IK e controllers para puppet | Mais um na mesma categoria. |
| **BAO Bones** | Pago | Bones/rigging | Complementar ao Duik. |
| **Deekay Tool** | Pago | Rig de personagens 2D com um clique | Foco em velocidade. |
| **Character Builder** | Pago | Biblioteca de personagens pré-rigados | Produto de conteúdo + ferramenta. |
| **AutoSway** | Pago | Movimento secundário automático (cabelo, roupa) | Automação específica. |
| **RIGOMATOR** | US$ 39,99 | Extrai e reaplica animação entre rigs diferentes | Integra com Duik, RubberHose, Limber e Joysticks. |
| **voodoo** | Pago | Puppet pins + controllers parented | Nicho. |

**Leitura:** essa categoria é madura, barata e dominada por ferramentas gratuitas ou de preço baixo. Uma entrada aqui exige um diferencial muito forte (ex.: IA, retargeting, automação de movimento secundário) ou posicionamento como complemento.

### 2.2 Motion design e utilidades de animação

- **Animation Composer** (Mister Horse) — presets e transições.
- **Motion 4** (Mt. Mograph) — presets e ferramentas de animação.
- **Flow** — easing por curvas Bezier.
- **EaseCopy** — copiar/colar easing.
- **Overlord** — ponte Illustrator ↔ AE.
- **KBar** — barra de ferramentas/scripts.
- **iExpressions / Expressionist** — expressions prontas.
- **GifGun** — exportação de GIF.

**Leitura:** também saturado. São utilities pequenas, fáceis de copiar e com preço baixo.

### 2.3 Frame a frame / animação tradicional

- O AE **não tem** um ambiente de desenho frame a frame com exposure sheet, onion skin e gestão de sequência comparável a TVPaint, Toon Boom Harmony, OpenToonz, Krita ou Clip Studio Paint.
- O fluxo mais comum é desenhar fora (Photoshop + **AnimDessin2**, TVPaint, Krita, Procreate) e importar PNGs para o AE.
- O **Duik** tem ferramentas de "traditional animation" e "animation exposure", mas não é um ambiente de desenho.
- **Tumble Motion v4.1** se apresenta como "A 2D animation tool for After Effects": é uma ferramenta web de simulação física (gravidade, colisão, molas) que exporta para o AE. O export é bloqueado na versão gratuita. É um sinal de demanda por ferramentas 2D especializadas que alimentam o AE, mas não é frame a frame.
- **AnimDessin2** (Photoshop) é a prova de que o workflow de desenho quadro a quadro é um problema real — só que resolvido fora do AE.

**Leitura:** há espaço para um "Animation Desk" dentro do AE: gerenciar sequência de desenhos, exposição (1s, 2s, 3s), onion skin, hold, loop, flip, import/export de sequências e integração com o timeline. Desenhar dentro do painel é possível via canvas no CEP, mas é um risco técnico no UXP (UXP não é um browser completo).

### 2.4 IA para animação 2D

- **Styleframe** — ferramenta de IA para motion; tem "Frames-to-Video" (inbetween generativo) e diz que um plugin para AE está "a caminho". Ainda não é nativo.
- **ToonCrafter**, **AnimeInterp**, **AnimeInbet**, **EISAI**, **ToonComposer**, **JoSTC**, **LayerInbetween** — modelos/pesquisas open-source de inbetweening e colorização.
- **after-effects-mcp** e **after-effects-mcp-vision** — agentes de IA que dirigem o AE via MCP/CEP. Mostram que a integração IA ↔ AE está ficando viável, mas são ferramentas de automação, não de animação.

**Leitura:** é a fronteira mais quente. Um plugin que pega dois keyframes desenhados e gera os inbetweens (local ou nuvem), mantendo o resultado editável no AE, é um diferencial forte. Os modelos são pesados (ToonCrafter: ~10–24 GB de VRAM), então provavelmente é melhor oferecer modo nuvem + modo local opcional.

### 2.5 Contexto de mercado

- **Maxon Autograph** ficou **gratuito para indivíduos (abril/2026) e para equipes (maio/2026)**. É um concorrente direto do AE em motion graphics 2D/3D, mas **não abre projetos .aep**. Isso preserva o ecossistema de plugins do AE, mas aumenta a pressão por ferramentas realmente boas.
- **Cavalry** (procedural 2D), **Moho**, **Toon Boom Harmony**, **OpenToonz**, **Tahoma2D**, **Synfig**, **Krita**, **Blender Grease Pencil** — alternativas de animação 2D fora do AE. Nenhuma substitui o AE como hub de composição/motion.
- **Duik** é gratuito e open source; **RubberHose/Joysticks** custam ~US$ 40. O teto de preço para utilidades de animação no AE é baixo, a menos que o plugin economize muito tempo ou habilite algo impossível hoje.

---

## 3. Lacunas e oportunidades

### Lacuna A — "Animation Desk" / frame a frame

**Problema:** o animador 2D que usa AE perde tempo importando sequências, renomeando arquivos, ajustando duração de cada desenho, criando onion skin manualmente e mantendo o timing.

**MVP possível (sem desenhar dentro do AE):**
- Painel para criar uma "sequência de desenhos" a partir de PNGs/PSDs.
- Exposure sheet: 1s, 2s, 3s, custom; hold, duplicate, reorder, reverse, loop.
- Onion skin: 1–3 frames anteriores/próximos, com tint e opacidade configuráveis.
- Navegação por teclado (próximo/anterior/novo/duplicar/hold).
- Import/export de sequência e integração com markers/comp.
- Detecção de arquivos por padrão de nome (`nome_0001.png`).

**Evolução:** canvas de desenho dentro do painel (CEP), pincéis simples, pressure sensitivity, onion skin ao vivo, export para camadas do AE.

**Riscos:** qualidade do desenho dentro do AE; suporte a tablet; performance; concorrência com apps dedicados. O diferencial não é "desenhar melhor que o Krita", é "não sair do AE".

### Lacuna B — Inbetweening assistido por IA

**Problema:** gerar os quadros intermediários entre dois desenhos é caro e lento.

**MVP possível:**
- Selecionar dois keyframes (layers ou arquivos) → gerar N inbetweens → importar como sequência no AE.
- Modo nuvem (API) para não exigir GPU local; modo local opcional.
- Controle de número de quadros, resolução, estilo e "sketch guidance".
- Resultado em camadas separadas, com timing ajustável.

**Riscos:** licenças dos modelos, custo de GPU/nuvem, qualidade em movimentos grandes, expectativa do usuário. É um diferencial forte, mas não deve ser o único pilar do MVP.

### Lacuna C — Assistente de animação para rigs existentes

**Problema:** depois de riggar (Duik, RubberHose etc.), o animador ainda faz muito trabalho manual: overlap, follow-through, smear, arcs, squash/stretch, pose library, retargeting.

**MVP possível:**
- Aplicar overlap/follow-through automático em cadeias de layers.
- Smear frames e stretch em movimento rápido.
- Biblioteca de poses e transições entre poses.
- Retargeting de animação entre personagens de proporções diferentes (similar ao RIGOMATOR).
- Integração com Duik (usar a API, respeitando GPL) em vez de substituí-lo.

**Riscos:** depende de interoperabilidade com rigs de terceiros; o valor percebido pode ser menor que o de um recurso "mágico" como IA.

### Ranking preliminar

| Direção | Diferenciação | Viabilidade técnica | Concorrência | Recomendação |
|---|---|---|---|---|
| A. Animation Desk (frame a frame) | Alta | Média | Baixa/média | **Melhor aposta para MVP** |
| B. Inbetweening por IA | Muito alta | Média/baixa (GPU, modelos) | Média e crescendo | **Melhor diferencial de médio prazo** |
| C. Assistente de rigs | Média | Alta | Média | Boa como complemento, não como pilar central |
| D. Mais um rigging tool | Baixa | Alta | Altíssima (Duik grátis) | **Não recomendado** |
| E. Presets/motion design | Baixa | Alta | Altíssima | **Não recomendado** |

> A combinação mais forte: **A + B** — um Animation Desk que já nasce com inbetweening assistido. O desk resolve a dor diária; a IA é o "wow" que justifica o preço.

---

## 4. Plataforma técnica: onde o plugin roda

### 4.1 Opções

| Abordagem | O que é | Prós | Contras | Quando usar |
|---|---|---|---|---|
| **ExtendScript + ScriptUI** | `.jsx` rodando dentro do AE | Funciona hoje em qualquer versão; sem instalador; simples | ES3, UI antiga, sem tooling moderno, sem canvas rico | Protótipo rápido, engine de lógica, fallback |
| **CEP panel** | HTML/JS em Chromium + bridge ExtendScript | UI moderna (React/Vue/Svelte), canvas, libs web, HMR | CEP será desativado em 2028 e removido em 2029 | MVP agora, com plano de migração |
| **UXP plugin** | JS moderno + Spectrum UI, API nativa do host | Plataforma recomendada pela Adobe, mais leve, async, futuro | Beta no AE (desde 17/11/2026), APIs incompletas, sem hybrid plugins ainda | Produto novo com horizonte 2027+ |
| **C++ AEGP / AE SDK** | Plugin nativo (DLL/bundle) | Controle máximo, painéis nativos, performance | Custo alto, build por plataforma, assinatura, complexidade | Só se precisar de algo impossível via script (ex.: render hook, drawing engine nativo) |
| **Híbrido** | CEP/UXP UI + helper nativo (Rust/C++/Python) | Performance e ML local | Mais partes móveis, instalação, suporte | IA local, processamento pesado |

### 4.2 Linha do tempo da Adobe (importante)

- **17/11/2026:** beta público de UXP no After Effects (AE Beta 27.1, UXP 9.4).
- **Q2/2027:** UXP + Hybrid plugins com GA no AE.
- **Dezembro/2028:** CEP desativado por padrão no AE; Marketplace para de aceitar novos CEP panels.
- **Dezembro/2029:** CEP removido das versões novas do AE.
- **ExtendScript standalone continua funcionando** mesmo depois do CEP (scripts `.jsx`/ScriptUI não são afetados).

### 4.3 Recomendação de arquitetura

Para não ficar refém da transição:

1. **Núcleo em TypeScript puro** (regras de exposição, timing, onion skin, sequência, import/export) — sem dependência do host.
2. **Adaptador de host**:
   - `host/extendscript` para CEP (hoje).
   - `host/uxp` para o futuro.
3. **UI em React + Vite** (funciona no CEP; no UXP, usar Spectrum Web Components ou uma camada de UI compatível).
4. **Sem C++ no v1.** Só considerar AEGP se surgir necessidade real de performance/render hook.
5. **Se o MVP incluir desenho dentro do painel**, tratar isso como um spike à parte: canvas no CEP é viável; no UXP é incerto. Nesse caso, o desenho pode ficar para a fase 2 ou ser feito em janela nativa.

**Decisão a tomar no plano:** CEP-first (entrega hoje, migra depois) ou UXP-first (aposta no beta, mais risco). Minha recomendação: **CEP-first para o MVP, com núcleo portátil**, e um spike de UXP em paralelo. Se o objetivo for lançar em 2027/2028, UXP-first pode fazer sentido.

---

## 5. Repositórios do GitHub que podem ajudar

### 5.1 Infraestrutura de plugin (reaproveitamento direto)

| Repositório | Licença | Por que serve |
|---|---|---|
| [hyperbrew/bolt-cep](https://github.com/hyperbrew/bolt-cep) — 516★ | MIT | Boilerplate CEP com React/Vue/Svelte + Vite + TypeScript + Sass, HMR, tipos de ExtendScript e empacotamento ZXP. **Melhor ponto de partida para CEP.** |
| [GoodBoyNinja/cep-vite-template](https://github.com/GoodBoyNinja/cep-vite-template) | Verificar | Alternativa mais enxuta, Vite + TS, symlink e ZXP. |
| [Adobe-CEP/CEP-Resources](https://github.com/Adobe-CEP/CEP-Resources) | Verificar LICENSE | Documentação oficial do CEP, cookbook e samples. |
| [Adobe-CEP/Samples](https://github.com/Adobe-CEP/Samples) | MIT | Sample `AfterEffectsPanel`: como chamar ExtendScript de um painel CEP. |
| [docsforadobe/after-effects-scripting-guide](https://github.com/docsforadobe/after-effects-scripting-guide) — 191★ | Docs | Guia de scripting do AE, atualizado até AE 26.5. Referência obrigatória. |
| [docsforadobe/Types-for-Adobe](https://github.com/docsforadobe/Types-for-Adobe) — 652★ | MIT | Tipos TypeScript para ExtendScript/AE. Essencial para escrever o host com segurança. |
| [fadri1/hidden-ae-cep-task-runner](https://github.com/fadri1/hidden-ae-cep-task-runner) | Verificar | Exemplo mínimo de extensão CEP invisível rodando tarefas. |
| [MatejVukosav/sprite-sheet-exporter](https://github.com/MatejVukosav/sprite-sheet-exporter) | MIT | Exemplo pequeno de CEP que exporta comps. Bom para estudar o bridge. |
| [Trentonom0r3/After-Diffusion](https://github.com/Trentonom0r3/After-Diffusion) | AGPL-3.0 | CEP + React + Python; arquitetura útil de referência (não copiar se o produto for fechado). |
| [Trentonom0r3/PyShiftAE](https://github.com/Trentonom0r3/PyShiftAE) | AGPL-3.0 | Python para AE via AEGP; relevante se formos integrar ML local. |
| [JUNKDOGE-JOE/after-effects-mcp](https://github.com/JUNKDOGE-JOE/after-effects-mcp) | MIT | Exemplo de CEP + ferramentas nativas + MCP; bom para entender automação e AEGP. |
| [VolksRat71/after-effects-mcp-vision](https://github.com/VolksRat71/after-effects-mcp-vision) | MIT | CEP + MCP com 16 ferramentas de AE, incluindo shapes, texto, render e layout. Excelente referência de API. |
| [HomoLapis/seedance-ae-plugin](https://github.com/HomoLapis/seedance-ae-plugin) | Verificar | CEP moderno com painel, histórico, asset library; referência de UX/arquitetura. |

### 5.2 Lógica de animação/rigging (referência ou dependência)

| Repositório | Licença | Uso |
|---|---|---|
| [RxLaboratory/Duik](https://github.com/RxLaboratory/Duik) — 408★ | **GPL-3.0** | Referência de IK, constraints, auto-rig e API. **Cuidado:** usar código/API em produto fechado exige compatibilidade GPL. Melhor usar como referência conceitual ou dependência declarada. |
| [synfig/synfig](https://github.com/synfig/synfig) | GPL-3.0 | Referência de bones, vector tweening e deformação (C++). |
| [opentoonz/opentoonz](https://github.com/opentoonz/opentoonz) | BSD-3-Clause | Referência de exposure sheet, onion skin, ink & paint e pipeline frame a frame. |
| [tahoma2d/tahoma2d](https://github.com/tahoma2d/tahoma2d) | BSD-3-Clause | Referência de UX para animação 2D e stop motion. |
| [airbnb/lottie-web](https://github.com/airbnb/lottie-web) — 32.5k★ | MIT | Se houver export/import Lottie. O Bodymovin é o exportador AE→Lottie. |
| [Vergil1000x/Bezier_Curve_Editor](https://github.com/Vergil1000x/Bezier_Curve_Editor) | Licença restritiva (uso pessoal) | Exemplo didático de CEP com canvas e aplicação de curvas. **Não reutilizar o código.** |
| [jonasnaimark/AirBoard](https://github.com/jonasnaimark/AirBoard) | Sem licença | Exemplo de CEP com automação de tarefas. **Sem licença = todos os direitos reservados; só referência.** |

### 5.3 IA / inbetweening (referência e possível integração)

| Repositório | Licença | Observação |
|---|---|---|
| [lisiyao21/AnimeInterp](https://github.com/lisiyao21/AnimeInterp) | MIT | Interpolação de animação (CVPR 2021); código permissivo. |
| [lisiyao21/AnimeInbet](https://github.com/lisiyao21/AnimeInbet) | Não comercial | Inbetweening de line art (ICCV 2023); ótimo para pesquisa, **não para produto comercial**. |
| [ShuhongChen/eisai-anime-interpolator](https://github.com/ShuhongChen/eisai-anime-interpolator) — 116★ | AGPL-3.0 | Interpolação com foco em qualidade perceptual; AGPL exige abertura do serviço/rede. |
| [doubiiu/ToonCrafter](https://github.com/doubiiu/tooncrafter) | Apache-2.0 (código; verificar pesos) | Inbetweening generativo com difusão; ~10–24 GB VRAM. |
| [TencentARC/ToonComposer](https://github.com/TencentARC/ToonComposer) | Verificar LICENSE | Pós-keyframing generativo (ICLR 2026); inbetweening + colorização. |
| [MarkMoHR/Awesome-2D-Animation](https://github.com/MarkMoHR/Awesome-2D-Animation) | Lista | Curadoria de papers, datasets e ferramentas de animação 2D. Ótimo para acompanhar o estado da arte. |
| [AIGODLIKE/ComfyUI-ToonCrafter](https://github.com/AIGODLIKE/ComfyUI-ToonCrafter) | Apache-2.0 | Integração do ToonCrafter no ComfyUI; referência de pipeline local. |

### 5.4 O que **não** vale a pena reaproveitar

- Projetos sem licença explícita (AirBoard, Bezier Curve Editor): tecnicamente são "all rights reserved". Use só como estudo.
- Código GPL/AGPL em produto fechado: evite copiar; se integrar, cumpra a licença.
- Boilerplates antigos baseados em CEP 6/7: prefira CEP 11/12 (AE 2022+).

---

## 6. Recomendação preliminar para o plano

### Produto

**"Animation Desk para After Effects"** — um painel de workflow frame a frame, com:

**Fase 1 (MVP, 4–6 semanas de escopo):**
- Importar sequência de PNGs/PSDs com detecção de padrão.
- Exposure sheet com 1s/2s/3s e hold/duplicate/reorder.
- Onion skin configurável (anterior/próximo, tint, opacidade).
- Navegação por teclado e atalhos.
- Criação automática de layers/comp com timing correto.
- Exportar sequência e/ou comp pronta.

**Fase 2:**
- Canvas de desenho no painel (CEP) com pincel, borracha, onion skin ao vivo.
- Integração com tablet/pressure.
- Loop, reverse, cycle, "flip" de animação.

**Fase 3:**
- Inbetweening assistido por IA (nuvem primeiro; local opcional).
- Colorização/cleanup assistidos.
- Biblioteca de poses/takes.

### Técnico

- Núcleo em **TypeScript** + UI **React/Vite**.
- **CEP-first** para o MVP (funciona hoje), com camada de host isolada.
- **Spike de UXP** em paralelo (verificar APIs de shape layer, keyframe, import e canvas).
- Sem C++ no v1.
- Empacotamento ZXP + assinatura; documentação de instalação.

### Licença

- Se o produto for fechado: evitar Duik/GPL no código; usar apenas APIs públicas ou referência conceitual.
- Se for open source: GPL-3.0 é uma opção natural (compatível com Duik), mas impede uso em produto proprietário.

---

## 7. Perguntas que precisam ser respondidas antes do plano

1. **Qual é o foco do plugin?** Frame a frame, rigging, IA/inbetweening, motion design ou assistente de animação?
2. **É produto comercial, open source, portfólio ou uso interno?** Isso define licença, preço e arquitetura.
3. **Qual o prazo e o tamanho do MVP?** 2 semanas, 2 meses ou 6 meses?
4. **Você quer desenhar dentro do AE ou só organizar desenhos feitos fora?** Isso muda a plataforma (CEP vs UXP) e o risco.
5. **Qual AE/OS você usa hoje?** Windows/macOS e versão do AE definem CEP 11/12 e testes.
6. **Você tem experiência com ExtendScript/React?** Define o quanto podemos reaproveitar de boilerplate.

---

## 8. Fontes principais

- Duik oficial: https://duik.org/ · GitHub: https://github.com/RxLaboratory/Duik
- Duik API: https://duik.org/guide/Angela/advanced/api/getting-started.html
- Adobe CEP Resources: https://github.com/Adobe-CEP/CEP-Resources
- CEP Cookbook: https://github.com/Adobe-CEP/CEP-Resources/blob/master/CEP_12.x/Documentation/CEP%2012%20HTML%20Extension%20Cookbook.md
- AE Scripting Guide: https://ae-scripting.docsforadobe.dev/
- AE UXP: https://developer.adobe.com/after-effects/uxp/
- UXP Hub: https://developer.adobe.com/uxp
- CEP→UXP Migration Center: https://developer.adobe.com/uxp/migration-center/
- Anúncio do beta público de UXP no AE (17/11/2026): https://forums.creativeclouddeveloper.com/t/after-effects-is-adding-uxp-plugin-support-public-beta-now-open/12446
- Timeline CEP→UXP: https://blog.developer.adobe.com/en/publish/2026/09/investing-in-the-future-of-creative-cloud-extensibility-uxp-comes-to-our-flagship-applications
- Bolt CEP: https://github.com/hyperbrew/bolt-cep
- Types for Adobe: https://github.com/docsforadobe/Types-for-Adobe
- Lottie/Bodymovin: https://github.com/airbnb/lottie-web
- ToonCrafter: https://github.com/doubiiu/tooncrafter
- AnimeInterp: https://github.com/lisiyao21/AnimeInterp
- AnimeInbet: https://github.com/lisiyao21/AnimeInbet
- EISAI: https://github.com/ShuhongChen/eisai-anime-interpolator
- Awesome 2D Animation: https://github.com/MarkMoHR/Awesome-2D-Animation
- OpenToonz: https://github.com/opentoonz/opentoonz
- Tahoma2D: https://github.com/tahoma2d/tahoma2d
- Synfig: https://github.com/synfig/synfig
- Autograph (Maxon, gratuito): https://www.maxon.net/en/autograph
- Tumble Motion: https://tumblemotion.github.io/
- RubberHose: https://battleaxe.co/rubberhose
- Joysticks 'n Sliders: https://aescripts.com/joysticks-n-sliders
- RIGOMATOR: https://aaeplugins.com/plugins/rigomator
- Styleframe (inbetweening por IA): https://www.styleframe.ai/blog/after-effects-plugin-for-auto-inbetween
