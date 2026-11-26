# Animation Desk — protótipo 0.2

Extensão CEP que já demonstra o fluxo central do plugin: **timeline, onion skin, playback, exposição e criação de comp/layers no After Effects**.

> Isto ainda não é o produto final. É a Fase 0/Fase 1 inicial para você testar o comportamento no AE.

## O que já funciona

| Recurso | Status |
|---|---|
| Carregar 24 frames de exemplo | ✅ |
| Timeline vertical/horizontal com thumbnails | ✅ |
| Onion skin (anterior vermelho, próximo azul) | ✅ |
| Playback com play/pause | ✅ |
| Exposição 1/2/3 frames por desenho | ✅ |
| Ajuste de FPS | ✅ |
| Criar comp no AE com 1 layer por desenho | ✅ (a validar no AE) |
| Background branco automático na comp | ✅ |
| Markers por desenho na comp | ✅ |
| Escolher pasta de PNGs no AE | ✅ (a validar no AE) |
| Desenhar com a Wacom no painel | ⏳ Fase 2 |
| Onion skin ao vivo durante o desenho | ⏳ Fase 2 |
| Editar/duplicar/deletar frames | ⏳ Fase 2 |
| IA/inbetweening | ⏳ Fase 3 |

## Como abrir

A extensão já está linkada em:

```
%APPDATA%\Adobe\CEP\extensions\com.animationdesk.spike
```

1. Abra o After Effects 2025+.
2. Abra um **projeto novo e vazio** (importante: o botão "Criar comp" adiciona a comp ao projeto aberto).
3. Vá em **Window → Extensions → Animation Desk**.

Se o painel não aparecer, feche e reabra o AE. O `PlayerDebugMode` já está habilitado.

## Teste rápido (exemplo)

1. O painel abre e carrega automaticamente **24 frames de exemplo**.
2. Use `←`/`→` para navegar. Observe:
   - a bolinha laranja do frame atual;
   - o fantasma **vermelho** do frame anterior;
   - o fantasma **azul** do próximo frame.
3. Clique em `▶` para dar play. A timeline acompanha.
4. Mude a exposição para `3 frames`: a duração e os badges da timeline mudam.
5. Clique em **Criar comp no AE** e confirme.

### O que deve acontecer no AE

- É criada uma comp com o nome da sequência (ex.: `Exemplo (24 frames)`).
- Tamanho: 1280×720, 24 fps, 2 s (com 24 desenhos em 2 frames).
- **25 layers**: 24 layers `AD_0001..AD_0024` + 1 layer `AD_Background` branco e travado no fundo.
- Cada layer de desenho dura **2 frames** (0,0833 s a 24 fps).
- **24 markers** no início de cada desenho.
- Um único `Ctrl+Z` desfaz a criação inteira.
- A comp abre no viewer.

> A ordem dos layers é: frame 0001 no topo, frame 0024 embaixo, background no fundo. Como os layers não se sobrepõem no tempo, a ordem visual não muda; é só leitura.

## Testar com seus próprios desenhos

1. Coloque os PNGs em uma pasta.
2. Use **Escolher pasta...** no painel.
3. Requisitos:
   - PNGs com fundo **transparente** (para o onion skin ficar correto);
   - todos com a **mesma dimensão**;
   - nomes em ordem (`frame_0001.png`, `frame_0002.png`...).
4. A timeline mostra os frames; o onion skin e o playback usam a mesma ordem.
5. **Criar comp no AE** importa os PNGs daquela pasta.

> A comp usa a dimensão do primeiro PNG. Se os frames tiverem dimensões diferentes, o painel avisa no log e usa a do primeiro.

## O que testar e reportar

- A timeline carregou os 24 frames?
- O onion skin anterior/próximo aparece com as cores certas?
- O playback está fluido? A timeline acompanha?
- A exposição 1/2/3 muda a duração e os badges?
- **Criar comp no AE** funcionou? Quantos layers apareceram?
- Os tempos dos layers estão corretos (2 frames cada)?
- Os markers apareceram?
- O undo group funcionou?
- A comp abre no viewer?
- Algum erro no log do painel ou no console (`Ctrl+Shift+I`)?

## Limitações atuais

- **Não desenha** ainda; é um preview/timeline. O canvas de desenho com pressão da Wacom é a Fase 2.
- A exposição é global (não por frame).
- Não há duplicar/deletar/hold de frames na timeline.
- O painel importa **todos** os PNGs da pasta, não só os que estão na timeline.
- A prévia usa data URLs em memória; para muitas centenas de frames, será necessário um cache de thumbnails.
- CEP apenas; no navegador, "Criar comp" e "Escolher pasta" ficam desabilitados.
- A comp é criada no projeto aberto. Use um projeto de teste.

## Desinstalar

```powershell
Remove-Item (Join-Path $env:APPDATA "Adobe\CEP\extensions\com.animationdesk.spike") -Force
```

## Estrutura

```
spikes/cep-canvas/
├─ CSXS/manifest.xml          # AEFT 25.0+, CEP 12, Node habilitado
├─ index.html
├─ css/style.css
├─ js/main.js                 # timeline, onion skin, playback, bridge
├─ jsx/host.jsx               # ad_ping + ad_createCompFromFolder
└─ example-frames/            # 24 PNGs transparentes para o demo
```
