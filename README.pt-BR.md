# OpenSonicX

[![Página do projeto](https://img.shields.io/badge/P%C3%A1gina%20do%20projeto-fgbona.github.io%2FOpenSonicX-FF8A00?logo=googlechrome&logoColor=white)](https://fgbona.github.io/OpenSonicX/about) [![Downloads](https://img.shields.io/github/downloads/fgbona/OpenSonicX/total?label=downloads)](https://github.com/fgbona/OpenSonicX/releases) [![Latest release](https://img.shields.io/github/v/release/fgbona/OpenSonicX?label=release)](https://github.com/fgbona/OpenSonicX/releases/latest) [![CI](https://github.com/fgbona/OpenSonicX/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/fgbona/OpenSonicX/actions/workflows/ci.yml) [![Stars](https://img.shields.io/github/stars/fgbona/OpenSonicX?style=flat)](https://github.com/fgbona/OpenSonicX/stargazers) [![License](https://img.shields.io/github/license/fgbona/OpenSonicX)](LICENSE) [![Sponsor](https://img.shields.io/badge/Sponsor-EA4AAA?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/fgbona) [![Buy me a coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-FFDD00?logo=buymeacoffee&logoColor=black)](https://www.buymeacoffee.com/fgbona)

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white) ![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=61DAFB) ![Next.js](https://img.shields.io/badge/Next.js-000000?logo=nextdotjs&logoColor=white) ![Node.js](https://img.shields.io/badge/Node.js-5FA04E?logo=nodedotjs&logoColor=white) ![Electron](https://img.shields.io/badge/Electron-47848F?logo=electron&logoColor=white) ![Playwright](https://img.shields.io/badge/Playwright-2EAD33?logo=playwright&logoColor=white) ![Biome](https://img.shields.io/badge/Biome-60A5FA?logo=biome&logoColor=white) ![Turborepo](https://img.shields.io/badge/Turborepo-EF4444?logo=turborepo&logoColor=white) ![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white) ![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-2088FF?logo=githubactions&logoColor=white) ![MCP](https://img.shields.io/badge/MCP-000000?logo=modelcontextprotocol&logoColor=white)

[English](README.md) · **Português**

**[Página do projeto](https://fgbona.github.io/OpenSonicX/about)** (abre no idioma do seu navegador)

Editor livre e de código aberto para pedaleiras Sonicake: no navegador, como app desktop e como
servidor MCP, para um assistente de IA montar na pedaleira o timbre que você descrever.

- **Sonicake Matribox II Pro**: o editor completo no estilo estação de trabalho,
  com cadeia de sinal, knobs, 240 presets, assistente de timbre, seus próprios clones NAM,
  controles e backups ([docs/matribox.md](docs/matribox.md), em inglês).
- **Sonicake Pocket Master**: editor completo, por USB MIDI ou Bluetooth.
- **Sonicake Smart Box**: o editor lê a pedaleira e envia edições ao vivo, ordem da cadeia, volume, carga de
  presets, salvar, renomear, copiar, Organizar, importar e exportar (`.json` e `.prst` do SonicLink),
  BPM, blocos dos footswitches (até 3 por footswitch), ajustes globais, EXP/FS e afinador, cada um
  conferido por leitura quando a pedaleira permite; acompanha mudanças de ordem da cadeia e dos
  blocos dos footswitches feitas na pedaleira; slots de IR e captura funcionam (confirmado na
  pedaleira), o bloco AMP troca para o modo captura, capturas e IRs do TONE3000 são instalados pelos
  mesmos envios de slot, e o assistente de tom (aba IA e ferramentas MCP `smart_box_`, sobre os
  modelos da própria Smart Box) monta um tom nela. Apagar um slot de IR ou captura e restaurar a
  fábrica pedem que se digite antes o rótulo do slot ou RESET ([docs/smart-box.md](docs/smart-box.md), em inglês).
- **Em breve:** Sonicake Matribox e Matribox II.

Sem driver e sem botão Conectar: abra a página no Chrome, Edge ou Opera e ligue a pedaleira; o
editor reconhece qual pedaleira é e carrega os presets dela.

**Abrir:** https://fgbona.github.io/OpenSonicX/ (atualizado a cada versão) · **Baixar o app:**
[última versão](https://github.com/fgbona/OpenSonicX/releases/latest) para macOS, Windows e Linux
([detalhes](#app-desktop)).

![A Matribox II Pro no editor estilo estação de trabalho: lista de presets, cadeia de sinal e os knobs do bloco selecionado](docs/media/matribox.jpg)

Não oficial: sem vínculo com a Sonicake nem endosso dela. Nomes de produtos são marcas dos seus
donos, usados só para descrever o equipamento modelado.

> **Status: 1.x.** O editor da Pocket Master é estável: leitura, edição ao vivo e salvar foram
> conferidos numa pedaleira real, no computador e num tablet Android (USB e Bluetooth). Todo
> salvamento faz backup do slot que vai sobrescrever, a menos que você dispense isso naquele
> salvamento. O editor da Matribox II Pro também é estável: cada recurso
> foi conferido numa unidade real, leitura, edição ao vivo, salvar, backups, IRs, clones,
> controles e o assistente de IA. As capturas de tela daqui foram feitas com pedaleiras simuladas.

## A estação de trabalho

O editor funciona como uma estação de trabalho de multi-efeitos (HX Edit, Axe-Edit): uma tela fixa,
tema escuro "de palco" por padrão (o tema claro está a um botão de distância), e a pedaleira
continua sendo a fonte da verdade. Notas de design (em inglês):
[docs/design/workstation-ui.md](docs/design/workstation-ui.md).

- **Display do preset e lista de bancos.** O preset carregado aparece num display estilo OLED com um
  indicador de sincronia: sincronizado com a pedaleira, editado e não salvo no slot, ou sendo lido
  ou enviado. Pontos âmbar marcam o preset editado na lista, cada bloco editado e cada knob
  editado. Os bancos mostram CLEAN / RHY / LEAD pela posição, só como dica (um preset só é
  renomeado pelos botões de função da janela de salvar).
- **Cadeia de sinal.** Uma pedalboard de blocos coloridos por categoria, cada um com o desenho do
  equipamento, um interruptor de bypass com LED e um cabo aceso. Adicione, remova, mova (arraste um
  bloco, ou use as setas em telas de toque) e troque o modelo de um bloco; toda mudança vai ao vivo
  para o buffer de edição da pedaleira, e Desfazer e Refazer (Cmd/Ctrl+Z) percorrem as mudanças.
- **Knobs.** Arraste na vertical (Shift para ajuste fino), use a roda do mouse ou as setas do
  teclado, clique no valor (ou aperte Enter) para digitar um número, dê dois cliques para voltar ao
  padrão. Os valores respeitam a faixa do modelo. Os blocos AMP se vestem como o equipamento em que
  o modelo se baseia (só cores e materiais, sem logos).
- **Footswitches A-D** ficam sob a cadeia e podem ser clicados como um toque.
- **Layout.** A partir de 1280 px a página não rola: só a lista de bancos, o painel do bloco e a aba
  aberta do dock rolam. Abaixo disso, e no celular, as mesmas partes se empilham.

## O dock (Matribox II Pro)

Um dock com abas, embaixo, guarda o resto do editor.

### IA: descreva um timbre e ele vai para a pedaleira

Escreva o que quer ouvir ("timbre de base do Black Album", "mais quente, menos ganho") e o
assistente escolhe os modelos pelo equipamento real em que se baseiam, ajusta os knobs ao vivo e
lista o que mudou. Salvar continua passando pela janela de Salvar que você confirma.

![A aba IA: um pedido, a resposta do assistente e o que mudou na cadeia acima](docs/media/matribox-ai.jpg)

- Ele usa a sua própria chave de IA gratuita (Groq ou Google Gemini) ou uma paga (OpenRouter,
  Claude, OpenAI, xAI Grok, DeepSeek, Mistral, Cerebras), chamada direto do editor: sem servidor
  nosso, e as chaves ficam no seu dispositivo (ou só durante a sessão). O painel ensina a criar
  chaves gratuitas que não podem cobrar nada; nas pagas, mostra uma estimativa do custo de cada
  resposta.
- Ele **prefere os seus clones**: lê os nomes dos seus slots CLONE preenchidos e usa um no lugar do
  amp embutido quando o nome combina com o amp que a referência pede.
- Você escolhe se ele monta com ou sem simulação de cab (fone, PA ou interface, ou o retorno de FX
  de um amp).

### Clones e IRs

Transforme uma captura NAM (`.nam`) num slot CLONE (são 10) escolhendo um `.nam` (ou um `.clo` já
pronto): a conversão roda no navegador e pede confirmação antes de enviar qualquer coisa. Busque no
[TONE3000](https://www.tone3000.com) pela própria aba (entre com um código que você aprova no
site), escolha uma captura e carregue num slot CLONE. Os resultados de IR podem ser consultados ali,
mas ainda não vão para a Matribox. As IRs do usuário são listadas e renomeadas na mesma aba.

![A aba Clones e IRs](docs/media/matribox-clones.jpg)

O site precisa de uma chave publicável do TONE3000 na hora do build:
`NEXT_PUBLIC_TONE3000_CLIENT_ID` (em `apps/web/.env.local` para `npm run dev`; a variável de
repositório `TONE3000_CLIENT_ID` para a imagem de release).

### Controles

O que cada footswitch faz e quais blocos cada CTRL liga, os três quick knobs, as entradas do pedal
de expressão (bloco, parâmetro, mínimo e máximo), além de afinador, tap tempo e BPM, looper e a
bateria.

![A aba Controles](docs/media/matribox-controls.jpg)

### Backups, Global e EQ

- **Backups:** *Backup de todos os presets* baixa os 240 presets num arquivo; *Restaurar todos…*
  os grava de volta (com confirmação explícita, e por padrão os 240 são salvos antes). Todo
  salvamento faz antes o backup do slot que vai sobrescrever.
- **Global e EQ:** as opções gerais da unidade e o EQ global, desenhado como um gráfico de resposta
  em frequência com um nó arrastável por banda.

*Salvar…* abre pronto para escolher o slot, o papel no banco e o nome, diz qual preset vai ser
substituído e guarda antes uma cópia desse slot no navegador (oferecida para baixar se o salvamento falhar). *Exportar preset* baixa o
preset carregado como um `.prst` que o app da própria Sonicake abre, e *Importar preset…* grava um
`.prst` num slot que você escolhe, depois de uma confirmação e de um backup desse slot. O catálogo
de modelos vem embutido (um mapa funcional nosso dos modelos da unidade, com nomes e descrições
curtos em inglês e português, e o equipamento real em que cada um se baseia). O editor também
acompanha o que você faz na própria unidade (troca de preset, bloco ligado/desligado, knobs 1-3)
sem precisar ler.

No celular, o mesmo editor se empilha numa coluna só:

![O editor da Matribox no celular](docs/media/matribox-phone.jpg)

## A Pocket Master

A Pocket Master tem o mesmo visual de estação de trabalho: a lista de presets (Factory e User), a
cadeia, os knobs do bloco selecionado e o mesmo dock da Matribox II Pro (Clones e IRs, Controles,
IA, Backups, Global e EQ; Controles fica desativado aqui) sob as mesmas ações do cabeçalho.

![A Pocket Master no editor estilo estação de trabalho](docs/media/pocket-master.jpg)

- Encontra sozinho a pedaleira ligada: ao carregar (o navegador pede acesso ao MIDI só na primeira
  vez), quando ela é ligada depois, e de novo depois de desligada ou reiniciada. Com as duas
  pedaleiras ligadas, a Pocket Master é aberta primeiro. O Bluetooth tem botão próprio: o
  navegador exige esse clique.
- Lê o buffer de edição e edita ao vivo parâmetros, bloco ligado/desligado, modelos e ordem da
  cadeia. Reverter recarrega o preset do slot dele.
- Salva num slot de usuário (P01..P50), fazendo antes o backup do slot que vai sobrescrever (dá
  para dispensar a cada salvamento). Copia um preset guardado para outro slot.
- Backups: um preset ou todos os 50 num arquivo, restaurar, baixar, importar e apagar backups.
- Exporta e importa presets como arquivos: nossos `.json` e os `.prst` que o app da própria Sonicake
  exporta, listando o que muda antes de carregar. Os presets de que você gosta podem ficar numa
  biblioteca no navegador ou no app.
- O mesmo assistente de timbre, um interruptor do afinador, 100 presets com filtro.
- Carrega uma captura NAM (`.nam`) num slot de perfil capturado, um WAV num slot de IR do usuário, e
  busca e instala do TONE3000 de uma vez; os comentários desses slots ficam no navegador.
- Opções globais (botão de engrenagem): níveis de entrada e de USB/Bluetooth, proteção de boot,
  luz de fundo.
- Um log de SysEx (escondido por padrão) com toda mensagem enviada e recebida.

## O que funciona onde

- **Matribox II Pro, conferido na unidade do dono:** leitura dos presets, edições ao vivo
  (parâmetros, liga/desliga, modelos, adicionar, remover, mover), salvar num slot, importar e
  exportar preset inteiro, backups, volume do patch, footswitches e pedal de expressão, IRs do
  usuário e clones NAM, acompanhar os knobs, o tap tempo e o pedal de expressão da unidade, e o
  zigue-zague com um preset longo.

- **Firmware da pedaleira:** testado na **V1.3.3**. O editor lê a versão da pedaleira (aparece em
  *Opções globais*) e avisa quando é outra, que pode se comportar diferente.
- **Navegadores:** Chrome, Edge e Opera no computador, por USB. Bluetooth no Chrome e no Edge,
  conferido no Chrome do computador e no Chrome de um tablet Android (USB e Bluetooth).
- **Sem suporte:** Safari e todos os navegadores de iPhone e iPad (não têm Web MIDI); Firefox não
  foi testado. O app desktop cobre macOS, Windows e Linux sem navegador.
- **Limites do firmware da Pocket Master:** tempo (BPM) por preset, Sync e Trail em delays e
  modulações, e atribuições de footswitch por preset. A unidade ignora essas escritas, então o
  editor não as oferece (neste firmware um footswitch liga e desliga um bloco pela configuração
  Function 1/2 da própria pedaleira).

## Instalar como app

O editor web pode ser instalado como um app e depois abre sem internet, por exemplo num tablet
Android na pedaleira. No Chrome do Android, abra https://fgbona.github.io/OpenSonicX/ e escolha
*menu (⋮) > Instalar app* (ou *Adicionar à tela inicial*); no computador, o ícone de instalar à
direita da barra de endereço. Ele abre em janela própria, USB e Bluetooth funcionam como no
navegador, e os arquivos do editor ficam guardados no aparelho depois da primeira visita. O
TONE3000, o assistente de IA e a primeira conversão de NAM continuam precisando de rede, e os
seus dados (backups, chaves, configurações) ficam no armazenamento do navegador como antes.
Quando sai uma versão nova, o editor avisa e só recarrega quando você escolhe *Recarregar*
(senão, na próxima vez que abrir).

## Organização do repositório

| Caminho | O que é |
|---|---|
| `packages/core` | O protocolo SysEx em TypeScript: enquadramento, decodificação, catálogo de modelos, a conexão protegida com a pedaleira e os fluxos de salvar e backup. Sem dependência de navegador ou MIDI, então o app web e o servidor MCP o compartilham. |
| `apps/web` | O editor em Next.js. O Web MIDI roda no navegador de quem visita. |
| `apps/mcp` | Um servidor MCP: o mesmo core sobre USB MIDI nativo, para assistentes de IA. |
| `apps/desktop` | O editor como app desktop (Electron) para Linux, Windows e macOS: funciona offline e se atualiza sozinho. |
| `docs/` | Notas de design e planos (em inglês). |

## App desktop

Cada [versão](https://github.com/fgbona/OpenSonicX/releases/latest) traz instaladores:

| Sistema | Arquivo |
|---|---|
| macOS, Apple Silicon (M1 em diante) | `OpenSonicX-<versão>-mac-arm64.dmg` |
| macOS, Intel | `OpenSonicX-<versão>-mac-x64.dmg` |
| Windows | `OpenSonicX-<versão>-win-x64.exe` |
| Linux | `OpenSonicX-<versão>-linux-x86_64.AppImage` |

O app roda o mesmo editor sem navegador e sem internet; só o TONE3000 e a primeira conversão de
NAM (que baixa um arquivo de referência uma vez) precisam de rede.

- **Renomeado na 1.0.0** de *Pocket Master Editor* para *OpenSonicX*. As cópias instaladas se
  atualizam no lugar e mantêm os dados (backups, chaves, configurações); no macOS uma cópia
  atualizada mantém o nome antigo em Aplicativos.
- **O app se atualiza sozinho** em todos os sistemas: a versão nova é baixada em segundo plano e
  instalada quando você escolhe *Reiniciar agora* (ou na próxima vez que abrir o app).
- No **macOS** os builds não são notarizados (sem conta de desenvolvedor Apple). Na primeira vez,
  clique com o botão direito no app e escolha *Abrir* (ou permita em *Ajustes do Sistema >
  Privacidade e Segurança*). As atualizações seguintes não pedem nada.
- O Windows pode mostrar um aviso do SmartScreen para o instalador sem assinatura: *Mais
  informações > Executar assim mesmo*.

A partir do repositório: `npm run start -w @pocket-master/desktop` faz o build e abre o app;
`npm run dist -w @pocket-master/desktop` gera o instalador do seu sistema em
`apps/desktop/release`.

### Conexão da IA (só no app desktop)

O app desktop pode deixar um cliente de IA no mesmo computador (Claude Code, ou qualquer cliente
MCP) controlar **o editor que você tem aberto**: a IA lê e muda o mesmo preset que você vê, cada
mudança aparece na tela na hora e o Desfazer do editor volta atrás. Só o app usa a porta MIDI,
então você e a IA trabalham juntos (o servidor MCP por stdio, abaixo, abre a própria porta e não
pode dividi-la com o editor).

1. Abra o painel **Conexão da IA** no fim do editor e ligue *Permitir que um cliente de IA neste
   computador se conecte*. Fica desligada até você ligar, continua como você deixou depois de
   reiniciar, e desligar fecha o servidor na hora.
2. O painel mostra o endereço, `http://127.0.0.1:47830/mcp` (se a porta 47830 estiver ocupada o
   app usa uma porta livre e a mostra; essa porta muda no próximo início), e o token, mascarado.
3. Clique em **Copiar comando** e rode uma vez num terminal. Ele é:

   ```sh
   claude mcp add --transport http opensonicx http://127.0.0.1:47830/mcp --header "Authorization: Bearer <token>"
   ```

   Depois peça ao Claude Code algo como "deixa a Pocket Master com o timbre do Black Album".

As ferramentas são as do assistente de timbres: para a Pocket Master `get_preset`,
`list_presets`, `list_models`, `edit_preset`, `undo_edit`, `revert_preset`, `select_preset`, as de
timbres guardados e `save_preset`; para a Matribox II Pro o mesmo conjunto com o prefixo
`matribox_`, mais `matribox_build_tone`; `which_pedal` diz qual está conectada. Sem pedaleira
conectada, elas respondem com um erro dizendo isso.

**Modelo de segurança.** O servidor escuta só em 127.0.0.1, nunca na rede. Todo pedido precisa
do token (256 bits aleatórios, criado quando você liga a conexão pela primeira vez, guardado nos
dados do app, comparado em tempo constante; *Gerar outro* faz o antigo parar de funcionar na
hora). Pedidos com Host diferente de `127.0.0.1:<porta>` ou `localhost:<porta>` são recusados
(DNS rebinding), assim como qualquer pedido com cabeçalho `Origin`, que todo navegador envia e
clientes MCP não: uma página web não consegue alcançá-lo. Nenhum cabeçalho CORS é enviado, corpos
acima de 1 MiB são recusados e há limite de pedidos. Salvar num slot exige `confirm` repetindo o
rótulo do slot e depois o seu **Permitir** num diálogo do app que nomeia o slot; aí o diálogo
Salvar do editor abre preenchido, com o backup de sempre. Edições ao vivo não pedem diálogo:
você as vê e pode desfazer. O token nunca vai para os logs. Mais em [SECURITY.md](SECURITY.md).

## Usar por um assistente de IA (MCP)

> Pocket Master: leitura, edição ao vivo, reverter e salvar com backup foram conferidos numa
> pedaleira; restaurar e arquivos de preset foram conferidos numa pedaleira simulada. Matribox II
> Pro: as ferramentas de escrita foram conferidas na unidade do dono.

O `apps/mcp` deixa um assistente como o Claude ler e ajustar o seu som numa conversa ("mais ganho
no amp", "experimenta o perfil Randall", "salva isso no P12"). Ele roda no seu computador e fala
com a pedaleira por USB, então a pedaleira precisa estar ligada na máquina onde o assistente roda.
macOS e Linux (x64, arm64) são suportados.

```sh
claude mcp add opensonicx -- npx -y sonicake-opensonicx-mcp
```

O pacote é o [`sonicake-opensonicx-mcp`](https://www.npmjs.com/package/sonicake-opensonicx-mcp)
(não oficial). O nome antigo `sonicake-pocket-master-mcp` continua funcionando e é o mesmo servidor. Para outros clientes MCP, rode `npx -y sonicake-opensonicx-mcp` como servidor
stdio. A partir de um clone deste repositório, use `node apps/mcp/src/server.ts`. Feche antes a
conexão do editor web se os dois forem falar com a pedaleira ao mesmo tempo.

Ferramentas: `get_preset`, `list_presets`, `list_models`, `edit_preset`, `select_preset`,
`revert_preset`, `undo_edit`, `save_preset`, `restore_backup`, `export_preset`,
`list_preset_files`, `import_preset`, `load_ir`, `load_nam`, `tone3000_login`, `search_tone3000`,
`install_tone`, `rename_slot`, `delete_slot`, `copy_preset`, `set_tuner`, `backup_all_presets`,
`get_global_settings`, `set_global_settings`.

- Blocos, parâmetros e modelos têm os nomes da pedaleira; IRs de usuário e perfis capturados têm
  os nomes dos arquivos que você carregou. O servidor conhece o equipamento real por trás de cada
  modelo (do manual da Pocket Master), então "monta o timbre de base do Black Album no P50 e
  salva" funciona sem citar modelos. Um nome desconhecido ou ambíguo falha mostrando as opções
  válidas, e nada é enviado.
- As edições só mudam o edit buffer. `save_preset` só sobrescreve um slot de usuário com
  `confirm` repetindo esse slot (ex.: `"P12"`), e antes faz backup do slot em
  `~/.pocket-master-editor/backups`; `restore_backup` desfaz.
- `load_ir` grava um impulse response WAV de `~/.pocket-master-editor/irs` num slot de IR de
  usuário. A pedaleira não devolve um IR, então um slot ocupado só é sobrescrito quando você
  pede; guarde os WAVs que carregar.
- Capturas do [TONE3000](https://www.tone3000.com) vão direto para a pedaleira: `tone3000_login`
  faz o login com um código que você aprova no site, `search_tone3000` encontra capturas NAM de
  amp ou IRs de gabinete (para equipamentos que a pedaleira não modela) e `install_tone` baixa
  uma, converte uma captura NAM para o formato de perfil capturado da pedaleira (cerca de um
  minuto ou mais) e grava num slot de perfil, ou grava um IR num slot de IR de usuário.
  `load_nam` faz o mesmo com um `.nam` em `~/.pocket-master-editor/nams`. O login é com a sua
  própria conta do TONE3000; o pacote já traz a chave de app do editor. Para usar uma chave de app
  sua, coloque `TONE3000_CLIENT_ID=...` em `~/.pocket-master-editor/tone3000.env`. A conversão
  baixa uma vez um sinal DI de referência do repositório do SonicMaster (não faz parte deste
  projeto) e confere pelo SHA-256.
- `get_global_settings` e `set_global_settings` leem e mudam as opções gerais do aparelho (volume
  master, níveis de input/FX-rec/monitor/BT-rec, luz de fundo, proteção anti-toque na
  inicialização). Elas afetam todos os presets. O reset de fábrica só existe no editor web, atrás
  de uma confirmação digitada.
- Timbres de que você gosta podem ser guardados: diga "guarda esse timbre" e o assistente exporta
  com notas (ex.: qual disco ele imita). `list_preset_files` mostra esses arquivos, e pedir o mesmo
  timbre de novo o carrega na hora em vez de montar outra vez.
- Montar um timbre leva cerca de um minuto, quase tudo raciocínio do assistente; o lado da
  pedaleira leva uma fração de segundo por chamada (cada chamada fica registrada em
  `~/.pocket-master-editor/timings.log`). Para respostas mais rápidas, inicie a sessão com
  `claude --effort low`.
- Os arquivos de preset usam o mesmo [formato](docs/preset-file-format.md) do Exportar/Importar
  do editor web e ficam em `~/.pocket-master-editor/presets` (defina `POCKET_MASTER_HOME` para
  mudar as duas pastas). O servidor só lê e grava arquivos dentro dessas pastas.
- Arquivos `.prst` exportados pelo próprio app da Sonicake também podem ser importados, aqui e no
  Importar preset do editor web.
- **Matribox II Pro:** o mesmo servidor lê e edita uma Matribox II Pro.
  `which_pedal` diz qual pedaleira está ligada. Leitura: `matribox_get_preset`,
  `matribox_list_presets`, `matribox_list_models`, `matribox_list_irs`, `matribox_list_captures`.
  Edição ao vivo do preset carregado: `matribox_set_param`, `matribox_set_module_on`,
  `matribox_set_model`, `matribox_add_block`, `matribox_remove_block`, `matribox_move_block`,
  `matribox_select_preset`, e `matribox_build_tone`, que monta uma cadeia inteira numa chamada
  ("timbre de base do Appetite for Destruction"), escolhendo os modelos pelo equipamento real em
  que se baseiam. `matribox_save_preset` grava com `confirm` repetindo o slot (ex.: `"58D"`) depois
  de um backup em `~/.pocket-master-editor/backups`. Presets inteiros: `matribox_export_preset`
  grava o preset carregado ou um slot como `.prst` (o formato do app da Sonicake) em
  `~/.pocket-master-editor/presets/matribox`, `matribox_import_preset` grava um num slot
  que você confirma, e `matribox_restore_backup` devolve um backup ao slot dele.
  `matribox_backup_all_presets` guarda os 240 presets num arquivo em `~/.pocket-master-editor/backups`
  e `matribox_restore_all_presets` os grava de volta (`confirm: "ALL"`; os 240 são salvos antes,
  a menos que `backup: false`). A pedaleira só mostra o que um slot guarda depois de carregá-lo,
  então essas ferramentas carregam um slot por vez: as edições não salvas do preset carregado se
  perdem. Importar e
  restaurar mandam o preset inteiro numa escrita só, como o app oficial faz (cadeia, parâmetros,
  atribuições dos knobs, do pedal de expressão e dos footswitches, volume e andamento), e a
  pedaleira já guarda no slot; antes é feito o backup do slot. A escrita do app oficial foi
  conferida numa pedaleira, e a nossa (os mesmos dados, sem compressão) também.
  Controles ao vivo:
  `matribox_get_assignments`, `matribox_set_volume`, `matribox_assign_footswitch`,
  `matribox_assign_expression`, `matribox_set_expression_range` (decodificados do app oficial), e
  os MIDI Control Changes do manual `matribox_tuner`, `matribox_tap_tempo`, `matribox_set_bpm`,
  `matribox_looper`, `matribox_drum`, `matribox_ctrl`, `matribox_quick_knob` (no canal MIDI da
  unidade, 1 por padrão; o MIDI In Source dela precisa incluir USB). A lista de modelos vem embutida.
  `matribox_load_ir` carrega um WAV de `~/.pocket-master-editor/irs` no slot de IR do usuário
  1..20, convertido como o editor oficial faz e refeito byte a byte a partir dos envios dele;
  `confirm` repete `IR<slot>` e um slot ocupado só é sobrescrito com `replace: true`. `matribox_upload_clone`
  grava uma captura NAM (achada com `search_tone3000`, ou um `.nam` em
  `~/.pocket-master-editor/nams`) num slot CLONE, convertida e conferida antes; `confirm` repete
  `CLONE<slot>` e um slot ocupado só é sobrescrito com `replace: true`. Também existem
  `matribox_set_drums`, `matribox_assign_ctrl`, `matribox_assign_quick_knob`,
  `matribox_set_footswitch_function` e `matribox_rename_ir`. Veja [docs/matribox.md](docs/matribox.md).

## Protocolo

O formato das mensagens segue o [`docs/PROTOCOL.md`](https://github.com/voronkovd/pocket-master-mcp/blob/main/docs/PROTOCOL.md)
do pocket-master-mcp (MIT). A implementação aqui foi escrita do zero. Capturas reais de uma
unidade V1.3.3 ficam em `packages/core/test/fixtures` e são a referência que os testes conferem.

## Versões

Cada versão é uma tag do git, uma [release no GitHub](https://github.com/fgbona/OpenSonicX/releases)
e uma imagem de contêiner no GitHub Container Registry. As mudanças ficam no
[CHANGELOG.md](CHANGELOG.md) (em inglês). A partir da 1.0 o projeto segue versionamento semântico:
o contrato das ferramentas MCP e o formato dos arquivos de preset só mudam numa versão major; as
versões abaixo da 1.0 eram prévias.

## Contribuir

Contribuições são bem-vindas. Leia antes o [CONTRIBUTING.md](CONTRIBUTING.md) (em inglês); o mais
útil que você pode mandar é uma captura de SysEx da sua própria unidade.

## Créditos e licença

MIT, veja [LICENSE](LICENSE). O catálogo de modelos vem do pocket-master-mcp, que o derivou do
[PocketEdit](https://github.com/suckyble/PocketEdit); veja [NOTICE](NOTICE). Sem vínculo com a
Sonicake.

Baseado em: os nomes de equipamentos reais mostrados ao lado dos modelos da Matribox ("Baseado
em …") e nas descrições deles são marcas dos seus donos, usadas só para descrever o som que cada
modelo busca. Este projeto não tem vínculo com eles, nem endosso deles.
