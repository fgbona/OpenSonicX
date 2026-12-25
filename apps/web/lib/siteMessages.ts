/**
 * The texts of the project page (app/about), in English and Portuguese (Brazil). They follow
 * README.md and README.pt-BR.md; merged into the editor's messages (lib/messages.ts), so the
 * same language detection and switch apply and the same placeholder test covers them.
 */
export const siteEn = {
  'site.title': 'OpenSonicX: free open-source editor for Sonicake pedals',
  'site.description':
    'OpenSonicX is a free, open-source editor for the Sonicake Matribox II Pro, Pocket Master and Smart Box, in the browser, as a desktop app and as an MCP server for AI assistants.',
  'site.skip': 'Skip to the content',
  'site.nav': 'Project page',
  'site.hero.eyebrow': 'Open source · Free · MIT',
  'site.hero.title': 'The editor for your Sonicake pedal',
  'site.hero.lead': 'Free, open-source editor for Sonicake guitar pedals: in the browser, as a desktop app, and as an MCP server so an AI assistant can build the tone you describe on the pedal.',
  'site.hero.note': 'No driver and no Connect button: open the page in Chrome, Edge or Opera and plug the pedal in. The editor recognises which pedal it is and loads its presets.',
  'site.hero.alt': 'The Matribox II Pro in the workstation editor: preset list, signal chain and the selected block’s knobs',
  'site.cta.open': 'Open the editor',
  'site.cta.github': 'GitHub',
  'site.cta.releases': 'Desktop installers',
  'site.cta.install': 'Docker & MCP',
  'site.chip.usb': 'USB MIDI',
  'site.chip.ble': 'Bluetooth',
  'site.chip.desktop': 'macOS · Windows · Linux',
  'site.chip.mcp': 'MCP server',
  'site.shots': 'Screenshots are taken against simulated pedals.',
  'site.work.title': 'A workstation, not a settings page',
  'site.work.lead': 'One fixed screen in a dark “stage” theme (a light theme is one button away). The pedal stays the source of truth.',
  'site.work.chain.title': 'Signal chain',
  'site.work.chain.text':
    'A pedalboard of blocks coloured by category, each with an LED bypass switch and a lit cable. Add, remove, move and change the model of a block; every change goes live to the pedal, and Undo and Redo step through them.',
  'site.work.knobs.title': 'Knobs',
  'site.work.knobs.text': 'Drag vertically (Shift for fine), scroll the wheel, use the arrow keys, click the value to type a number, double-click to reset. Values are clamped to the model’s range.',
  'site.work.sync.title': 'Always in sync',
  'site.work.sync.text': 'A preset display shows whether you are in sync with the pedal or edited and not stored in its slot; amber dots mark every edited preset, block and knob.',
  'site.work.safe.title': 'Safe saves',
  'site.work.safe.text':
    'Save opens ready to pick the slot, its bank role and the name, says which preset it replaces, and keeps a copy of that slot first; whole-unit backups and restores are one click away. Convert preset to… rebuilds the loaded preset for the other pedal and lists, block by block, what was kept, approximated or left out; importing another pedal’s file converts it on the spot and opens the usual import dialog. Organize reorders slots for a setlist: backups first, each slot written and read back.',
  'site.dock.title': 'The rest of the editor sits in a dock',
  'site.dock.badge': 'Matribox II Pro',
  'site.ai.title': 'Describe a tone, get it on the pedal',
  'site.ai.text':
    'Type what you want to hear (“Black Album rhythm tone”, “warmer, less gain”) and the assistant picks the models by the real gear they are based on, sets the knobs live and lists what changed. Saving still goes through the Save dialog you confirm.',
  'site.ai.b1': 'It prefers your own clones when a name matches the amp the reference calls for.',
  'site.ai.b2': 'You choose whether it builds with or without cab simulation, and without it the assistant never turns a cab or IR on.',
  'site.ai.b3':
    'It runs on your own free AI key (Groq or Google Gemini) or a paid one, with the newest model recommended, and it knows your instruments, your clones and their capture types. On the Matribox it can also list and load presets.',
  'site.ai.alt': 'The AI tab: a request, the assistant’s answer and what changed in the chain above',
  'site.clones.title': 'Clones & IRs',
  'site.clones.text':
    'Turn a NAM capture (.nam) into a CLONE slot: the conversion runs in the browser and asks for confirmation before anything is sent. Search TONE3000 from the tab and load a capture. CLONE captures can be renamed and moved between slots, and the presets that play them follow. User IRs are listed and renamed in the same tab.',
  'site.clones.alt': 'The Clones & IRs tab',
  'site.controls.title': 'Practice and preset settings',
  'site.controls.text':
    'The Preset settings window, like the official editor’s: what each footswitch does (tap, hold, the A+B, B+C and C+D pairs, Reset) and which blocks each CTRL and the Preset CTRL switch, the three quick knobs and the expression pedal entries (block, parameter, min and max). The Practice tab has the looper, tap tempo and BPM, and the drum machine; on the Pocket Master and the Smart Box, the looper and a metronome. The tuner is in the header.',
  'site.controls.alt': 'The Preset settings window, Footswitches tab',
  'site.backups.title': 'Backups, Global & EQ',
  'site.backups.text':
    'Back up all 240 presets in one file and restore them, or restore, download or delete the backup of a single slot from the list kept in the browser; backups are labelled per pedal (with a “This pedal / All pedals” filter), and restoring shows what changes before you confirm, including the parameters shared by a changed model. The device-wide options and the global EQ are drawn as a frequency-response graph with a draggable node per band.',
  'site.phone.title': 'Fits a phone and the pedalboard',
  'site.phone.text':
    'On a phone or a tablet the same editor stacks into one column, with its panels as tabs at the bottom of the screen. The web editor also installs like an app and then opens without an internet connection, for example on an Android tablet on the pedalboard.',
  'site.phone.alt': 'The Matribox editor on a phone',
  'site.pedals.title': 'Supported pedals',
  'site.pedals.mb.name': 'Sonicake Matribox II Pro',
  'site.pedals.mb.status': 'Stable',
  'site.pedals.mb.text':
    'The full workstation editor, with a signal chain, knobs, 240 presets, a tone assistant, your own NAM clones, controls and backups. Reading, live editing, saving and uploads are checked on a real pedal.',
  'site.pedals.pm.name': 'Sonicake Pocket Master',
  'site.pedals.pm.status': 'Stable',
  'site.pedals.pm.text': 'Full editor over USB MIDI or Bluetooth. Reading, live editing and saving are checked on a real pedal, on a computer and on an Android tablet. Tested with firmware V1.3.3.',
  'site.pedals.pm.alt': 'The Pocket Master in the workstation editor',
  'site.pedals.sb.name': 'Sonicake Smart Box',
  'site.pedals.sb.status': 'Supported',
  'site.pedals.sb.text':
    'The same editor as the Pocket Master, with the Smart Box’s own models: live edits, presets (the official .prst and .json), tap tempo, a Practice tab with the looper and a metronome, a Controls tab with the footswitches (their blocks and the Preset or Stomp mode) and the EXP / FS jack, IR and captures, TONE3000 and the tone assistant, each write read back from the unit. Deleting a slot and the factory reset ask you to type the slot’s label or RESET first. Tested with firmware V1.0.6.',
  'site.pedals.soon.status': 'Coming soon',
  'site.pedals.soon.name': 'Sonicake Matribox and Matribox II',
  'site.pedals.soon.text':
    'Planned. Meanwhile, every supported pedal has a MIDI tab that shows its MIDI implementation and helps set up a controller; a USB pedal can switch to Bluetooth from the toolbar, and the editor works on a phone.',
  'site.pedals.browsers':
    'Chrome, Edge and Opera on a computer over USB; Bluetooth in Chrome and Edge. Not supported: Safari and every browser on iPhone and iPad (no Web MIDI there). The desktop app covers macOS, Windows and Linux without a browser.',
  'site.privacy.title': 'Your keys stay with you',
  'site.privacy.text':
    'The AI assistant runs on your own key, called straight from the editor: no server of ours, and keys stay on your device (or only for the session). Your backups and settings stay in the browser’s storage. TONE3000, the AI assistant and the first NAM conversion are the only things that need the network.',
  'site.get.title': 'Get it',
  'site.get.web.title': 'In the browser',
  'site.get.web.text': 'Nothing to install. Open the editor in Chrome, Edge or Opera and plug the pedal in; one already plugged in when the app opened is read without a replug.',
  'site.get.desktop.title': 'Desktop app',
  'site.get.desktop.text':
    'Installers for macOS (Apple Silicon and Intel), Windows and Linux. It works offline and updates itself. macOS builds are ad-hoc signed, not notarized: the first time, open System Settings > Privacy & Security and click Open Anyway. The window resizes and goes full screen.',
  'site.get.mcp.title': 'MCP server',
  'site.get.mcp.text':
    'Lets an assistant such as Claude read and tweak your sound in conversation. It runs on your computer and talks to the pedal over USB (macOS and Linux). It can also refuse to write the slots you choose (opt-in, through OPENSONICX_PROTECTED_SLOTS; none are protected by default).',
  'site.get.docker.title': 'Docker',
  'site.get.docker.text': 'From a clone of the repository, this serves the editor on localhost:3000 with a hardened runtime.',
  'site.get.copy': 'Copy',
  'site.get.copied': 'Copied.',
  'site.get.cmd': 'Command',
  'site.oss.title': 'Open source',
  'site.oss.text': 'MIT licensed. Contributions are welcome; the most useful thing you can send is a SysEx capture from your own unit.',
  'site.oss.license': 'License',
  'site.oss.contribute': 'Contributing',
  'site.oss.changelog': 'Changelog',
  'site.oss.coffee': 'Buy me a coffee',
  'site.credits.title': 'Credits',
  'site.credits.text': 'The model catalog comes from pocket-master-mcp, which derived it from PocketEdit; see the NOTICE file.',
  'site.legal.unofficial': 'Unofficial: not affiliated with or endorsed by Sonicake. Product names are trademarks of their owners, used only to describe the modeled gear.',
  'site.legal.based':
    'The names of real gear shown next to the Matribox models (“Based on …”) and in their descriptions are trademarks of their owners, used only to describe the sound each model aims at. This project has no affiliation with them, and they do not endorse it.',
} as const;

export const sitePt: Record<keyof typeof siteEn, string> = {
  'site.title': 'OpenSonicX: editor livre e de código aberto para pedaleiras Sonicake',
  'site.description':
    'O OpenSonicX é um editor livre e de código aberto para a Sonicake Matribox II Pro, a Pocket Master e a Smart Box, no navegador, como app desktop e como servidor MCP para assistentes de IA.',
  'site.skip': 'Pular para o conteúdo',
  'site.nav': 'Página do projeto',
  'site.hero.eyebrow': 'Código aberto · Grátis · MIT',
  'site.hero.title': 'O editor da sua pedaleira Sonicake',
  'site.hero.lead':
    'Editor livre e de código aberto para pedaleiras Sonicake: no navegador, como app desktop e como servidor MCP, para um assistente de IA montar na pedaleira o timbre que você descrever.',
  'site.hero.note': 'Sem driver e sem botão Conectar: abra a página no Chrome, Edge ou Opera e ligue a pedaleira. O editor reconhece qual pedaleira é e carrega os presets dela.',
  'site.hero.alt': 'A Matribox II Pro no editor estilo estação de trabalho: lista de presets, cadeia de sinal e os knobs do bloco selecionado',
  'site.cta.open': 'Abrir o editor',
  'site.cta.github': 'GitHub',
  'site.cta.releases': 'Instaladores desktop',
  'site.cta.install': 'Docker e MCP',
  'site.chip.usb': 'USB MIDI',
  'site.chip.ble': 'Bluetooth',
  'site.chip.desktop': 'macOS · Windows · Linux',
  'site.chip.mcp': 'Servidor MCP',
  'site.shots': 'As capturas de tela foram feitas com pedaleiras simuladas.',
  'site.work.title': 'Uma estação de trabalho, não uma tela de ajustes',
  'site.work.lead': 'Uma tela fixa no tema escuro “de palco” (o tema claro está a um botão de distância). A pedaleira continua sendo a fonte da verdade.',
  'site.work.chain.title': 'Cadeia de sinal',
  'site.work.chain.text':
    'Uma pedalboard de blocos coloridos por categoria, cada um com um interruptor de bypass com LED e um cabo aceso. Adicione, remova, mova e troque o modelo de um bloco; toda mudança vai ao vivo para a pedaleira, e Desfazer e Refazer percorrem as mudanças.',
  'site.work.knobs.title': 'Knobs',
  'site.work.knobs.text':
    'Arraste na vertical (Shift para ajuste fino), use a roda do mouse ou as setas do teclado, clique no valor para digitar um número, dê dois cliques para voltar ao padrão. Os valores respeitam a faixa do modelo.',
  'site.work.sync.title': 'Sempre em sincronia',
  'site.work.sync.text': 'Um display do preset mostra se você está sincronizado com a pedaleira ou editado e não salvo no slot; pontos âmbar marcam cada preset, bloco e knob editado.',
  'site.work.safe.title': 'Salvar com segurança',
  'site.work.safe.text':
    'Salvar abre pronto para escolher o slot, o papel no banco e o nome, diz qual preset vai ser substituído e guarda antes uma cópia desse slot; backup e restauração da pedaleira inteira estão a um clique. Converter preset para… refaz o preset carregado para a outra pedaleira e lista, bloco a bloco, o que foi mantido, aproximado ou deixado de fora; importar o arquivo de outra pedaleira converte na hora e abre o diálogo de importação de sempre. Organizar reordena slots para um setlist: backups primeiro, cada slot gravado e conferido por leitura.',
  'site.dock.title': 'O resto do editor fica num dock',
  'site.dock.badge': 'Matribox II Pro',
  'site.ai.title': 'Descreva um timbre e ele vai para a pedaleira',
  'site.ai.text':
    'Digite o que você quer ouvir (“timbre de base do Black Album”, “mais quente, menos ganho”) e o assistente escolhe os modelos pelo equipamento real em que se baseiam, ajusta os knobs ao vivo e lista o que mudou. Salvar continua passando pela janela de salvar que você confirma.',
  'site.ai.b1': 'Ele dá preferência aos seus clones quando o nome combina com o amp que a referência pede.',
  'site.ai.b2': 'Você escolhe se ele monta com ou sem simulação de caixa, e sem ela o assistente nunca liga uma caixa ou IR.',
  'site.ai.b3':
    'Funciona com a sua própria chave de IA gratuita (Groq ou Google Gemini) ou paga, com o modelo mais novo recomendado, e conhece os seus instrumentos, os seus clones e o tipo de cada captura. Na Matribox, também lista e carrega presets.',
  'site.ai.alt': 'A aba IA: um pedido, a resposta do assistente e o que mudou na cadeia acima',
  'site.clones.title': 'Clones e IRs',
  'site.clones.text':
    'Transforme uma captura NAM (.nam) num slot CLONE: a conversão roda no navegador e pede confirmação antes de enviar qualquer coisa. Busque no TONE3000 pela aba e carregue uma captura. As capturas CLONE podem ser renomeadas e movidas entre slots, e os presets que as tocam acompanham. As IRs de usuário são listadas e renomeadas na mesma aba.',
  'site.clones.alt': 'A aba Clones e IRs',
  'site.controls.title': 'Praticar e configurações do preset',
  'site.controls.text':
    'A janela Configurações do preset, como a do editor oficial: o que cada footswitch faz (toque, segurar, os pares A+B, B+C e C+D, Reset) e quais blocos cada CTRL e o CTRL do preset ligam e desligam, os três knobs rápidos e as entradas do pedal de expressão (bloco, parâmetro, mínimo e máximo). A aba Praticar tem o looper, tap tempo e BPM, e a bateria; na Pocket Master e na Smart Box, o looper e um metrônomo. O afinador fica no cabeçalho.',
  'site.controls.alt': 'A janela Configurações do preset, aba Footswitches',
  'site.backups.title': 'Backups, Global e EQ',
  'site.backups.text':
    'Faça backup dos 240 presets num arquivo só e restaure, ou restaure, baixe ou apague o backup de um slot na lista guardada no navegador; os backups levam o rótulo da pedaleira (com o filtro “Este pedal / Todos os pedais”) e, ao restaurar, o editor mostra o que muda antes de você confirmar, inclusive os parâmetros em comum de um modelo trocado. As opções do aparelho e o EQ global são desenhados como um gráfico de resposta em frequência, com um ponto arrastável por banda.',
  'site.phone.title': 'Cabe no celular e na pedalboard',
  'site.phone.text':
    'No celular ou no tablet o mesmo editor se empilha numa coluna, com os painéis em abas no rodapé da tela. O editor web também se instala como um app e depois abre sem conexão com a internet, por exemplo num tablet Android na pedalboard.',
  'site.phone.alt': 'O editor da Matribox no celular',
  'site.pedals.title': 'Pedaleiras suportadas',
  'site.pedals.mb.name': 'Sonicake Matribox II Pro',
  'site.pedals.mb.status': 'Estável',
  'site.pedals.mb.text':
    'O editor completo no estilo estação de trabalho, com cadeia de sinal, knobs, 240 presets, assistente de timbre, seus próprios clones NAM, controles e backups. Leitura, edição ao vivo, salvar e envios foram conferidos numa pedaleira real.',
  'site.pedals.pm.name': 'Sonicake Pocket Master',
  'site.pedals.pm.status': 'Estável',
  'site.pedals.pm.text':
    'Editor completo, por USB MIDI ou Bluetooth. Leitura, edição ao vivo e salvar foram conferidos numa pedaleira real, no computador e num tablet Android. Testado com o firmware V1.3.3.',
  'site.pedals.pm.alt': 'A Pocket Master no editor estilo estação de trabalho',
  'site.pedals.sb.name': 'Sonicake Smart Box',
  'site.pedals.sb.status': 'Suportada',
  'site.pedals.sb.text':
    'O mesmo editor da Pocket Master, com os modelos próprios da Smart Box: edições ao vivo, presets (o .prst oficial e .json), tap tempo, uma aba Praticar com o looper e um metrônomo, uma aba Controles com os footswitches (os blocos e o modo Preset ou Stomp) e a entrada EXP / FS, IR e capturas, TONE3000 e o assistente de timbre, cada gravação conferida por leitura na unidade. Apagar um slot e restaurar a fábrica pedem que se digite antes o rótulo do slot ou RESET. Testado com o firmware V1.0.6.',
  'site.pedals.soon.status': 'Em breve',
  'site.pedals.soon.name': 'Sonicake Matribox e Matribox II',
  'site.pedals.soon.text':
    'Planejadas. Enquanto isso, toda pedaleira suportada tem uma aba MIDI que mostra a implementação MIDI dela e ajuda a configurar um controlador; uma pedaleira USB pode passar para Bluetooth pela barra de ferramentas, e o editor funciona no celular.',
  'site.pedals.browsers':
    'Chrome, Edge e Opera no computador, por USB; Bluetooth no Chrome e no Edge. Sem suporte: Safari e todos os navegadores no iPhone e no iPad (não têm Web MIDI). O app desktop cobre macOS, Windows e Linux sem navegador.',
  'site.privacy.title': 'Suas chaves ficam com você',
  'site.privacy.text':
    'O assistente de IA usa a sua própria chave, chamada direto do editor: sem servidor nosso, e as chaves ficam no seu dispositivo (ou só durante a sessão). Seus backups e ajustes ficam no armazenamento do navegador. O TONE3000, o assistente de IA e a primeira conversão NAM são as únicas coisas que precisam de rede.',
  'site.get.title': 'Como obter',
  'site.get.web.title': 'No navegador',
  'site.get.web.text': 'Nada para instalar. Abra o editor no Chrome, Edge ou Opera e ligue a pedaleira; uma já ligada ao abrir o app é lida sem religar.',
  'site.get.desktop.title': 'App desktop',
  'site.get.desktop.text':
    'Instaladores para macOS (Apple Silicon e Intel), Windows e Linux. Funciona sem internet e se atualiza sozinho. As versões para macOS têm assinatura ad-hoc, sem notarização: na primeira vez, abra Ajustes do Sistema > Privacidade e Segurança e clique em Abrir Mesmo Assim. A janela redimensiona e entra em tela cheia.',
  'site.get.mcp.title': 'Servidor MCP',
  'site.get.mcp.text':
    'Deixa um assistente como o Claude ler e ajustar o seu som numa conversa. Roda no seu computador e fala com a pedaleira por USB (macOS e Linux). Também pode recusar a escrita nos slots que você escolher (opcional, por OPENSONICX_PROTECTED_SLOTS; nenhum é protegido por padrão).',
  'site.get.docker.title': 'Docker',
  'site.get.docker.text': 'A partir de um clone do repositório, serve o editor em localhost:3000 com um ambiente de execução reforçado.',
  'site.get.copy': 'Copiar',
  'site.get.copied': 'Copiado.',
  'site.get.cmd': 'Comando',
  'site.oss.title': 'Código aberto',
  'site.oss.text': 'Licença MIT. Contribuições são bem-vindas; o mais útil que você pode enviar é uma captura SysEx da sua própria unidade.',
  'site.oss.license': 'Licença',
  'site.oss.contribute': 'Como contribuir',
  'site.oss.changelog': 'Histórico de mudanças',
  'site.oss.coffee': 'Me pague um café',
  'site.credits.title': 'Créditos',
  'site.credits.text': 'O catálogo de modelos vem do pocket-master-mcp, que o derivou do PocketEdit; veja o arquivo NOTICE.',
  'site.legal.unofficial': 'Não oficial: sem vínculo com a Sonicake nem endosso dela. Nomes de produtos são marcas dos seus donos, usados só para descrever o equipamento modelado.',
  'site.legal.based':
    'Os nomes de equipamentos reais mostrados ao lado dos modelos da Matribox (“Baseado em …”) e nas descrições deles são marcas dos seus donos, usadas só para descrever o som que cada modelo busca. Este projeto não tem vínculo com eles, nem endosso deles.',
};
