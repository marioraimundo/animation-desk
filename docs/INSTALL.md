# Instalação — Animation Desk

Este guia cobre a instalação do **efeito nativo**, do **companion app** e do **painel CEP**, o primeiro projeto no After Effects, atualização, remoção e troubleshooting.

> **Importante:** o projeto tem três partes independentes. Instalar só o `.aex` não abre a interface; instalar só o app não faz o AE renderizar. O fluxo completo precisa das três.

## 1. O que você vai instalar

| Parte | Para que serve | Destino |
|---|---|---|
| `AnimationDesk.aex` | Efeito nativo que renderiza os desenhos na comp | `C:\Program Files\Adobe\Common\Plug-ins\7.0\MediaCore\` |
| `AnimationDesk.exe` + arquivos Electron | Companion app (desenho, timeline, Xsheet, paint) | `%USERPROFILE%\Documents\AnimationDesk\` |
| Extensão CEP **Animation Desk** | Painel no AE: auto-refresh e captura do preview | `%APPDATA%\Adobe\CEP\extensions\AnimationDesk\` |

O efeito **procura o app em** `%USERPROFILE%\Documents\AnimationDesk\AnimationDesk.exe`. Se o executável estiver em outro lugar, o botão **Launch Animation Desk** não funciona.

## 2. Requisitos

- Windows 10 ou 11 **x64**.
- After Effects **2025+** (validado no 2026.5). O painel CEP declara hosts `AEFT [25.0,99.0]`.
- Permissão de **administrador** para copiar o `.aex` para o MediaCore.
- Para instalar o painel CEP: permissão do usuário (sem admin).
- Para compilar do zero:
  - Node.js 20+ e npm.
  - Visual Studio **Build Tools 2022** com workload **Desktop development with C++** e Windows SDK.
  - **AE SDK** compatível com a sua versão do AE, em `vendor/AfterEffectsSDK` (não versionado).

## 3. Instalação via release (recomendada)

Quando houver uma release na página **Releases** do GitHub, baixe os assets disponíveis:

- `AnimationDesk.aex`
- `AnimationDesk-win32-x64.zip` (companion app)
- `AnimationDesk-CEP.zip` (painel CEP)

Se algum asset não estiver na release, use a instalação a partir do código na seção 4.

### 3.1. Efeito no MediaCore

1. **Feche o After Effects.**
2. Copie `AnimationDesk.aex` para:
   ```
   C:\Program Files\Adobe\Common\Plug-ins\7.0\MediaCore\
   ```
   O Windows vai pedir elevação (UAC). Confirme.
3. Confira que o arquivo existe nesse caminho.

Alternativa via PowerShell (executar como administrador):

```powershell
Copy-Item ".\AnimationDesk.aex" "C:\Program Files\Adobe\Common\Plug-ins\7.0\MediaCore\AnimationDesk.aex" -Force
```

### 3.2. Companion app

1. Extraia `AnimationDesk-win32-x64.zip` em:
   ```
   %USERPROFILE%\Documents\AnimationDesk\
   ```
2. Confirme que o executável ficou **diretamente** nessa pasta:
   ```
   C:\Users\<seu-usuário>\Documents\AnimationDesk\AnimationDesk.exe
   ```
3. Não é necessário instalar Node.

> Se você já tem projetos em `Documents\AnimationDesk\project`, não apague essa pasta ao atualizar o app. Substitua apenas os arquivos do executável/Electron.

### 3.3. Painel CEP

**Opção A — script do repositório (recomendada):**

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\install-cep.ps1
```

O script copia a extensão para `%APPDATA%\Adobe\CEP\extensions\AnimationDesk`, remove instalações antigas (`AnimationDeskBridge` / `com.animationdesk.spike`) e habilita `PlayerDebugMode` para CSXS 9–14.

**Opção B — manual:**

1. Copie a pasta `spikes\cep-canvas` para:
   ```
   %APPDATA%\Adobe\CEP\extensions\AnimationDesk
   ```
2. Habilite extensões não assinadas (PlayerDebugMode) no registro, para cada versão CSXS que o AE use:

```powershell
foreach ($v in 9..14) {
  $key = "HKCU:\Software\Adobe\CSXS.$v"
  New-Item -Path $key -Force | Out-Null
  New-ItemProperty -Path $key -Name PlayerDebugMode -Value "1" -PropertyType String -Force | Out-Null
}
```

3. Reinicie o After Effects.

### 3.4. Verificação

1. Abra o After Effects.
2. Crie um projeto/comp de teste.
3. Aplique **Effect > Animation Desk > Animation Desk** a um solid.
4. Abra **Window > Extensions > Animation Desk**.
5. No Effect Controls, clique em **Launch Animation Desk**.

Se o painel não aparecer, veja o troubleshooting.

## 4. Instalação a partir do código

### 4.1. Clonar e instalar dependências

```powershell
git clone <url-do-repo>
cd animation-desk
npm ci
```

### 4.2. Build da UI e do parser ABR

A UI é dividida em fragmentos em `spikes/cep-canvas/src/` e concatenada em `spikes/cep-canvas/js/main.js` por `scripts/build-ui.js`. Edite os fragmentos, não o `main.js` gerado.

```powershell
npm run build
```

Isso gera a UI (`js/main.js`) e o parser ABR (`spikes/cep-canvas/js/vendor/abr-parser.js` e `app/abr-parser.cjs`).

Para rodar o companion em modo desenvolvimento (o `npm run app` reconstrói a UI antes):

```powershell
npm run app
```

### 4.3. Build do efeito

Pré-requisitos: Visual Studio Build Tools 2022 + AE SDK em `vendor/AfterEffectsSDK`.

```powershell
cmd /c call scripts\build-effect.bat
```

Saída: `build\ae-plugins\AnimationDesk.aex`.

Se o Visual Studio estiver instalado em outro caminho, ajuste `scripts\build-effect.bat` (o script usa o caminho padrão do BuildTools 2022).

### 4.4. Instalar o efeito

Com o After Effects fechado:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\install-effect.ps1
```

O script pede UAC e copia o `.aex` para o MediaCore.

### 4.5. Empacotar o companion app

O script abaixo faz o build da UI/ABR, recria `app\build-src`, roda o packager e copia o resultado para `Documents\AnimationDesk`:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\build-app.ps1 -Install
```

Para instalar também o painel CEP no fim:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\build-app.ps1 -Install -InstallCep
```

Sem `-Install`, o script só gera `app/dist/AnimationDesk-win32-x64`. Se preferir o processo manual, o `package.json` do `build-src` precisa ser salvo **sem BOM** e com `main` apontando para `app/main.js`.

### 4.6. Instalar o painel CEP

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\install-cep.ps1
```

Reinicie o AE depois.

## 5. Primeiro projeto no After Effects

1. Crie um projeto e uma **comp** com a resolução, FPS e duração desejados.
2. Crie um **solid** do mesmo tamanho da comp (Layer > New > Solid) ou use um footage layer.
3. Aplique **Effect > Animation Desk > Animation Desk**.
4. No Effect Controls:
   - **Enable Animation Desk**: ligado.
   - O efeito **cria uma pasta nova** em `Documents\AnimationDesk\projects\project_<timestamp>` para esta instância. Para usar outra pasta, clique em **Project Folder...** (pode colar o caminho).
   - **New Project** cria uma pasta nova a qualquer momento e pede o preview da comp.
   - Deixe **Auto-refresh** ligado.
5. Clique em **Launch Animation Desk**.
   - O app abre maximizado.
   - Se a pasta tiver `comp.json` mas ainda não tiver `project.tsv`, ele cria um projeto vazio com a resolução/FPS/duração da comp e carrega o preview das layers abaixo do sólido quando existir.
   - Se não houver `comp.json`/`project.tsv`, ele carrega o exemplo.
6. Desenhe na timeline/Xsheet e use **Ctrl+S**.
   - O app grava, fecha e traz o AE para frente.
   - Com o painel CEP aberto, o efeito atualiza sozinho.
   - Sem o painel, clique em **Reload Project** no Effect Controls.
7. O output do efeito é **transparente**: só os desenhos aparecem. Para ter fundo, coloque uma layer de fundo abaixo do solid com o efeito.
8. Para (re)capturar as layers abaixo do sólido como referência dentro do app, abra o painel CEP e use **View > Reload AE Comp Preview**.

## 6. Auto-refresh e preview da comp

- O botão **Save** do app grava um token em `%LOCALAPPDATA%\AnimationDesk\refresh.json`.
- Com o painel **Animation Desk** aberto no AE, ele detecta o token, incrementa o parâmetro interno **Refresh Token (internal)** do efeito e força o recache.
- **Reload Project** no Effect Controls grava `comp.json`, solicita ao painel a recaptura do preview da comp e força o rerender.
- Se o painel estiver fechado, o AE não recebe o token; use **Reload Project**.
- O preview é capturado pelo painel mostrando **somente as layers abaixo do sólido com o efeito** (o sólido e tudo acima dele são desativados durante a captura) e aparece como layer **AE Comp Preview** no app. O layer é apenas referência: não é salvo no `project.tsv` e não é renderizado pelo efeito.
- A captura usa a comp ativa no AE (ou a primeira comp com o efeito) e amostra comps longas em passos para não gerar centenas de PNGs.

## 7. Atualização

1. Feche o AE.
2. Substitua o `.aex` no MediaCore (UAC).
3. Substitua os arquivos do companion app em `Documents\AnimationDesk\`, **sem apagar** a pasta `project`.
4. Rode `scripts\install-cep.ps1` de novo (ou substitua a pasta da extensão).
5. Abra o AE.

Projetos existentes continuam compatíveis; o app lê `project.tsv`, `strokes.json` e as imagens da pasta do projeto.

## 8. Desinstalação

1. Feche o AE.
2. Remova `C:\Program Files\Adobe\Common\Plug-ins\7.0\MediaCore\AnimationDesk.aex` (admin).
3. Remova `%APPDATA%\Adobe\CEP\extensions\AnimationDesk`.
4. Remova os arquivos do app em `%USERPROFILE%\Documents\AnimationDesk\` (o executável/Electron). **Não apague** `Documents\AnimationDesk\project` se quiser manter os projetos.
5. Opcional: remova `%LOCALAPPDATA%\AnimationDesk\` (token, cache de frames e backup de settings).

## 9. Troubleshooting

### O efeito não aparece em Effect > Animation Desk

- Confirme o caminho `C:\Program Files\Adobe\Common\Plug-ins\7.0\MediaCore\AnimationDesk.aex`.
- Feche e reabra o AE.
- Confirme que o AE é 64-bit (o build é x64).
- O `.aex` é unsigned; alguns ambientes bloqueiam plugins não assinados. Verifique políticas de segurança da máquina.

### O botão Launch não abre o app

- O efeito procura `%USERPROFILE%\Documents\AnimationDesk\AnimationDesk.exe`.
- Rode o `AnimationDesk.exe` manualmente para ver se abre e se o Windows/SmartScreen bloqueia.
- Se você moveu o app, mova de volta ou ajuste o caminho (o efeito usa esse caminho fixo nesta versão).

### O painel CEP não aparece em Window > Extensions

- Rode `scripts\install-cep.ps1` e reinicie o AE.
- Confira se a pasta foi para `%APPDATA%\Adobe\CEP\extensions\AnimationDesk` (com `CSXS/manifest.xml` dentro).
- Confirme `PlayerDebugMode = 1` em `HKCU:\Software\Adobe\CSXS.12` (e versões vizinhas).
- O manifest declara hosts `AEFT [25.0,99.0]`; AE anterior ao 2025 não carrega.

### “Nenhuma sequência carregada” no app/painel

- A pasta do projeto ainda não tem `project.tsv`.
- Se houver `comp.json` (o efeito já renderizou ou você clicou **Reload Project**), o app cria um projeto vazio com as settings da comp; salve para gerar o `project.tsv`.
- Sem `comp.json`, desenhe/salve para criar o projeto; ou abra um projeto existente com **File > Load Folder...**.
- No painel, confira se o **Project Folder** no Effect Controls aponta para a pasta certa.

### O AE não atualiza depois do Save

- O auto-refresh precisa do painel CEP aberto.
- Sem painel, use **Reload Project**.
- Verifique se `%LOCALAPPDATA%\AnimationDesk\refresh.json` está sendo atualizado a cada Save.
- Se o token não estiver chegando, reabra o painel e tente de novo.

### Só aparece o desenho, o sólido sumiu

- É o comportamento esperado com **Enable Animation Desk** ligado: o output é transparente.
- Para ter fundo, adicione outra layer abaixo; com o efeito desligado, o layer original volta.

### O aviso de Multi-Frame Rendering aparece

- O build atual declara `PF_OutFlag2_SUPPORTS_THREADED_RENDERING`. Se o aviso aparecer, confirme que instalou o `.aex` novo (não o antigo) e reinicie o AE.

### Antivírus bloqueia a gravação dos frames (EPERM)

- O app detecta bloqueio de escrita e passa a gravar os frames em `%LOCALAPPDATA%\AnimationDesk\frames-cache\<hash>`, atualizando o `project.tsv`.
- `project.tsv`, `strokes.json` e `base/` continuam na pasta do projeto.
- Não é necessário liberar o executável no antivírus; o fallback é automático.

### A comp ficou com resolução/FPS errados

- O efeito grava `comp.json` na pasta do projeto com width/height/fps/duração da comp onde ele está aplicado.
- O app sincroniza esses valores e bloqueia o campo FPS.
- Se você usa mais de uma comp na mesma pasta de projeto, a última comp renderizada vence. Para projetos separados, use pastas diferentes.

### O app não abre uma segunda janela

- É intencional: instância única. O botão Launch apenas traz a janela existente para frente.

### O app fecha depois do Ctrl+S

- É o fluxo estilo Mocha. O Save grava, fecha e traz o AE para frente. Se precisar continuar no app, reabra pelo Launch.

## 10. Onde ficam os dados

| Dado | Caminho |
|---|---|
| Executável e arquivos do app | `%USERPROFILE%\Documents\AnimationDesk\` |
| Projetos por efeito | `%USERPROFILE%\Documents\AnimationDesk\projects\project_<timestamp>\` |
| Projeto legado (efeitos antigos) | `%USERPROFILE%\Documents\AnimationDesk\project\` |
| Manifest e frames | `project\project.tsv`, `project\frames\` |
| Strokes, brushes e marks | `project\strokes.json` |
| Arte base | `project\base\` |
| Settings da comp | `project\comp.json` |
| Preview da comp | `project\preview\` |
| Token de auto-refresh | `%LOCALAPPDATA%\AnimationDesk\refresh.json` |
| Cache de frames (antivírus) | `%LOCALAPPDATA%\AnimationDesk\frames-cache\` |

## 11. Segurança e limitações

- O `.aex` e o `AnimationDesk.exe` **não são assinados** nesta fase. Instale apenas de fontes confiáveis.
- O CEP exige `PlayerDebugMode` para extensões não assinadas.
- O efeito é **Windows x64** e AE 2025+; não há build para macOS nem para AE anterior ao 2025.
- O auto-refresh depende do painel CEP aberto nesta versão.
- O `.aex` é uma build alpha; faça backup dos projetos antes de atualizar.
