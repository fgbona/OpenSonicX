# OpenSonicX

[![Página do projeto](https://img.shields.io/badge/P%C3%A1gina%20do%20projeto-fgbona.github.io%2FOpenSonicX-FF8A00?logo=googlechrome&logoColor=white)](https://fgbona.github.io/OpenSonicX/about) [![Downloads](https://img.shields.io/endpoint?url=https%3A%2F%2Ffgbona.github.io%2FOpenSonicX%2Fdownloads.json)](https://github.com/fgbona/OpenSonicX/releases) [![Latest release](https://img.shields.io/github/v/release/fgbona/OpenSonicX?label=release)](https://github.com/fgbona/OpenSonicX/releases/latest) [![CI](https://github.com/fgbona/OpenSonicX/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/fgbona/OpenSonicX/actions/workflows/ci.yml) [![Stars](https://img.shields.io/github/stars/fgbona/OpenSonicX?style=flat)](https://github.com/fgbona/OpenSonicX/stargazers) [![License](https://img.shields.io/github/license/fgbona/OpenSonicX)](LICENSE) [![Sponsor](https://img.shields.io/badge/Sponsor-EA4AAA?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/fgbona) [![Buy me a coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-FFDD00?logo=buymeacoffee&logoColor=black)](https://www.buymeacoffee.com/fgbona)

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white) ![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=61DAFB) ![Next.js](https://img.shields.io/badge/Next.js-000000?logo=nextdotjs&logoColor=white) ![Node.js](https://img.shields.io/badge/Node.js-5FA04E?logo=nodedotjs&logoColor=white) ![Electron](https://img.shields.io/badge/Electron-47848F?logo=electron&logoColor=white) ![Playwright](https://img.shields.io/badge/Playwright-2EAD33?logo=playwright&logoColor=white) ![Biome](https://img.shields.io/badge/Biome-60A5FA?logo=biome&logoColor=white) ![Turborepo](https://img.shields.io/badge/Turborepo-EF4444?logo=turborepo&logoColor=white) ![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white) ![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-2088FF?logo=githubactions&logoColor=white) ![MCP](https://img.shields.io/badge/MCP-000000?logo=modelcontextprotocol&logoColor=white)

[English](README.md) · **Português**

**[Página do projeto](https://fgbona.github.io/OpenSonicX/about)** (abre no idioma do seu navegador)

Editor livre e de código aberto para pedaleiras Sonicake: no navegador, como app desktop e como
servidor MCP, para um assistente de IA montar na pedaleira o timbre que você descrever.

- **Sonicake Matribox II Pro**: o editor completo no estilo estação de trabalho, com cadeia de
  sinal, knobs, 240 presets, assistente de timbre, seus próprios clones NAM, controles e backups
  ([docs/matribox.md](docs/matribox.md), em inglês).
- **Sonicake Pocket Master**: editor completo, por USB MIDI ou Bluetooth.
- **Sonicake Smart Box**: suporte oficial desde a 2.0: edições ao vivo, presets, ajustes globais, slots
  de IR e captura (apagar um slot e restaurar a fábrica pedem que se digite antes o rótulo do
  slot ou RESET), TONE3000 e o assistente de tom ([docs/smart-box.md](docs/smart-box.md), em inglês).
- **Em breve:** Sonicake Matribox e Matribox II.

## Início rápido

- **Navegador:** abra https://fgbona.github.io/OpenSonicX/ no Chrome, Edge ou Opera e ligue a
  pedaleira. Sem driver e sem botão Conectar: o editor reconhece qual pedaleira é e carrega os
  presets dela.
- **App desktop:** baixe da [última versão](https://github.com/fgbona/OpenSonicX/releases/latest)
  para macOS, Windows e Linux ([detalhes](#app-desktop)).
- **Assistente de IA:** `claude mcp add opensonicx -- npx -y sonicake-opensonicx-mcp`
  ([detalhes](#usar-por-um-assistente-de-ia-mcp)).

![A Matribox II Pro no editor estilo estação de trabalho: lista de presets, cadeia de sinal e os knobs do bloco selecionado](docs/media/matribox.jpg)

Não oficial: sem vínculo com a Sonicake nem endosso dela. Nomes de produtos são marcas dos seus
donos, usados só para descrever o equipamento modelado.

> **Status: 2.5.** O editor da Pocket Master é estável: leitura, edição ao vivo e salvar foram
> conferidos numa pedaleira real, no computador e num tablet Android (USB e Bluetooth). Todo
> salvamento faz backup do slot que vai sobrescrever, a menos que você dispense isso naquele
> salvamento. O editor da Matribox II Pro também é estável: cada recurso
> foi conferido numa unidade real, leitura, edição ao vivo, salvar, backups, IRs, clones,
> controles e o assistente de IA. A Smart Box tem suporte oficial desde a 2.0, inclusive apagar slot
> e restaurar a fábrica. As capturas de tela daqui foram feitas com pedaleiras simuladas.

### Novidades da 2.5

- **Celular e tablet: todo painel a um toque.** Clones e IRs, Praticar, MIDI, IA, Backups e Global são abas numa barra no
  rodapé da tela, em vez de uma página comprida.
- **Nada cortado em tela pequena**: o EQ global da Matribox II Pro cabe no celular, e a configuração do controlador MIDI
  cabe no tablet. No tablet, os botões têm a mesma área de toque grande do celular.
- **Restaurar fábrica recolhido** em *Avançado*, nas Opções globais (Pocket Master e Smart Box).
- **Smart Box pelo MCP**: um assistente renomeia um slot de IR ou de captura e instala um timbre do TONE3000.
- **Matribox II Pro pelo MCP**: um assistente lê os ajustes globais e o EQ global (não os altera).

As ferramentas novas do MCP e o layout de celular foram testados com pedaleiras simuladas; a conferência nas unidades reais
e num celular real ainda está em aberto.

### Novidades da 2.4

- **Looper e metrônomo pelo MCP** na Pocket Master e na Smart Box: um assistente grava, soma camadas, toca e apaga um
  loop, e liga um metrônomo com dez compassos. Apagar um loop pede confirmação.
- **Smart Box: modo Preset e modo Stomp** dos footswitches, pela aba Controles.
- **Smart Box: FS1 e FS2 aparecem na tela na hora**: um bloco ligado ou desligado na unidade, no modo Stomp, não espera
  mais uma releitura.

### Novidades da 2.3

- **Uma aba Praticar em todas as pedaleiras**: o looper nas três, um metrônomo com dez compassos na Pocket Master e na
  Smart Box, e o andamento e a bateria na Matribox II Pro.
- **Smart Box: tap tempo e o acionamento de FS1 / FS2**, pelo editor.
- **Smart Box pelo MCP**: um assistente também liga o afinador, lê e muda os ajustes globais, carrega um IR ou uma
  captura NAM e copia um preset.
- **Mais espaço para a cadeia e o painel do bloco**: cabeçalho em uma linha (Copiar, Exportar, Importar, Converter,
  Afinador e Opções globais ficam no *⋯*), dock mais baixo e tabela MIDI fechada no início.

### Novidades da 2.2.1

- **Matribox II Pro: as abas EXP dizem quando cada modo do pedal toca** (o modo A é o estado normal, o modo B liga com a chave da ponta, o EXP 2 é um segundo pedal).
- **O assistente da Matribox lista e carrega presets** (`list_presets`, `select_preset`; `matribox_select_preset` na conexão de IA do app desktop).
- **Renomeie uma captura CLONE no lugar**, no editor e com a ferramenta MCP `matribox_rename_clone`.
- **Mova ou troque capturas CLONE entre slots**, e os presets que as tocam acompanham; o editor guarda uma cópia local de cada captura que grava.
- **Um índice de uso dos clones**: o editor lembra qual preset toca qual CLONE, então a janela de mover abre na hora (com *Varrer de novo*).
- **Slots de CLONE e de IR de usuário em janelas com duas tabelas**, com um resumo nos painéis.
- **Com todos os slots CLONE ocupados, você escolhe qual sobrescrever.**
- **O wah de um timbre montado fica ligado ao pedal de expressão**, nos assistentes e na conexão MCP.

### Novidades da 2.2

- **Um papel de preset CRUNCH**, em amarelo, entre CLEAN e RHY: um nome terminado em `-CRUNCH` mostra o chip,
  e os diálogos de salvar têm um botão CRUNCH, como os outros papéis.
- **Matribox II Pro: a janela "Configurações do preset…"**, como a do editor oficial, aberta
  pelo cabeçalho do preset. Tem as chaves CTRL 1-4 e o CTRL do preset (os blocos que cada uma liga e desliga),
  EXP 1 modo A, EXP 1 modo B e EXP 2, os knobs rápidos e os footswitches (toque, segurar, os pares
  A+B / B+C / C+D e Reset). O CTRL do preset, o segurar do footswitch, os pares e o Reset foram conferidos
  numa unidade real.

### Novidades da 2.1

- **Meus instrumentos** para o assistente: guarde suas guitarras e escolha uma; elas vão junto nos backups em JSON.
- **Um tipo de captura por slot CLONE da Matribox** (só amp, rig completo, pedal): rig completo é recusado no retorno de efeitos de um ampli.
- **O seletor de modelo pago** recomenda o modelo mais novo, marca cada um como melhor para timbres, equilibrado ou leve,
  e troca um modelo que o provedor aposentou.
- **O assistente da Matribox vê o Volume do Patch, o BPM e o EQ Global** e pode ajustar o volume e o BPM
  (o BPM precisa do Global Tempo ligado).
- **O chat mostra a etapa atual** enquanto o assistente trabalha.
- **MCP:** `set_rig` e `matribox_set_capture_kind` dizem ao assistente como você toca e o que cada captura guarda.
- **O provedor DeepSeek foi removido.**

### Novidades da 2.0

- **A Smart Box tem suporte oficial.** Apagar um slot de IR ou captura e a
  restauração de fábrica estão liberados, cada um com confirmação digitada (o rótulo do slot ou `RESET`).
- **Backups dizem de qual pedaleira vieram**, com o filtro "Este pedal / Todos os pedais".
- **Restaurar mostra "O que muda"**: troca de modelo mais os parâmetros que o modelo antigo e o novo têm em comum.
- **Parâmetros de lista viram um menu só**, com legenda descritiva ("Voicing: Cool/Hot"), em todas as pedaleiras.
- **Menus de CAB da Matribox mostram referências de equipamentos reais** ("Baseado em …").

Os detalhes dos recursos estão em [docs/features.md](docs/features.md) (em inglês).

## A estação de trabalho

Uma tela fixa, tema escuro "de palco" por padrão, como uma estação de multi-efeitos (HX Edit,
Axe-Edit); a pedaleira continua sendo a fonte da verdade.

- Lista de presets com marcas de sincronia e edição, cadeia de blocos (adicionar, remover, mover,
  trocar modelo, bypass) e knobs, tudo ao vivo na pedaleira, com Desfazer e Refazer. **Organizar…** reordena os slots.
- Ações do cabeçalho: Ler, Reverter, Salvar…, Copiar…, Exportar (o `.prst` oficial da Sonicake, igual em
  todas as pedaleiras), Importar (`.prst` ou `.json`, até de outra pedaleira: é convertido num passo
  só e o relatório diz o que foi aproximado), **Converter preset
  para…**, Afinador e Opções globais.
- Footswitches A-D sob a cadeia; no celular tudo empilha numa coluna:

![O editor da Matribox no celular](docs/media/matribox-phone.jpg)

## O dock (Matribox II Pro)

Um dock com abas na parte de baixo guarda o resto do editor:

### IA: descreva um timbre e ele vai para a pedaleira

Digite "timbre de base do Black Album" ou "mais quente, menos ganho"; o assistente escolhe os
modelos pelo equipamento real e ajusta os knobs ao vivo, com a sua própria chave de IA.

![A aba IA: um pedido, a resposta do assistente e o que mudou na cadeia acima](docs/media/matribox-ai.jpg)

### Clones e IRs

Transforme uma captura NAM num slot CLONE, busque no [TONE3000](https://www.tone3000.com) e
gerencie IRs de usuário. Renomeie e mova capturas CLONE pela janela *Slots de clone…*.

![A aba Clones e IRs](docs/media/matribox-clones.jpg)

### Praticar e configurações do preset

A aba Praticar tem o looper, o tap tempo e a bateria lado a lado (o afinador fica no cabeçalho); na Pocket Master e
na Smart Box, o looper e um metrônomo. A janela
**Configurações do preset…** (pelo cabeçalho do preset) tem as chaves CTRL e CTRL do preset, pedal de expressão,
knobs rápidos e footswitches.

![A janela Configurações do preset da Matribox, aba Footswitches](docs/media/matribox-controls.jpg)

### Backups, Global e EQ

Backup e restauração dos 240 presets (todo salvamento faz backup do slot antes). Os backups levam
o rótulo da pedaleira, com o filtro "Este pedal / Todos os pedais". Ao restaurar, o editor mostra o
que muda antes de você confirmar: troca de modelo mais os parâmetros em comum. Opções globais e EQ global.

## A Pocket Master

O mesmo visual e o mesmo dock (Controles fica desativado). Acha a pedaleira sozinho, edita ao vivo,
salva em P01..P50 com backup, importa e exporta `.json` e `.prst` da Sonicake, carrega capturas
NAM e IRs, e tem opções globais e um log SysEx.

![A Pocket Master no editor estilo estação de trabalho](docs/media/pocket-master.jpg)

## Mais telas

| | |
|---|---|
| ![A Smart Box no editor estilo estação de trabalho, em sincronia com a pedaleira](docs/media/smart-box.jpg) | ![A aba Controles da Smart Box: blocos do FS1 e FS2 e a entrada EXP / FS](docs/media/smart-box-controls.jpg) |
| **Smart Box**: a mesma estação, com os modelos dela. | **Controles da Smart Box:** blocos no FS1 e FS2 (até 3 cada) e a entrada EXP / FS. |
| ![A aba MIDI com "Configurar meu controlador" preenchida para um controlador de quatro botões: preset acima, preset abaixo, FX1 e FX2](docs/media/midi-controller.jpg) | ![O diálogo de importação mostrando "Preset convertido de Matribox II Pro para Pocket Master" com a lista do que muda](docs/media/import-converted.jpg) |
| **Aba MIDI:** diga o que o seu controlador de 4 botões envia e ela mostra o CC e o SysEx de cada botão. | **Importar:** o arquivo de outra pedaleira é convertido num passo, com um relatório do que foi aproximado. |
| ![A barra de ferramentas com o botão Usar Bluetooth ao lado do indicador USB](docs/media/toolbar-bluetooth.jpg) | ![O editor da Pocket Master no celular](docs/media/pocket-master-phone.jpg) |
| **Usar Bluetooth** aparece ao lado do indicador USB quando o navegador suporta. | **Celular:** o editor empilha numa coluna. |

## O que funciona onde

- **Firmware:** testado na **V1.3.3** (Pocket Master), **V1.0.6** (Smart Box) e **V1.2.2** (Matribox II Pro); o editor lê a versão e avisa se for outra.
- **Navegadores:** Chrome, Edge e Opera no computador, por USB; Bluetooth no Chrome e no Edge. Sem
  suporte: Safari e qualquer navegador no iPhone e iPad (sem Web MIDI); Firefox não foi testado. O
  app desktop cobre macOS, Windows e Linux sem navegador.
- O que foi conferido em unidades reais e os limites do firmware da Pocket Master:
  [docs/features.md](docs/features.md#what-works-where) (em inglês).

## Instalar como app

O editor web pode ser instalado como um app e depois abre sem internet, por exemplo num tablet
Android na pedaleira: no Chrome do Android abra https://fgbona.github.io/OpenSonicX/ e escolha
*menu (⋮) > Instalar app*; no computador, o ícone de instalar na barra de endereço. USB e
Bluetooth funcionam como no navegador; TONE3000, o assistente de IA e a primeira conversão de NAM
continuam precisando de rede. Quando sai uma versão nova, o editor avisa e só recarrega quando
você escolhe *Recarregar*.

## Rodar localmente com Docker

`docker compose up --build` serve o editor em http://localhost:3000 (só em localhost; o Web MIDI
exige localhost ou https).

## Organização do repositório

| Caminho | O que é |
|---|---|
| `packages/core` | O protocolo SysEx em TypeScript: enquadramento, decodificação, catálogo de modelos, a conexão protegida com a pedaleira e os fluxos de salvar e backup. Sem dependência de navegador nem MIDI, então o app web e o servidor MCP o compartilham. |
| `apps/web` | O editor em Next.js. O Web MIDI roda no navegador de quem visita. |
| `apps/mcp` | Um servidor MCP: o mesmo core sobre USB MIDI nativo, para assistentes de IA ([README](apps/mcp/README.md), em inglês). |
| `apps/desktop` | O editor como app desktop (Electron) para Linux, Windows e macOS: funciona offline e se atualiza sozinho. |
| `docs/` | Guia de recursos, notas por pedaleira, notas de design e planos (em inglês). |

## App desktop

Cada [versão](https://github.com/fgbona/OpenSonicX/releases/latest) traz instaladores:

| Sistema | Arquivo |
|---|---|
| macOS, Apple Silicon (M1 em diante) | `OpenSonicX-<versão>-mac-arm64.dmg` |
| macOS, Intel | `OpenSonicX-<versão>-mac-x64.dmg` |
| Windows | `OpenSonicX-<versão>-win-x64.exe` |
| Linux | `OpenSonicX-<versão>-linux-x86_64.AppImage` |

Roda o mesmo editor sem internet e se atualiza sozinho; a janela redimensiona e entra em tela cheia. O Windows pode mostrar um aviso
do SmartScreen: *Mais informações > Executar assim mesmo*. Mais detalhes (renomeação, build a
partir do repositório): [docs/desktop.md](docs/desktop.md) (em inglês).

### Abrindo o app no macOS pela primeira vez

O app não é assinado com um Apple Developer ID pago (é de código aberto e compilado pelo GitHub
Actions a partir deste repositório), então o macOS o bloqueia na primeira vez:

1. Abra o app uma vez; o macOS bloqueia.
2. Logo em seguida, abra *Ajustes do Sistema > Privacidade e Segurança* e desça até o fim da página: o aviso do OpenSonicX aparece lá, por pouco tempo, com o botão *Abrir Mesmo Assim*. Clique nele e confirme.
3. Ou rode `xattr -dr com.apple.quarantine /Applications/OpenSonicX.app` no Terminal.

### Conexão da IA (só no app desktop)

O app desktop pode deixar um cliente de IA no mesmo computador (Claude Code, ou qualquer cliente
MCP) controlar **o editor que você tem aberto**: cada mudança aparece na tela na hora e o Desfazer
volta atrás. Fica desligada até você ligar no painel **Conexão da IA**, escuta só em 127.0.0.1 e
exige um token. Passo a passo, ferramentas e modelo de segurança:
[docs/desktop.md](docs/desktop.md#ai-connection-desktop-app-only) e [SECURITY.md](SECURITY.md).

## Usar por um assistente de IA (MCP)

Fale com a sua pedaleira pelo Claude ou outro cliente MCP ("mais ganho no amp", "monta o timbre de
base do Black Album no P50 e salva"). Roda no seu computador e fala por USB com uma Pocket Master,
uma Smart Box ou uma Matribox II Pro.

```sh
claude mcp add opensonicx -- npx -y sonicake-opensonicx-mcp
```

Documentação completa (ferramentas, segurança, outros clientes, TONE3000, arquivos, em inglês):
[apps/mcp/README.md](apps/mcp/README.md).
Para proteger timbres que importam, defina `OPENSONICX_PROTECTED_SLOTS` (por exemplo `P01-P04`): o
servidor passa a recusar a escrita nesses slots. É opcional; sem ela, nenhum slot é protegido.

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
