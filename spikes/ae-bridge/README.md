# Spike: bridge AE — criar comp com 24 frames

Testa o algoritmo central da Fase 1: importar uma sequência de PNGs, criar uma comp e aplicar exposição de 2 frames por desenho, com markers e um único undo group.

## Arquivos

- `generate-frames.ps1` — gera 24 PNGs de teste (1280×720) em `frames/`.
- `test-create-comp.jsx` — script ExtendScript que cria a comp.
- `frames/` — PNGs gerados (não versionar em produção).
- `last-run.txt` — relatório gerado pelo script (criado após rodar).

## Como rodar

1. Gere os frames (se ainda não existirem):

```powershell
& "D:\OpenCode\After Effects\2D_Animation_plugin\spikes\ae-bridge\generate-frames.ps1"
```

2. No After Effects, **abra um projeto novo e vazio** (File → New → New Project). Não rode no projeto de produção.

3. Vá em **File → Scripts → Run Script File...** e selecione:

```
D:\OpenCode\After Effects\2D_Animation_plugin\spikes\ae-bridge\test-create-comp.jsx
```

4. O script deve:
   - criar a comp `AD_Bridge_Test` (1280×720, 24 fps, 2 s);
   - importar 24 PNGs;
   - criar 24 layers de desenho (2 frames de exposição cada) + 1 background branco;
   - adicionar 24 markers;
   - abrir a comp no viewer;
   - mostrar um alerta com o resumo.

5. Confira:
   - O Project panel tem `AD_Bridge_Test` e 24 footage items `AD_frame_0001..0024`.
   - A comp tem 25 layers: `AD_0001..0024` + `AD_Background`.
   - Cada layer de desenho dura 2 frames (0,0833 s a 24 fps).
   - Os markers estão no início de cada layer.
   - Um único `Ctrl+Z` desfaz tudo.

6. Abra `last-run.txt` e confira o relatório.

## O que reportar

- A comp foi criada? Quantos layers?
- Os tempos `in`/`out` de cada layer estão corretos (2 frames = 0,0833 s)?
- Os markers apareceram?
- O undo group funcionou (um Ctrl+Z desfez tudo)?
- Quanto tempo levou (aproximado)?
- Algum erro no alerta ou no `last-run.txt`?

## Observações

- O script importa os frames para o projeto atual. Use um projeto vazio para não poluir o de produção.
- A ordem dos layers é a de criação (o primeiro frame fica embaixo). Como os layers não se sobrepõem no tempo, isso não afeta a visualização; na versão final, a ordem será configurável.
- O `last-run.txt` é a fonte de verdade para comparar tempos e nomes.
