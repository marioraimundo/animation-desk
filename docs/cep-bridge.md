# Auto-refresh e preview: extensão CEP única

O efeito sozinho **não consegue** atualizar o frame quando o After Effects usa o
cache. A ponte é uma **única extensão CEP** chamada **Animation Desk**, instalada a
partir de `spikes/cep-canvas` e aberta em **Window > Extensions > Animation Desk**.

Ela acumula três funções:

1. **Auto-refresh** — o app (companion ou painel) grava
   `%LOCALAPPDATA%\AnimationDesk\refresh.json` ao salvar; a extensão detecta o
   token e chama `AD_refreshEffects()`, que incrementa o parâmetro interno
   `Refresh Token (internal)` de cada efeito, invalidando o cache.
2. **Preview da comp** — `AD_captureCompPreview()` desativa o layer do efeito e
   salva os frames da comp em `<projeto>\preview\frame_0001.png...` +
   `preview.json`, via `CompItem.saveFrameToPng` (com espera/retry por arquivo),
   até 120 frames. O app lê esse material e cria o layer **AE Comp Preview**.
3. **Criar comp** — o `ad_createScene()` original do spike continua disponível.

## Instalação (sem admin)

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\install-cep.ps1
```

O script copia para `%APPDATA%\Adobe\CEP\extensions\AnimationDesk` e **remove** as
extensões antigas (`AnimationDeskBridge`, `com.animationdesk.spike`). Ativa
`PlayerDebugMode` em `HKCU\Software\Adobe\CSXS.9` … `CSXS.14`.

**Reinicie o After Effects depois de instalar** para o CEF aplicar o
`--enable-nodejs` e a extensão aparecer uma única vez no menu.

## Uso

- Painel aberto no AE: **Window > Extensions > Animation Desk**.
- Captura manual: dentro do painel, **View → Reload AE Comp Preview**; no companion
  app, o mesmo item grava um pedido (`preview-request.json`) que o painel executa.
- O app **não captura ao abrir** — ele só carrega o preview existente.
- Limite de 120 frames por captura; a comp fica bloqueada durante o render.

## Por que capturar (diferença do Mocha)

O Mocha é aplicado na própria layer de footage: o host passa o frame atual da layer
e ele não precisa renderizar a comp. O Animation Desk é aplicado num **sólido**
acima do vídeo — o efeito só recebe o sólido, nunca as outras layers. Para ver o
vídeo no app, a extensão renderiza a comp **sem o layer do efeito** e salva uma
sequência de referência. É um render sob demanda, não a cada abertura do app.

## Arquivos

- `spikes/cep-canvas/CSXS/manifest.xml` — extensão única `Animation Desk`.
- `spikes/cep-canvas/js/main.js` — app + polling de `refresh.json`/`preview-request.json`.
- `spikes/cep-canvas/jsx/host.jsx` — `AD_refreshEffects`, `AD_captureCompPreview`, `ad_createScene`.
- `scripts/install-cep.ps1` — instala a extensão única e remove as antigas.
