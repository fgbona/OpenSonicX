# Análise Profunda da Arquitetura de IA e Qualidade de Timbres — OpenSonicX

> **Escopo desta auditoria:** Revisão completa de código, prompts, engenharia de contexto, design de ferramentas (*tool calling*), integração com provedores/APIs (em especial Google Gemini Interactions API com `gemini-flash-lite-latest`), engenharia de timbre (domínio de guitarra + Matribox II Pro / Pocket Master / Smart Box) e fluxo de testes/avaliação. Nenhum arquivo de código foi alterado.

---

## 1. Veredito Executivo

**Conclusão direta:** A infraestrutura de hardware, protocolo SysEx/LZO1X, rollback seguro de cadeia (`applyChain`), validação pré-envio e segurança local do OpenSonicX está **muito bem construída**. Porém, **a camada de consultas à IA NÃO está bem otimizada** — e o fato de os timbres estarem saindo ruins não é acaso nem apenas "limitação da IA".

O resultado sonoro ruim decorre de uma **tempestade perfeita de 5 causas estruturais somadas a 6 bugs concretos no código**:

1. **Modelo subdimensionado recebendo o pior e maior prompt do sistema sem `thinking_level`:** Ao selecionar `gemini-flash-lite-latest` como provedor pago (`gemini-paid`), o código força `thorough: true` (`apps/web/lib/providers.ts:151`) e dispara **37.464 caracteres (~9.860 tokens)** no 1º turno — **sem enviar `generation_config` nem `thinking_level`** na Gemini Interactions API (`apps/web/lib/gemini.ts:106`). Um modelo Flash-Lite sem orçamento de raciocínio, soterrado em quase 10 mil tokens de texto denso e 12 schemas complexos, colapsa para escolhas genéricas e parâmetros médios.
2. **Enchente de ruído (*Context Flooding*) combinada com cegueira de parâmetros críticos:** Na Matribox II Pro com `rig = "amp-return"` ("Sem simulação de cab"), **~40% do catálogo enviado é lixo/distrator** (61 CABs + 20 IRs vazios = 6.059 chars de blocos *proibidos*, além de ~35 modelos de baixo/violão e parâmetros repetidos dezenas de vezes). Ao mesmo tempo, o catálogo **omite** os nomes de opções de **99 parâmetros** (switches/listas aparecem só como `0..1`, `0..3`, `0..11`), **omite** as unidades de **25 parâmetros** (`ms`, `Hz`, `st`, `cents`), **omite** descrições dos **69 modelos sem `basedOn`** (incluindo todos os 12 reverbs e 13 de 17 delays) e deixa **13 amplificadores indistinguíveis** entre si.
3. **Bugs reais de estado e enforcement que sabotam a própria intenção do usuário:**
   - O `build_tone` da Matribox **não tem o guard de `amp-return`** (`apps/web/lib/matriboxAgent.ts:303-307`), apesar de a v2.0.4 ter corrigido apenas `edit_preset`.
   - A substituição `input[asked] = text.later` (`gemini.ts:123`, `openai-compat.ts:160`, `anthropic.ts:101`) **apaga `AMP_RETURN_NOTE`, `Your captures (CLONE)` e `Your IRs`** no meio da mesma resposta (logo após `list_models`) e os omite em todos os turnos seguintes (`turns.length > 0`) — além de **destruir o prompt caching** de todos os provedores pagos.
4. **Contradições literais no prompt (*Context Clash*) + instruções insuficientes de engenharia de áudio:** A `system_instruction` contém regras que se anulam (ex.: *"two to four short sentences"* e *"four to six sentences"* no mesmo prompt; mandar chamar `list_models` quando os parâmetros já foram enviados; citar a tag `"crunch to high gain"` que não existe na Matribox; desencorajar delay mesmo para leads dos anos 80). Faltam regras reais de **gain staging de boost para solo**, **compensação para FX return de amp real**, **ordem de efeitos para lead**, **exemplos few-shot** e **contexto do equipamento do músico** (guitarra, captadores, amp real).
5. **Ausência total de avaliação automatizada de qualidade sonora (*Evals*):** Os testes existentes verificam apenas protocolo/encanamento com mocks; até o teste E2E real (`apps/web/e2e/live-ai.spec.ts`) só checa se alguma edição foi enviada ao pedal, nunca se o timbre faz sentido musical.

### Resumo dos Achados por Prioridade

| Sev. | Categoria | Problema | Evidência no Código | Impacto no Timbre |
|---|---|---|---|---|
| **P0** | Bug / Rig | `build_tone` da Matribox não bloqueia CAB/IR quando `rig === 'amp-return'` | `apps/web/lib/matriboxAgent.ts:303-307` | Som abafado ("caixa dentro de caixa") no FX return |
| **P0** | Bug / Contexto | `text.first` → `text.later` apaga `AMP_RETURN_NOTE`, `CLONEs` e `IRs` após step 0 e em turnos de follow-up | `apps/web/lib/gemini.ts:123`, `assistant.ts:202-206`, `AssistantPanel.tsx:335` | IA "esquece" o FX return e clones no 2º step ou 2ª mensagem |
| **P0** | Modelo / API | `gemini-flash-lite-latest` chamado sem `generation_config` / `thinking_level` e com `thorough: true` forçado | `apps/web/lib/gemini.ts:106`, `apps/web/lib/providers.ts:149-157` | Raciocínio nulo/raso em pedido complexo → timbre genérico |
| **P0** | Contexto / Catálogo | 37,5 KB no 1º turno com 6 KB de CAB/IR proibidos + 11,7 KB de 12 tools, enquanto omite `options`, `units`, descrições e `defaults` | `apps/web/lib/matriboxText.ts:41-45,79-89`, `matriboxAgent.ts:147-232` | *Context distraction*, *lost-in-the-middle* e chutes cegos em knobs |
| **P0** | Domínio / Prompt | Falta de engenharia de timbre real (boost de lead, compensação de `amp-return`, ordem de cadeia lead, few-shot, contexto guitarra/amp) + contradições literais | `apps/web/lib/matriboxAgent.ts:237-252`, `packages/core/src/assistant/style.ts`, `chat.ts:177-180` | Ganho errado, sem sustain ou embolado, delay/chorus errados |
| **P1** | Bug / Caching | Mutação do prefixo (`input[asked]`/`messages[asked]`) destrói caching pago (Anthropic paga 1.25× e descarta!) e arrisca `thought` signatures no Gemini | `apps/web/lib/anthropic.ts:70,101`, `gemini.ts:123-124`, `openai-compat.ts:160` | Custo mais alto, mais latência e risco de 400 / perda de catálogo |
| **P1** | Bug / Follow-up | `MODELS_NOT_REPEATED` passa sintaxe do Pocket Master (`"AMP, DRV"`) para a Matribox (`modules: [...]`) | `apps/web/lib/assistant.ts:195`, `matriboxAgent.ts:156` | Erro de tool ou dump de 60 KB no follow-up |
| **P1** | Bug / Validação | `mbCheckParamValue` rejeita nomes de opções (`"On"`, `"HP"`) e booleanos (`true`), diferentemente do Pocket Master | `packages/core/src/matribox/edit.ts:58-78` | Retries desnecessários e `ToolLoopError` |
| **P1** | Estado / Matribox | `mbPresetText` omite Patch Volume, BPM e nomes reais de IR/CLONE; chat não pode setar BPM/Volume; `Global EQ` invisível | `apps/web/lib/matriboxText.ts:91-105`, `matriboxAgent.ts:147-232` | Delay com `Sync` fica fora de tempo; níveis inconsistentes |
| **P1** | Classificação | `mbAmpVoice` rotula JCM800 (`BRIT-LD`), Friedman BE (`HOT-A`) e Mark IIC+ (`LD2-A`) apenas como `crunch` | `packages/core/src/tone/matribox.ts:82-89` | IA subestima amps clássicos de lead/metal ou escolhe errado |
| **P2** | UX / Qualidade | Sem streaming, sem indicador de etapas, `<select>` de modelos sem guia de qualidade e sem suíte de evals musicais | `apps/web/components/PaidProviders.tsx`, `AssistantPanel.tsx`, `e2e/live-ai.spec.ts` | Usuário escolhe modelo fraco no escuro; regressões passam sem aviso |

---

## 2. Mapa da Arquitetura Atual de IA no OpenSonicX

O software possui **três superfícies de IA** sobre o mesmo núcleo (`packages/core`):

1. **Assistente embutido no editor Web/Desktop** (`AssistantPanel.tsx` + `MatriboxAssistant.tsx` / `pocketAgent.ts`): chama diretamente as APIs dos provedores no navegador/Electron usando a chave do usuário (sem backend).
2. **Conexão de IA local no Desktop (MCP over Streamable HTTP)** (`apps/desktop/src/ai-server.ts` + `apps/web/lib/aiBridge.ts`): expõe as mesmas tools do editor aberto em `127.0.0.1:47830/mcp` com bearer token e diálogo de aprovação para gravações.
3. **Servidor MCP standalone (stdio)** (`apps/mcp/src/server.ts` + `tools.ts` + `matribox-session.ts`): conversa direto por USB MIDI com o pedal para clientes como Claude Code / Claude Desktop.

```mermaid
flowchart TD
    UI["AssistantPanel.tsx + MatriboxAssistant.tsx\n(RigSelect, keys, turns, draft)"]
    Router["assistant.ts: ask()\n(ordem de provedores, cooldown, fallback)"]
    Adapters["Adapters HTTP direto do browser\ngemini.ts | anthropic.ts | openai-compat.ts | groq.ts"]
    ReqTxt["requestTexts() + agent.context(thorough)\n(1o step: catalogo completo;\n2o+ step: REESCREVE input para text.later!)"]
    Agent["matriboxAgent.ts / pocketAgent.ts\n(INSTRUCTIONS + TONE_STYLE_GUIDE + 12 tools)"]
    Guard["guardedRunner()\n(max 6 requests, max 3 falhas)"]
    Plan["matriboxPlan.ts + matribox/edit.ts\n(planTone / editChain / transition)"]
    HW["matriboxOps.ts: applyChain()\n(diff real, Auto CAB retry, rollback atomico)"]
    Pedal["Matribox II Pro (USB MIDI SysEx + LZO1X)"]

    UI --> Router
    Router --> Adapters
    Adapters --> ReqTxt
    ReqTxt --> Adapters
    Adapters -->|"POST /v1beta/interactions\n(sem generation_config)"| LLM["Provedor LLM\nex: gemini-flash-lite-latest"]
    LLM -->|"function_call"| Guard
    Guard --> Agent
    Agent --> Plan
    Plan --> HW
    HW --> Pedal
    Pedal -->|"readLoaded()"| HW
    HW -->|"preset atualizado"| Guard
    Guard -->|"function_result"| Adapters
```

### Raio-X Quantitativo Real da Query Atual (Matribox II Pro)

Medição exata executada sobre `MB_CATALOG` e `matriboxAgent` reais do repositório para o prompt do usuário (*"quero o timbre de lead do adrian smith do iron maiden. use como referencia a musica moonchild"*, `rig = 'amp-return'`, preset `Drive AD`):

| Componente do Payload JSON | `thorough = false` (Free) | `thorough = true` (Paid — caso do usuário) | % do Total (`thorough=true`) |
|---|---:|---:|---:|
| `system_instruction` | 4.813 chars (~1.267 tok) | 5.249 chars (~1.381 tok) | 14,0% |
| `input[0].content` (preset + catálogo + pedido) | 8.021 chars (~2.111 tok) | **20.350 chars (~5.355 tok)** | **54,3%** |
| `tools` (11–12 ferramentas JSON Schema) | 11.680 chars (~3.074 tok) | 11.680 chars (~3.074 tok) | 31,2% |
| **TOTAL DO BODY JSON (1ª chamada)** | **24.698 chars (~6.499 tok)** | **37.464 chars (~9.859 tok)** | **100%** |

> **Comparativo entre pedais:** Pocket Master (`compact`: 13.918 chars / `full`: 21.909 chars); Smart Box (`compact`: 17.625 chars / `full`: 30.207 chars); Matribox II Pro (`false`: 24.698 chars / `true`: **37.464 chars** — quase 3× o tamanho original para o qual a arquitetura de "jogar o catálogo inteiro no 1º turno" foi concebida!).

#### Distribuição do Catálogo da Matribox em `mbCatalogText(MB_CATALOG, true)` (19.267 chars)

| Módulo | Modelos | Parâmetros | Chars na linha única | Diagnóstico para Guitarra + `amp-return` |
|---|---:|---:|---:|---|
| `AMP` | 63 | 356 | **5.406** | 50+ amps repetem `[Gain, Presence, Volume, Bass, Middle, Treble]`; inclui 5 baixos + 2 violões |
| `CAB` | 61 | 183 | **4.946** | **100% PROIBIDO em `amp-return`!** E repete `[Volume, Low Cut 19..2000, High Cut 2000..20001]` 61× |
| `DLY` | 17 | 110 | 1.540 | 13/17 sem descrição; omite `ms` e labels de `Low Cut`/`High Cut`/`Phase Reverse` |
| `MOD` | 23 | 95 | 1.440 | 12/23 sem descrição; inclui mods de baixo; omite `Hz` e `options` |
| `DRV` | 24 | 86 | 1.291 | Inclui 2 drives de baixo; omite `Mode` labels (`LP/HP`, `I/II/III`) |
| `IR` | 20 | 60 | **1.113** | **100% lixo quando vazio ou `amp-return`!** Repete 20× `[Volume, Low Cut..., High Cut...]` |
| `DYN` | 14 | 47 | 705 | Inclui 2 acústicos; omite `Off/On` e `Mode` |
| `RVB` | 12 | 59 | 665 | **12/12 sem nenhuma descrição** |
| `EQ` | 5 | 29 | 511 | Inclui 2 EQs de baixo; não explica escala `-50..50` |
| `FREQ` | 8 | 37 | 497 | 7/8 sem descrição; `Smart Harmony` inutilizável sem tabela de `Key`/`Mode`/`Interval` |
| `CLONE` | 10 | 50 | **466** | Repete `Clone 1..10 [Gain, Volume, Bass, Middle, Treble]` 10× mesmo quando todos vazios |
| `WAH` | 6 | 29 | 330 | Omite `options` |
| `FXLOOP/SND/RTN/VOL` | 4 | 7 | 139 | OK |

### O Que Está Bem Construído e Deve Ser Preservado

Antes de atacar os defeitos, vale registrar as decisões acertadas do projeto que **não devem ser regredidas**:
- **Validação atômica com agregação de erros (`changesFailed`):** `planTone`, `editChain` e `controlPlan` validam todos os itens antes de mandar qualquer SysEx e devolvem todos os erros juntos para o modelo corrigir em um único retry (`matriboxPlan.ts:68-82,146-160`).
- **Rollback real e verificação pós-escrita (`applyChain` / `applyChecked`):** Lê o estado real da pedaleira antes, compensa o `Auto CAB` automaticamente e restaura a cadeia anterior em caso de falha (`matriboxOps.ts:134-168`).
- **Proteção contra troca de preset durante o turno (`working` / `ChatGuard`):** Impede que a IA sobrescreva outro preset caso o usuário mude de slot no pedal enquanto ela pensa (`matriboxAgent.ts:422-431`).
- **Segurança de escrita e chaves:** Salvar nunca grava sem confirmação explícita na UI; chaves ficam somente no dispositivo; `errorClass()` nunca vaza texto de erro do provedor (que pode conter fragmentos de API key) para o histórico (`assistant.ts:131-140`); servidor MCP local do desktop bem blindado (`ai-guard.ts`).
- **Tratamento resiliente de `Sync`:** `mbApplyParams` ordena switches de Sync antes dos parâmetros dependentes (`packages/core/src/matribox/edit.ts:95-98`).

---

## 3. Estudo de Caso Cirúrgico: `"quero o timbre de lead do adrian smith do iron maiden. use como referencia a musica moonchild"`

Vamos rastrear exatamente o que o timbre real exige e o que a query atual faz com o `gemini-flash-lite-latest`.

### 3.1 O Timbre Real de Referência (Adrian Smith — *Moonchild*, 1988)

*Moonchild* abre o álbum ***Seventh Son of a Seventh Son*** (1988), fase em que o Iron Maiden adotou um som bem diferente dos discos clássicos do início dos anos 80 (*Number of the Beast* / *Piece of Mind*):
- **Caráter sonoro do solo:** Mais **polido, focado em médios-altos, comprimido/tight, com ataque articulado, sustain cantado e ambiência estéreo de rack anos 80** — não é um Plexi solto e cru, nem um metal scooped moderno.
- **Rig histórico real (1988):**
  - **Guitarra:** Superstrat (Jackson/Charvel) com humbucker de saída média-alta na ponte, afinação padrão (E).
  - **Amplificação:** Em estúdio (*Somewhere in Time* / *Seventh Son*), Adrian Smith e Dave Murray usaram **Gallien-Krueger 250ML / 250RL** (solid-state tight e comprimido) somados ao DNA clássico de **Marshall JCM800 / JMP** (e na turnê, pré/power GK 2000CPL/2100SEL). **A Matribox II Pro não tem modelo de Gallien-Krueger.**
  - **Boost/Overdrive:** **Ibanez TS9 Tube Screamer** (`SKR2` na Matribox) na frente do amp para empurrar o solo, enxugar graves e dar foco nos médios.
  - **Modulação (pós-amp):** **Chorus estéreo sutil** (Boss CE-3 / rack) — assinatura sonora inconfundível de *Seventh Son* / *Moonchild*.
  - **Delay (pós-amp):** **Delay digital limpo anos 80** (Boss DD-2 / **TC Electronic 2290** — a Matribox tem exatamente `Rack Digital` baseado no TC 2290, além de `Pure Digital`!) em ~360–420 ms, mix discreto-moderado (18–25%) e feedback moderado (20–30%).
  - **Reverb (pós-delay):** Studio/Plate/Hall moderado (Mix ~15–22%) para profundidade de arena/estúdio sem embolar a palhetada rápida.
  - **EQ:** Rack paramétrico/gráfico (Furman) pós-pré para esculpir médios-altos e tirar sobras de graves/agudos — ainda mais crucial ao tocar no **FX return de um amp real**.

### 3.2 Os 7 Pontos Onde a Query Atual Destrói Esse Timbre

1. **Zero pensamento antes do JSON (`gemini-flash-lite-latest` sem `thinking_level`):** Sem `thinking_level`, o Flash-Lite não faz a decomposição *"1988 Seventh Son = era GK 250ML + rack 80s; não há GK na Matribox → preciso aproximar com amp britânico tight/hot-rodded (`BRIT-LD` JCM800 empurrado por `SKR2` TS9, ou `BRIT-HG` JCM900, ou `HOT-A` Friedman BE-100) + Chorus pós-amp + Delay 2290"*. Ele faz associação rasa *"Iron Maiden = Marshall JCM800"* e cospe valores genéricos.
2. **Armadilha de classificação do `BRIT-LD` (`Marshall JCM800; crunch`):** Como `mbAmpVoice` marca `BRIT-LD` apenas como `crunch` (enquanto `BRIT-HG` é `high gain`) e o prompt diz *"Hard rock and 80s lead: Gain 60-80"* sem ensinar gain staging de **boost para solo**, o Flash-Lite normalmente cai em um de dois extremos ruins:
   - **Sub-ganho sem sustain:** Coloca `BRIT-LD` com Gain 65–70 sozinho (ou com `SKR2` no default `Gain 40, Volume 50`), soando magro/seco para um solo de metal melódico.
   - **Excesso de ganho embolado:** Empilha `DRV` com Gain alto (50–70) + `AMP` com Gain alto (75–85), gerando lama, ruído e perda de definição na palhetada rápida.
3. **Armadilha do `TONE_STYLE_GUIDE` contra Delay:** A regra literal diz *"Delay off or short and low unless the style is known for it"*. Modelos leves levam *"Delay off or short and low"* ao pé da letra e desligam ou matam o delay — removendo metade da identidade do timbre de lead do Adrian Smith em *Moonchild*.
4. **Cegueira nos parâmetros do `Rack Digital` (TC 2290) e dos Chorus:** Mesmo se o modelo escolher `Rack Digital (TC Electronic 2290)`, o catálogo mostra:
   `Rack Digital (TC Electronic 2290) [Mix, Time 20..4000, Feedback -100..100, Mod Rate 0.1..10, Mod Depth, Phase Reverse 0..3, Low Cut 0..3, High Cut 0..3, Level, Sync 0..1, Trail 0..1]`
   - Sem saber que `Feedback` vai de `-100..100`, sem saber o que `Phase Reverse 0..3`, `Low Cut 0..3` e `High Cut 0..3` significam, sem saber que `Time` está em `ms` e sem ter o BPM da música no preset, o modelo ou deixa tudo no default (`Time 500`, `Mod Depth 50`, `Phase Reverse 2`) ou chuta números errados!
5. **Conflito da instrução de `search_tone3000` / `upload_clone`:** O rig real (GK 250ML) não está no catálogo. A `system_instruction` diz *"For gear the unit has no model of, find a NAM capture (search_tone3000, or a link the person gives) and propose it with upload_clone"* — **mesmo quando `search_tone3000` nem foi fornecido na lista de `tools`** (exatamente o caso da query RAW do usuário, que tinha 11 tools sem `search_tone3000`)! Isso cria confusão de objetivo (*Context Clash*).
6. **Risco real de CAB ligado ou perda do `AMP_RETURN_NOTE`:**
   - Se a IA obedecer à linha 239 da `system_instruction` (*"first call list_models with the models you picked"*), após o step 0 o código em `gemini.ts:123` sobrescreve `input[0]` com `text.later` — **apagando o `AMP_RETURN_NOTE`** antes do step 1 onde `build_tone` é chamado!
   - E como `build_tone` **não tem o guard de `amp-return`**, se o Flash-Lite incluir um `CAB` (cuja lista de 61 modelos de 4.946 chars estava logo ali no prompt!), o bloco `CAB` é aplicado ligado na Matribox — estragando completamente o timbre no FX return!
7. **Zero adaptação para `amp-return` além de tirar o CAB:** Mesmo sem CAB, os blocos `AMP` da Matribox simulam preamp + power amp valvulado completo. Entrar com isso no FX return de um amp real (que já soma seu próprio power amp + caixa física) exige controle mais cuidadoso de `Bass` (evitar sobra/lama), `Presence` (não duplicar brilho estridente do power amp real) e `Volume` (headroom limpo no return). O prompt atual não diz uma palavra sobre isso — nem pergunta/sabe qual amp/caixa real e qual guitarra o usuário está usando.

### 3.3 Referência: O Que Uma Cadeia Bem Calibrada na Matribox II Pro Deveria Parecer (FX Return)

Para ilustrar a diferença prática de engenharia de timbre (ponto de partida realista para ajuste de ouvido no FX return):

| # | Módulo | Modelo | Estado | Parâmetros-chave (escala Matribox) | Papel no Timbre |
|---:|---|---|---|---|---|
| 1 | `DYN` | `GATE-S` (ISP Decimator) | ON | `Threshold: 28` | Limpa ruído do boost+amp sem cortar sustain das notas longas |
| 2 | `DRV` | `SKR2` (Ibanez TS9) | ON | `Gain: 18`, `Tone: 60`, `Volume: 78` | **Boost clássico de solo:** pouco drive, volume alto para empurrar o pré e focar médios |
| 3 | `AMP` | `BRIT-LD` (Marshall JCM800) *(ou `HOT-A` Friedman BE-100 para mais compressão estilo GK/rack)* | ON | `Gain: 68`, `Bass: 44`, `Middle: 66`, `Treble: 58`, `Presence: 45`, `Volume: 55` | Base britânica articulada; médios presentes, graves controlados e Presence contido para FX return |
| 4 | `EQ` | `Guitar Wide EQ` | ON | `100Hz: -6`, `500Hz: 0`, `1kHz: +6`, `3kHz: +5`, `6kHz: -4`, `Volume: 52` | Esculpe o foco anos 80 (corta subgrave/fizz no power amp real, destaca ataque de solo) |
| 5 | `MOD` | `CHOR-VTG` (Boss CE-1) *(ou `CHOR-WIDE` Mode 1)* | ON | `Depth: 22`, `Rate: 0.7`, `Volume: 50`, `Sync: 0` | Brilho estéreo discreto pós-amp estilo *Seventh Son* (sem virar "sabão") |
| 6 | `DLY` | `Pure Digital` *(ou `Rack Digital` TC 2290 com `Mod Depth: 18`, `Low Cut: 1`, `High Cut: 1`)* | ON | `Time: 380`, `Feedback: 26`, `Mix: 20`, `Sync: 0`, `Trail: 1` | Ambiência de solo 80s que sustenta as frases sem sujar passagens rápidas |
| 7 | `RVB` | `Plate` *(ou `Studio`)* | ON | `Mix: 16`, `Decay: 42`, `High Damp: 55`, `Trail: 1` | Profundidade de estúdio mantendo o solo na frente |
| *(opt)* | `VOL` | `Volume` | ON | `Volume: 100` | Apenas se o usuário usa o EXP 1 como pedal de volume |

> **Nota crítica:** Note como **nenhum CAB/IR** entra na cadeia, o `DRV` é regulado como **boost de solo** (`Gain` baixo / `Volume` alto), o `MOD` vai **pós-amp** (não pré-amp), o `EQ` faz correção sutil pós-amp (`±4` a `±6` na escala `-50..50`) para compensar o FX return, e o `DLY` tem `Trail: 1` (caudas naturais).

---

## 4. Bugs Concretos Confirmados no Código de IA

Todos os itens abaixo foram verificados diretamente no código-fonte atual (`v2.0.4`, HEAD `1cd0292`).

### Bug 1 — `build_tone` na Matribox ignora o bloqueio de `amp-return` (Crítico)
- **Onde:** `apps/web/lib/matriboxAgent.ts:303-314`
- **O código atual:**
  ```ts
  case 'build_tone': {
    const blocks = field(args, 'blocks');
    if (!Array.isArray(blocks)) throw new Error('blocks must be a list');
    return now(await host.apply(planTone(catalog, blocks as ToneBlock[])));
  }
  case 'edit_preset': {
    const changes = field(args, 'changes') as ChainChange[];
    const next = editChain(catalog, preset.chain, changes);
    const cabsOn = (chain: readonly MbChainBlock[]) => chain.filter((b) => b.on && ['CAB', 'IR'].includes(moduleName(catalog, b.moduleIndex))).length;
    if (host.rig?.() === 'amp-return' && cabsOn(next) > cabsOn(preset.chain)) throw new Error(AMP_RETURN_REFUSAL);
    return now(await host.apply(next)) + offNotes(catalog, next, changes);
  }
  ```
- **Problema:** O commit `a0b51a1` (v2.0.4) protegeu apenas `edit_preset`, esquecendo `build_tone` — que é a tool usada na criação de todo timbre novo na Matribox! Além disso, mesmo no `edit_preset` (tanto na Matribox quanto no Pocket Master/Smart Box em `packages/core/src/assistant/chat.ts:319`), a condição `cabsOn(next) > cabsOn(preset.chain)` permite manter um `CAB`/`IR` ligado e até trocar seu modelo caso o preset inicial já tivesse um `CAB` ligado (como o `Drive AD` do exemplo do usuário!).

### Bug 2 — Substituição `text.first` → `text.later` apaga contexto permanente no meio do turno e nos follow-ups (Crítico)
- **Onde:** `apps/web/lib/assistant.ts:202-206`, `apps/web/lib/gemini.ts:123`, `apps/web/lib/openai-compat.ts:160`, `apps/web/lib/anthropic.ts:101`, `apps/web/components/AssistantPanel.tsx:335`.
- **O que acontece:**
  1. Na 1ª chamada do turno 1, `text.first` contém `AMP_RETURN_NOTE` + `Loaded preset` + catálogo + `Your captures (CLONE slots)` + `Your IRs (IR slots)` + `Request`.
  2. Assim que o modelo responde com qualquer `function_call` (por exemplo, `list_models`, que a própria instrução manda chamar antes de `build_tone`!), a linha 123 de `gemini.ts` sobrescreve `input[asked]` com `text.later` — que contém **somente** `Loaded preset` + `Request`.
  3. **Efeito imediato:** No step 2 da mesma mensagem (quando o modelo vai finalmente chamar `build_tone`), **ele não vê mais `AMP_RETURN_NOTE`, não vê mais os `CLONEs` do usuário, não vê mais os `IRs` do usuário e não vê mais o catálogo**.
  4. **Efeito nos turnos seguintes (`turns.length > 0`):** `AssistantPanel.tsx:335` salva em `turns` apenas `{ role: 'user', text: message }`. Portanto, na 2ª mensagem do chat ("faz outro timbre...", "troca o amp..."), **`AMP_RETURN_NOTE`, `CLONEs` e `IRs` nunca mais entram no contexto**! E se o usuário alterar `RigSelect` durante o chat, a IA nunca fica sabendo.

### Bug 3 — `MODELS_NOT_REPEATED` passa instruções de tool incompatíveis com a Matribox (Alto)
- **Onde:** `apps/web/lib/assistant.ts:195` vs `apps/web/lib/matriboxAgent.ts:154-157`.
- **O texto hardcoded em `assistant.ts`:**
  > `Model names are not repeated after the first message: before changing models, call list_models once with all their blocks (e.g. "AMP, DRV").`
- **O problema:** Essa instrução descreve o parâmetro `block: "AMP, DRV"` do Pocket Master/Smart Box. Na Matribox II Pro, `list_models` recebe `{ models?: string[], modules?: string[] }`. Se o modelo seguir o texto literalmente num follow-up da Matribox, ou erra o schema ou chama `list_models({ modules: ["AMP", "DRV", "MOD", "DLY"] })`, o que retorna um texto gigantesco (~50–70 KB) degradando o turno inteiro.

### Bug 4 — Destruição de Prompt Caching e risco de quebra de `thought` signatures (Alto)
- **Onde:** `apps/web/lib/anthropic.ts:70,101`, `apps/web/lib/gemini.ts:123-124`, `apps/web/lib/openai-compat.ts:160`.
- **Anthropic (`anthropic.ts`):** Coloca `cache_control: { type: 'ephemeral' }` no `text.first` (pagando **1,25×** para escrever o catálogo de ~20 KB no cache) e, logo depois na linha 101, se a resposta não trouxer bloco `thinking`, **reescreve `messages[asked]` para `text.later`**. Resultado: você paga taxa extra de escrita no cache no request 0 e **nunca lê** esse cache a 0,1× nos requests 1..N!
- **Gemini (`gemini.ts`):** Muta `input[asked]` na linha 123 e imediatamente faz `input.push(...steps)` na linha 124 — mantendo os blocos `thought` (que carregam `signature` opaca vinculada ao histórico em Gemini 2.5/3.x!). Além de destruir o **implicit context caching** do Gemini (que exige prefixo idêntico), mutar uma mensagem anterior a um `thought` com `signature` é o exato antipadrão que já causou `400 Invalid signature` na Anthropic (`anthropic.ts:97-100`).
- **OpenAI / DeepSeek / xAI (`openai-compat.ts`):** Reescrever `messages[asked]` também quebra o automatic prompt caching (50%–90% de economia) e remove o catálogo caso o modelo precise corrigir um erro de nome na 2ª tentativa.
- **Causa histórica:** Essa otimização foi criada para contornar o limite de **8.000 TPM do Groq Free**, mas acabou vazando para todos os provedores pagos, onde gera o efeito oposto (piora qualidade, quebra caching e aumenta risco de erro).

### Bug 5 — Inconsistência de validação de switches/listas na Matribox (`mbCheckParamValue`) (Médio-Alto)
- **Onde:** `packages/core/src/matribox/edit.ts:58-78` vs `packages/core/src/assistant/change.ts:25-43`.
- **O problema:** No Pocket Master/Smart Box, `typedValue()` aceita `true`/`false`, `"on"`/`"off"` e nomes de opções (`"Hot"`, `"Jumbo"`). Na Matribox, `mbCheckParamValue()` **só aceita números** (exceto divisões de tempo para Sync). Como `MB_CATALOG` tem **99 parâmetros com `options`**, se a IA enviar `{ name: "Bright", value: "On" }`, `{ name: "Sync", value: true }` ou `{ name: "Char", value: "Hot" }`, o `build_tone` falha inteiro, desperdiçando 1 round-trip e 1 das 3 tentativas de `MAX_TOOL_FAILURES`.

### Bug 6 — Pontos cegos de estado na Matribox (`Patch Volume`, `BPM`, `Global EQ`, nomes de `CLONE`/`IR` no preset) (Médio-Alto)
- **Onde:** `apps/web/lib/matriboxText.ts:91-105`, `apps/web/lib/matriboxAgent.ts:147-232`.
- **O que falta para a IA:**
  - `mbPresetText` **não exibe Patch Volume** (ex.: `45` em `Drive AD`) **nem Preset Tempo (BPM)** (ex.: `120 BPM`), embora ambos existam em `mbAssignments(preset)` (`matriboxAssign.ts:143`).
  - O chat da Matribox **não tem tool para setar BPM do preset ou Patch Volume** (diferente do MCP da Matribox que tem `matribox_set_bpm`/`matribox_set_volume`, e do Smart Box que tem `kind: 'bpm'` e `kind: 'volume'`). Logo, ligar `Sync` no delay fica amarrado ao BPM antigo do preset!
  - Se o preset carregado contém um bloco `CLONE` ou `IR`, `mbPresetText` imprime só `"Clone 2"` / `"IR 1"` sem o nome real salvo pelo usuário na pedaleira (diferente do MCP em `apps/mcp/src/matribox-session.ts:91-103`, que mostra `Clone 2 "Plexi"`).
  - A IA também não sabe se o **Global EQ** (`useMatribox.ts` → `globals.eqOn`) está ligado com cortes/reforços extremos — algo que altera todos os timbres gerados.

---

## 5. Auditoria Profunda dos Prompts e da Engenharia de Contexto

### 5.1 Contradições Literais (*Context Clash*) na `system_instruction` Atual

Ao concatenar `INSTRUCTIONS` (`matriboxAgent.ts:237-252`) + `TONE_STYLE_GUIDE` (`style.ts:8-19`) + `CHAT_INSTRUCTIONS_THOROUGH` (`chat.ts:177-180`), o prompt enviado ao modelo contém **5 contradições diretas**:

| # | Trecho A no Prompt | Trecho B no Mesmo Prompt | Consequência |
|---|---|---|---|
| 1 | `matriboxAgent.ts:251`: *"Answer in two to four short sentences."* | `chat.ts:179`: *"Explain your choices in four to six sentences..."* | Conflito direto de formato no final da system instruction |
| 2 | `matriboxAgent.ts:239`: *"first call list_models with the models you picked, or leave their parameters at their defaults."* | `matriboxText.ts:41-45` (`thorough=true`): Já envia todos os nomes e ranges de parâmetros dos 267 modelos na 1ª mensagem | Ou o modelo gasta 1 chamada extra inútil (e dispara o Bug 2 apagando `AMP_RETURN_NOTE`), ou desobedece a instrução |
| 3 | `style.ts:10`: *"raising Gain on a 'crunch to high gain' amp."* | `matriboxText.ts:32-35` + `tone/matribox.ts:82`: Na Matribox só existem 3 tags (`clean`, `crunch`, `high gain`) — **nunca** `crunch to high gain` | Instrução referencia um rótulo inexistente no catálogo da Matribox |
| 4 | `matriboxAgent.ts:249`: *"For gear the unit has no model of, find a NAM capture (search_tone3000...)"* | `matriboxAgent.ts:409`: `search_tone3000` é removido das `tools` quando TONE3000 não está configurado (como na query RAW do usuário!) | Prompt instrui a usar uma ferramenta que não existe no payload |
| 5 | `style.ts:16`: *"Delay off or short and low unless the style is known for it"* | Pedidos de solo/lead 80s (Adrian Smith, Van Halen, Gilmour, Slash, Petrucci) dependem de delay musical | Modelos leves seguem a proibição literal e deixam solos secos |

### 5.2 Degradação de Contexto no Catálogo (`mbCatalogText`)

Pelas práticas de *Context Engineering* e *Context Degradation*:
- **Janela grande ≠ orçamento de atenção grande:** Em modelos leves (`gemini-flash-lite-latest`, `gpt-4o-mini`, `haiku`), despejar **267 modelos / 1.148 parâmetros em 16 linhas sem estrutura** reduz drasticamente a precisão de seleção e calibração.
- **Ruído evitável medido em `amp-return`:**
  - `CAB` (4.946 chars) + `IR` (1.113 chars) + `CLONE` vazios (466 chars) = **6.525 chars (~34% do catálogo)** de modelos inúteis ou proibidos.
  - Modelos de baixo e violão em pedidos de guitarra elétrica: **~2.500 chars adicionais** de distratores.
  - Repetição de parâmetros idênticos em `AMP` (`[Gain, Presence, Volume, Bass, Middle, Treble]` repetido ~45×) e `CAB` (repetido 61×): **~4.500 chars** redundantes.
  - **Total de redução possível sem perder 1 bit útil:** de **19.267 chars → ~6.500–8.500 chars** (redução de **~55–65%**), abrindo espaço de sobra para adicionar o que realmente importa!
- **Dados críticos que estão FALTANDO no catálogo hoje:**
  1. **`options` dos 99 parâmetros discretos:** Ex.: `Bright [0=Off, 1=On]`, `Char [0=Cool, 1=Hot]`, `Mode [0=LP, 1=HP]`, `Low Cut [0=Off, 1=100Hz, 2=200Hz, 3=400Hz]`, `High Cut [0=33kHz, 1=8kHz, 2=4kHz, 3=2kHz]`, `Sync [0=Off, 1=On]`.
  2. **`unit` dos 25 parâmetros com unidade física:** Ex.: `Time 20..4000ms`, `Pre Delay 0..300ms`, `Rate 0.1..10Hz`, `Detune -50..50cents`, `Low Cut 19..2000Hz (19=off)`, `High Cut 2000..20001Hz (20001=off)`.
  3. **Sinalização de ranges contraintuitivos:**
     - `Feedback -100..100` em 5 delays (`Stereo BBD`, `Rack Digital`, `Dual Delay`, `Lo-Fi Echo`, `Reverse`) — explicar que valores positivos são feedback normal (ex.: `20..35`), negativos invertem fase.
     - `EQ` bandas em `-50..50` (escala interna onde `±12 ≈ ±3 dB`, e não dB diretos!).
     - `CAB/IR` `Low Cut 19 = off` e `High Cut 20001 = off` (quando em modo `full`, cortar subgraves em ~80–100 Hz e agudos/fizz em ~7.5–9 kHz faz uma diferença absurda na qualidade do timbre em fone/PA — hoje a IA quase nunca toca nisso porque vê `19..2000` e `2000..20001` sem unidade e sem explicação!).
  4. **Micro-tags de caráter para os 69 modelos sem `basedOn` e desambiguação dos 13 AMPs duplicados:** Em vez de mandar `Room`, `Plate`, `Studio`, `CHOR-TRI`, `Power Amp Sat` pelados, incluir 3–6 palavras de `model-text.json` (ex.: `Plate (bright studio plate)`, `Power Amp Sat (tube power-amp squash)`). E diferenciar `LD2-A/B/C`, `HOT-A/B`, `HOT+A/B`, `GERM-A/B` ou omitir variantes redundantes da primeira passagem.
  5. **Classificação correta de ganho de AMPs:** `BRIT-LD` (JCM800), `HOT-A` (Friedman BE-100) e `LD2-A` (Mesa Mark IIC+) devem ser marcados como `crunch/high-gain` (ou `crunch-to-lead`) para refletir sua capacidade real na pedaleira.

### 5.3 Lacunas de Engenharia de Timbre (O Que Faz Um Timbre Realmente Soar Bem)

A revisão do `TONE_STYLE_GUIDE` (`packages/core/src/assistant/style.ts`) e das `INSTRUCTIONS` (`matriboxAgent.ts`) mostra que o prompt foi escrito com foco em evitar erros grosseiros (como `Gain 20` em Van Halen), mas **ainda está raso demais em engenharia de áudio real para produzir timbres convincentes**:

1. **Gain Staging de Boost vs Overdrive Autônomo:**
   - Quando um `DRV` (ex.: `SKR` TS808, `SKR2` TS9, `YLW-D` SD-1, `TAPE-B` EP Booster) é usado para **empurrar um amp saturado** (solos de rock/metal anos 80, tight metal rhythm): **`Gain` baixo (0–25), `Volume` alto (70–95), `Tone` equilibrado (50–65)**.
   - Quando o `DRV` gera a distorção principal sobre um amp limpo/leve breakup: `Gain` médio-alto (45–75), `Volume` unitário (~50–60).
   - Hoje o prompt não faz essa distinção — e os defaults da Matribox (`SKR2`: `Gain 40, Tone 70, Volume 50`) estão exatamente no meio-termo ruim para boost!
2. **Compensação Real para `amp-return` (FX Return de Amplificador Real):**
   - Além de omitir `CAB`/`IR`, os modelos `AMP` da Matribox incluem emulação de power amp. Entrar num FX return real (que já tem power amp + caixa física) costuma soar **embolado nos graves** ou **áspero nos agudos/presença** se ajustado como timbre de linha/fone.
   - O prompt deveria instruir explicitamente: em `amp-return`, manter `Bass` moderado (35–50), conter `Presence` (35–50), **não** usar `Power Amp Sat`, manter `AMP Volume` em zona limpa (45–60) para não saturar a entrada do return, e usar o `EQ` pós-amp com leves cortes de subgraves/agudos quando necessário.
3. **Compensação Real para `full` (Fone / Interface / FRFR / PA):**
   - Na Matribox II Pro, os blocos `CAB` vêm por padrão com `Low Cut = 19` (desligado) e `High Cut = 20001` (desligado). Em som direto (fone/PA), deixar o `High Cut` aberto em 20 kHz em timbres com distorção causa o famoso **"fizz / abelhudo digital"**! Instruir a aplicar `Low Cut: 80–100` Hz e `High Cut: 6500–9000` Hz em timbres drive/high-gain em modo `full` eleva drasticamente a sensação de "amp real microfonado".
4. **Arquitetura de Cadeia por Função Musical (Rhythm vs Lead vs Clean/Ambient):**
   - **Lead / Solo (80s/90s/Modern):** `DYN (Gate moderado, Threshold 20–35)` → `DRV (Boost: Gain baixo, Volume alto)` → `AMP (Mids 55–70)` → `EQ (pós-amp opcional: foco 1–3 kHz)` → `MOD (Chorus/Detune sutil pós-amp se a era pedir)` → `DLY (320–450 ms, Mix 15–25%, Feedback 20–30%, Trail ON)` → `RVB (Plate/Studio/Hall, Mix 12–22%, Trail ON)`.
   - **Rhythm Heavy/Thrash:** Gate mais firme (`35–50`), Boost apertado (`Gain 0–15, Volume 80–100`), Delay OFF ou slap curto/baixo, Reverb mínimo (`Mix 8–15`).
   - **Clean / Ambient:** Compressor (`SUSTN`/`CMP4`/`STUDIO`) pré-amp, Amp Clean (`Gain 15–35`), Chorus/Modulação pós-amp, Delay + Reverb mais generosos (`Mix 25–45`).
   - Hoje `TONE_STYLE_GUIDE` aplica a mesma regra seca de delay/reverb para tudo e não diferencia **base (rhythm)** de **solo (lead)**!
5. **Ordem de Sinal Explícita (Pré vs Pós-Amp):**
   - Especificar regra clara: `WAH`/`DYN (Comp/Gate/Boost)`/`DRV` **antes** do `AMP`/`CLONE`; `EQ` corretivo, `MOD` de largura (Chorus, Detune), `DLY` e `RVB` **depois** do `AMP` (e antes ou depois do `CAB`, preferencialmente `DLY`/`RVB` após o `CAB` em modo `full`); exceções clássicas pré-amp apenas quando a referência pedir (Phaser/Flanger/Uni-Vibe estilo Van Halen ou Hendrix).
6. **Falta de Exemplos *Few-Shot* Calibrados:**
   - Hoje há **zero exemplos** no prompt. Incluir 2 mini-exemplos compactos (ex.: 1 lead anos 80 em `amp-return` e 1 rhythm high-gain em `full`) ancora a escala numérica `0..100` da Matribox muito melhor do que 10 parágrafos de adjetivos — especialmente para modelos rápidos como Flash / Flash-Lite / GPT-mini / Haiku.
7. **Ausência de Perfil de Equipamento do Músico na UI:**
   - O timbre de um mesmo preset muda radicalmente entre uma Stratocaster single-coil entrando num Fender Twin e uma Superstrat com humbucker de alto ganho entrando no FX return de um Marshall/Peavey. Hoje `RigSelect` só tem 2 opções (`Com simulação de cab` / `Sem simulação de cab`). Permitir um campo opcional e persistente de **Meu Equipamento** (ex.: *Guitarra/captador: Superstrat Humbucker ponte · Amp/Caixa: FX Return Marshall DSL40CR 1x12 Celestion V-Type*) injetado em todo turno daria um salto imediato de precisão sem exigir que o usuário repita isso em toda conversa.

---

## 6. Auditoria de Modelos, Provedores, API e Design de Tools

### 6.1 Uso Subótimo da Gemini Interactions API (`apps/web/lib/gemini.ts`)

Olhando a chamada exata em `apps/web/lib/gemini.ts:100-109`:
```ts
body: JSON.stringify({
  model: model.id,
  store: false,
  system_instruction: agent.instructions(options.thorough ?? false),
  tools: tools(agent),
  input,
})
```

Problemas identificados:
1. **`generation_config` completamente ausente:**
   - Na Gemini Interactions API, modelos Gemini 2.5/3.x (inclusive `gemini-flash-lite-latest`) suportam `generation_config: { thinking_level: "low" | "medium" | "high" }` (e `thinking_summaries: "auto"`).
   - **Sem `thinking_level`**, modelos Flash-Lite operam em modo de raciocínio mínimo/desligado — recomendado pela própria documentação da Google **apenas** para extração/roteamento simples, **não** para síntese técnica multi-restrição com 12 tools e 267 modelos!
   - Para criação de timbre (que é uma tarefa analítica de engenharia de som com múltiplas variáveis acopladas), usar `thinking_level: "medium"` (em Flash / Flash-Lite) ou `"high"` (para pedidos complexos de timbre do zero) faz uma diferença notável na coerência do rig escolhido e dos parâmetros.
2. **`providers.ts` mistura "chave paga" com "modelo forte":**
   - Em `apps/web/lib/providers.ts:149-157`, `converseWith()` passa `{ ...options, thorough: true }` para **qualquer** modelo pago — seja `claude-sonnet`, `gemini-2.5-pro` ou `gemini-flash-lite-latest`!
   - Pior: em `apps/web/components/PaidProviders.tsx:68`, o `<select>` lista **todos** os modelos do provedor em ordem alfabética, sem distinguir modelos recomendados para criação de timbre (ex.: `gemini-2.5-flash` / `gemini-2.5-pro` / `claude-sonnet` / `gpt-5-mini`) de modelos econômicos/leves (`flash-lite`, `nano`, `8b`) que sofrem severamente com prompts de 10k tokens.
   - E na copy da UI (`apps/web/lib/messages.ts` → `assistant.paidInfo`), o app afirma ao usuário que *"com chaves pagas os timbres ficam mais fiéis"* — mas se o usuário selecionar `gemini-flash-lite-latest`, ele está usando o modelo mais fraco da família Gemini com o prompt mais inflado do sistema!
3. **Verificação necessária dos IDs em `GEMINI_MODELS` (`apps/web/lib/gemini.ts:25-28`):**
   - O arquivo define `flash: { id: 'gemini-3.8-flash' }` e `lite: { id: 'gemini-3.5-flash-lite' }`. Vale validar periodicamente contra `GET /v1beta/models` quais aliases/versões estão ativos e quais oferecem o melhor custo-benefício em raciocínio + function calling (no tier pago, `gemini-2.5-flash` / `gemini-3.x-flash` ou `pro` entregam timbres muito superiores a `flash-lite` por frações de centavo por timbre!).
4. **`store: false` e prefixo mutável:**
   - Usar `store: false` faz total sentido pela promessa de privacidade do OpenSonicX (não reter conversas no servidor), **mas** como não há `previous_interaction_id`, a estabilidade do prefixo (`system_instruction` + `tools` + contexto estático) é o único mecanismo para aproveitar o **implicit caching** da Google e evitar reprocessamento caro + degradação de atenção. Mutar `input[asked]` quebra exatamente isso.

### 6.2 Excesso e Complexidade de Tools (*Tool Bloat* — `tool-design`)

No exemplo do usuário, **11 tools** (12 quando TONE3000 está ativo) consomem **11.680 caracteres (~3.074 tokens)** — **31% do payload inteiro**!

Analisando cada tool na Matribox (`apps/web/lib/matriboxAgent.ts:147-232`):
- **Tools irrelevantes na maioria absoluta dos pedidos de criação de timbre:**
  - `set_drums` (1.000+ chars de schema + lista de gêneros) — só útil se o usuário pediu bateria/metrônomo!
  - `get_controls` e `set_controls` (~3.200 chars com `anyOf` de 5 objetos!) — só útil se o usuário mencionou footswitch, pedal de expressão, CTRL, quick knobs ou "ao vivo"!
  - `upload_clone` e `list_clones` (~1.200 chars) — `list_clones` é redundante (os clones preenchidos já vão no contexto!), e `upload_clone` só é útil se o usuário passou um link ou pediu para baixar/carregar captura NAM!
  - `save_preset` — só útil quando o usuário pediu para salvar!
  - `undo_edit` — só útil quando o usuário pediu para desfazer (e o editor já tem botão Undo)!
  - `get_preset` — o preset atual já está embutido em toda mensagem!
- **Impacto em modelos leves (como Flash-Lite):** Pesquisas e guias de *tool design* mostram que reduzir o conjunto de ferramentas ativas de 12 (com múltiplos `anyOf` aninhados) para **2–4 ferramentas essenciais** melhora significativamente a acurácia de argumentos e reduz alucinação de parâmetros.
- **Formato verboso de `params` em `build_tone`:**
  - Hoje: `params: [{ name: "Gain", value: 68 }, { name: "Bass", value: 44 }, ...]` (cada knob custa ~10–12 tokens de JSON!).
  - Alternativa mais limpa (ou aceitando ambos no parser): `params: { Gain: 68, Bass: 44, Middle: 66, Treble: 58 }` — reduz ~45% dos tokens de saída do modelo, diminui erros de sintaxe JSON (como o `tool_use_failed` que o próprio `openai-compat.ts:33` precisou contornar!) e facilita a leitura do modelo durante a geração.
- **Falta de campo de planejamento estruturado antes dos blocos:**
  - Se `build_tone` incluir um campo opcional (ou obrigatório na criação) `plan` / `rig_analysis` (ex.: `{ reference_rig, adaptation_notes, gain_strategy }`) **antes** de `blocks` no schema — ou se o modelo usar `thinking_level: medium` — mesmo modelos sem thinking nativo são forçados a "pensar em voz alta" sobre o rig real e o `amp-return` **antes** de gerar os tokens de `blocks`! (Na geração autorregressiva de LLMs, a ordem das chaves no JSON importa: gerar o plano antes dos blocos condiciona matematicamente as escolhas seguintes!)

### 6.3 Experiência do Usuário e Observabilidade da IA

- **Sem streaming (`stream: false`):** Em todos os adapters (`gemini.ts`, `anthropic.ts`, `openai-compat.ts`), o usuário espera de 5 a 30+ segundos olhando um spinner estático (`"Montando… 14 s"`). Mostrar etapas em tempo real (ex.: via `onStep` que já existe no `ask()` mas hoje não é exibido na UI!) ou streaming melhora muito a percepção de velocidade e confiança.
- **Ausência de "Inspetor / Diagnóstico de Timbre" ou botão de refinamento rápido:** Como criar timbre é iterativo por natureza (depende da guitarra, caixa e ouvido do músico), oferecer chips de ajuste rápido após uma resposta (`+ ganho`, `- agudo / fizz`, `+ corpo / médios`, `mais delay`, `trocar amp`) aproveita o `edit_preset` incremental e resolve em 1 clique os últimos 20% que nenhuma IA acerta de primeira sem ouvir a sala.

---

## 7. Proposta de Arquitetura Otimizada (Como Deveria Ser Montado)

### 7.1 Princípio Central: Separar Camadas Estáveis vs Dinâmicas e Reduzir Ruído Aumentando Sinal

```mermaid
flowchart LR
    subgraph Prefixo["Prefixo Imutável (Cacheável 100%)"]
        S1["System Prompt enxuto,\nsem contradições +\nEngenharia de Timbre +\n2 exemplos Few-Shot"]
        S2["Catálogo Curado e Rico\n(fatorado, com options/units,\ntags de caráter, sem lixo)"]
    end

    subgraph Dinamico["Contexto Dinâmico (Em TODO turno)"]
        D1["Perfil do Músico\n(Rig amp-return/full + Guitarra + Amp real)"]
        D2["Preset Atual Completo\n(Chain + Patch Vol + BPM + Global EQ\n+ Clones/IRs preenchidos)"]
        D3["Pedido do Usuário"]
    end

    subgraph Exec["Execução Inteligente"]
        E1["Seleção dinâmica de Tools\n(3-4 tools base; extras sob demanda)"]
        E2["generation_config por modelo\n(thinking_level: medium/high no Gemini)"]
        E3["Enforcement em código\n(amp-return em build_tone E edit_preset;\naceitar options/booleans)"]
    end

    Prefixo --> Exec
    Dinamico --> Exec
```

### 7.2 Mudanças Concretas Recomendadas

#### A. Arquitetura de Contexto e Prompt Caching (Fim dos Bugs 2, 3 e 4)
1. **Nunca mutar o prefixo entre steps de tool calling nos provedores pagos** (manter `input[asked]` intacto no `gemini.ts`, `anthropic.ts` e `openai-compat.ts`). Restringir o descarte do catálogo no 2º step **apenas** a provedores com limite apertado de TPM gratuito (como Groq Free 8k TPM), e mesmo lá **jamais** remover `AMP_RETURN_NOTE`, `CLONEs` ou `IRs`!
2. **Mover o bloco de estado do rig (`Rig`, `Guitarra/Amp`, `CLONEs` preenchidos, `IRs` preenchidos) para `current()` / contexto de TODO turno**, garantindo que:
   - Nunca desapareça no step 2 de uma chamada com `list_models`.
   - Nunca desapareça nos turnos 2, 3, 4 da conversa.
   - Reflita imediatamente se o usuário trocar `RigSelect` no meio do chat.
3. **Alinhar `MODELS_NOT_REPEATED` por pedal** (método em `ToneAgent`, não constante global do Pocket Master!): na Matribox, instruir explicitamente `list_models({ models: [...] })` ou `list_models({ modules: ["AMP"] })` (um módulo por vez se necessário).
4. **Colocar o catálogo estático no bloco cacheável (`system_instruction` ou 1º bloco de usuário imutável)** — assim, no Anthropic, OpenAI, DeepSeek e Gemini, os turnos 2..N e os steps de tool calling pagam apenas ~10%–50% pelo catálogo sem perdê-lo!

#### B. Reengenharia do Catálogo da Matribox (`mbCatalogText` v2)
Transformar os 19.267 chars de texto denso e incompleto em **~7.000–9.000 chars altamente informativos**:
1. **Filtragem contextual inteligente:**
   - Se `rig === 'amp-return'`: **Omitir 100% dos módulos `CAB` e `IR`** do catálogo enviado! (Economia imediata de **6.059 chars** + elimina o distrator que induzia a IA a colocar CAB!).
   - Se nenhum slot de `CLONE` está preenchido (e o usuário não pediu NAM): omitir as 10 linhas `Clone 1..10` (economia de **466 chars**). Se preenchidos, listar apenas os preenchidos com o nome real do usuário (ex.: `CLONE: Clone 2="JCM800 2203" [Gain, Volume, Bass, Middle, Treble]`).
   - Se nenhum slot de `IR` está preenchido (em modo `full`): omitir as 20 linhas `IR 1..20` (economia de **1.113 chars**).
   - Se o pedido não mencionar baixo nem violão (`!/baixo|bass|viol[aã]o|acoustic|ac[uú]stic/i`): omitir os ~35 modelos exclusivos de baixo e violão (economia de **~2.500 chars**). (Se o usuário pedir baixo/violão depois, entram automaticamente ou via `list_models`.)
2. **Fatoração de parâmetros comuns por módulo** (como `formatModelsCompact` já faz no Pocket Master!):
   - Em `AMP`: declarar uma vez no cabeçalho `(default params: Gain, Presence, Volume, Bass, Middle, Treble — 0..100)` e listar colchetes **apenas** nos amps que fogem desse padrão! Economia de ~2.500 chars.
   - Em `CAB` (quando `rig === 'full'`): declarar uma vez `(all CABs: Volume 0..100, Low Cut 19..2000Hz [19=off], High Cut 2000..20001Hz [20001=off])` e listar só `Nome (Gear real)`! Economia de **~3.200 chars**!
3. **Incluir o que hoje falta e causa erros sonoros:**
   - **Opções nomeadas (`options`)** de parâmetros discretos (ex.: `Bright 0=Off/1=On`, `Char 0=Cool/1=Hot`, `Low Cut 0=Off/1=100Hz/2=200Hz/3=400Hz`).
   - **Unidades físicas (`unit`)** (`ms`, `Hz`, `st`, `cents`, `%`).
   - **Micro-descrição (3–6 palavras)** para modelos sem `basedOn` (reverbs, delays, mods, EQ, `Power Amp Sat`, `GATE-FAST`).
   - **Corrigir tags de ganho de AMPs:** distinguir `clean`, `crunch`, `crunch/high-gain` (`BRIT-LD`, `HOT-A`, `LD2-A`), `high-gain`.
   - **Remover duplicatas idênticas do primeiro passe** (ex.: mostrar `HOT-A`, `HOT+A`, `LD2-A`, `LD4-A`, `GERM-A`, `MTL-4S` sem poluir com `-B`/`-C` indistinguíveis, deixando variantes disponíveis no `list_models`).
   - **Enriquecer `mbPresetText`:** incluir `Patch Volume`, `Preset Tempo (BPM)`, nomes reais de `CLONE`/`IR` ativos e aviso se `Global EQ` estiver ligado.

#### C. Reengenharia do Prompt (`system_instruction` v2)
1. **Eliminar todas as 5 contradições literais:**
   - Uma única diretriz de tamanho de resposta (sem concatenar `2-4 sentences` + `4-6 sentences`).
   - Remover `"first call list_models"` quando os parâmetros já estão no catálogo (instruir: *use o catálogo fornecido diretamente; chame `list_models` apenas se precisar de um modelo oculto/baixo/violão ou detalhes extras*).
   - Só mencionar `search_tone3000` / `upload_clone` na `system_instruction` quando TONE3000 estiver ativo ou o usuário pedir captura.
   - Alinhar as tags de ganho com as tags reais de cada pedal.
2. **Estruturar em seções claras com hierarquia visual (Markdown/XML tags):** Em vez de um bloco monolítico de texto corrido de 5.249 chars, organizar em seções curtas e escaneáveis:
   - `<role>`
   - `<rig_constraints>` (regras inegociáveis: `amp-return`, DSP ≤ 9 blocos, máximo 2 CAB/IR/CLONE)
   - `<tone_engineering>` (gain staging boost vs amp, ritmo vs lead vs clean, ordem de cadeia pré/pós-amp, compensação `amp-return` vs `full` com Low/High Cut no CAB, escalas `EQ -50..50` e `Feedback -100..100`)
   - `<approximation_policy>` (o que fazer quando o amp exato da gravação não existe no catálogo — ex.: GK 250ML → amp britânico tight + EQ + chorus/delay anos 80 — explicando honestamente a aproximação ao músico!)
   - `<examples>` (2 exemplos compactos *few-shot* de alta qualidade na Matribox)
   - `<output_rules>`
3. **Exigir raciocínio explícito de rig antes da chamada `build_tone`:**
   - Para modelos com thinking (Gemini 2.5/3.x, Claude, OpenAI o-series/GPT-5, gpt-oss): ativar `thinking_level: "medium"` (ou `"high"` no 1º turno de criação de timbre).
   - Como camada adicional portável (funciona em **qualquer** modelo, até sem thinking): adicionar um campo `tone_plan` **como primeira propriedade** de `build_tone` (ex.: `tone_plan: { reference_rig: string, approximation: string, signal_strategy: string }`), forçando o modelo a articular o rig e a estratégia de ganho antes de emitir `blocks`.

#### D. Otimização de Tools, Validação e Modelos
1. **Enforcement completo de `amp-return` em código:**
   - Adicionar a validação no `build_tone` da Matribox (`if (host.rig?.() === 'amp-return' && cabsOn(planned) > 0) throw new Error(AMP_RETURN_REFUSAL)`).
   - No `edit_preset`, bloquear qualquer estado resultante com `cabsOn(next) > 0` quando o usuário estiver editando/criando em `amp-return` (ou avisar e desligar automaticamente se um CAB antigo ficou ligado).
2. **Aceitar opções nomeadas e booleanos em `mbCheckParamValue`:** Alinhar com `packages/core/src/assistant/change.ts`, aceitando `true`/`false`, `"on"`/`"off"` e `param.options` (case-insensitive) na Matribox.
3. **Carregamento dinâmico (ou enxuto) de tools:**
   - **Sempre presentes (core):** `build_tone`, `edit_preset`, `list_models`, `undo_edit`. (4 tools ≈ ~3.500 chars em vez de 11.680 chars — **-70% de schema bloat!**)
   - **Condicionais:**
     - `save_preset` apenas se houver intenção de salvar (ou manter se compacto — é pequeno, ~350 chars).
     - `get_controls` / `set_controls` quando a mensagem mencionar footswitch/expressão/knobs/ao vivo/palco/live (ou toggle "Configurar controles ao vivo").
     - `set_drums` quando mencionar bateria/ritmo/metrônomo/praticar/drum/beat.
     - `search_tone3000` / `upload_clone` quando TONE3000 estiver logado ou a mensagem mencionar clone/NAM/captura/TONE3000/https.
     - `set_preset_tempo` / `set_patch_volume` (novas capacidades de baixo custo, integradas em `build_tone` / `edit_preset` opcionais!).
4. **Calibrar `generation_config` e curadoria de modelos por capacidade:**
   - Em `gemini.ts`: enviar `generation_config: { thinking_level: isLiteOrFast ? 'medium' : 'medium' }` (testável via evals entre `medium` e `high`; e em `gemini-flash-lite-latest`, `medium` ou `high` é **essencial** para criar timbres!).
   - Em `providers.ts` / `PaidProviders.tsx`:
     - Desacoplar `thorough` de "é pago" (decidir o nível de detalhe do catálogo e o `thinking_level` pela **capacidade do modelo**, não pelo fato de ser chave paga).
     - Destacar na UI do seletor de modelos um selo simples (ex.: ★ Recomendado para timbres: `gemini-2.5-flash` / `gemini-2.5-pro` / `claude-sonnet` / `gpt-5-mini`; aviso discreto em modelos `*-lite` / `*-nano` de que são mais rápidos/baratos, porém menos precisos para recriar timbres complexos).
   - Exibir o progresso dos steps (`onStep`) na UI do `AssistantPanel` (ex.: *"Aplicando cadeia na Matribox…"*), e considerar streaming de texto final nos adapters.

### 7.3 Antes vs. Depois na Query do Exemplo do Usuário (*Adrian Smith — Moonchild*)

| Aspecto | Hoje (Query RAW atual) | Proposta Otimizada |
|---|---|---|
| **Tamanho total do 1º request** | **37.464 chars (~9.860 tokens)** | **~12.000–15.000 chars (~3.200–3.900 tokens)** (**-60%**) |
| **CABs / IRs em `amp-return`** | 81 modelos (6.059 chars) enviados + `build_tone` sem bloqueio | **0 modelos enviados** + bloqueio em código no `build_tone` e `edit_preset` |
| **Opções / Unidades no catálogo** | Omitidos (99 `options` e 25 `units` invisíveis) | Incluídos (`0=Off/1=On`, `ms`, `Hz`, `Low Cut 0=Off/1=100Hz...`) |
| **Tools enviadas** | 11–12 tools (11.680 chars, 10+ `anyOf`) | 4–5 tools relevantes (~3.800 chars) + `tone_plan` estruturado |
| **Gemini `generation_config`** | Ausente (`thinking_level` default mínimo no Flash-Lite) | `generation_config: { thinking_level: "medium" }` (ou `"high"` no 1º turno) |
| **Persistência do `amp-return`** | Apagado após step 0 e em todos os turnos seguintes | Presente em 100% dos steps e turnos; prefixo estático cacheado |
| **Contradições na `system_instruction`** | 5 contradições literais | 0 contradições; regras de gain staging lead, `amp-return` e 2 few-shots |
| **Qualidade esperada (mesmo em Flash-Lite)** | Genérico (sem boost calibrado, sem delay/chorus 80s ou com CAB) | Rig fiel adaptado (TS9 boost + Marshall/BE tight + EQ `amp-return` + Chorus pós + Digital Delay 80s + Plate) |

---

## 8. Como Medir de Verdade: Proposta de Suíte de Evals Musicais

O projeto já tem excelente disciplina de testes unitários e E2E (`node:test` + Playwright), mas **zero testes de qualidade do timbre gerado**. Sem evals, toda edição de prompt vira tentativa-e-erro subjetiva.

Recomenda-se criar uma suíte leve de **Tone Evals** (rodável sob demanda com uma chave real, ex.: `npm run eval:tones`) com **15 casos de referência** cobrindo:
1. *Adrian Smith — Moonchild (Lead 80s)* — Matribox `amp-return` (rig não presente literalmente no catálogo → testa aproximação GK 250ML + boost TS9 + chorus/delay pós-amp + zero CAB).
2. *Metallica — Black Album (Rhythm)* — Matribox `full` (testa Mesa/Boogie + Graphic EQ V-shape + CAB 4x12 + Low/High Cut + Gate firme + Delay off).
3. *Van Halen — Eruption / Fair Warning* — Matribox `full` (testa Plexi cranked + Phase 90 pré-amp + Echo/Plate).
4. *David Gilmour — Comfortably Numb (Solo)* — Matribox `full` (testa Big Muff `SUST-F` + amp limpo/Hiwatt + delay ~420 ms + reverb).
5. *SRV — Pride and Joy* — Pocket Master / Smart Box `full` (testa TS808 + Fender limpo/breakup, mids/agudos, sem high gain).
6. *Clean Jazz / Ambient* — Matribox `full` (testa JC-120 / Fender Twin + Comp + Chorus/Reverb alto).
7. *Com CLONE carregado ("JCM800 2203")* — testa preferência por `Clone n` quando compatível e rejeição quando incompatível (ex.: pedir Fender Twin com clone de 5150).
8. *Follow-up multi-turno* ("agora mais quente e menos agudo", depois "troca o amp para um Mesa") — testa preservação de `amp-return`, uso de `edit_preset` e ausência de explosão de `list_models`.

### Rubrica de Avaliação em 2 Camadas
- **Camada 1 — Verificações Determinísticas (custo zero, 100% objetivas):**
  - 0 blocos `CAB`/`IR` quando `rig === 'amp-return'`.
  - 0 erros de validação de tool / ≤ 2 chamadas por pedido.
  - Ordem de sinal válida (`DRV` antes de `AMP`; `DLY`/`RVB` depois de `AMP` e `CAB`; `MOD` de chorus pós-amp em leads).
  - Gain staging coerente (em boosts de solo/metal: `DRV Gain ≤ 30` e `DRV Volume ≥ 65`; em `EQ`: bandas dentro de `±15`; em `full` high-gain: `CAB High Cut ≤ 12000` Hz se ajustado).
  - Respeito ao limite de DSP (≤ 9 blocos, ≤ 2 CAB/IR/CLONE).
- **Camada 2 — LLM-as-Judge (com modelo forte como Gemini Pro / Claude Sonnet) + Teste Cego A/B no Pedal Real:**
  - Comparar par a par (Prompt Atual vs Prompt v2; Flash-Lite vs Flash vs Pro) pontuando de 1 a 5: *fidelidade histórica ao rig*, *coerência dos knobs*, *adaptação ao `amp-return`* e *qualidade da explicação em PT-BR*.

---

## 9. Roadmap Priorizado de Execução

| Fase | Entregas | Esforço | Impacto na Qualidade do Timbre |
|---|---|---:|---|
| **P0 — Correções Críticas & API** | 1) Adicionar guard `amp-return` no `build_tone` da Matribox (e endurecer `edit_preset`).<br>2) Parar de apagar `AMP_RETURN_NOTE`, `CLONEs` e `IRs` em `text.later` e incluí-los em todos os turnos.<br>3) Enviar `generation_config: { thinking_level: 'medium' }` na Gemini Interactions API.<br>4) Parar de mutar `input[asked]`/`messages[asked]` em provedores pagos (preservando prompt caching e `thought` signatures).<br>5) Corrigir `MODELS_NOT_REPEATED` específico para a Matribox. | Baixo (1–2 dias) | **Muito Alto** — elimina falhas grotescas (CAB no FX return, esquecimento de rig e raciocínio desligado no Flash-Lite) |
| **P1 — Catálogo Enxuto & Rico + Prompt v2** | 1) Filtrar `CAB`/`IR` em `amp-return`, slots vazios e modelos baixo/violão quando irrelevantes.<br>2) Fatorar parâmetros comuns em `AMP`/`CAB` e incluir `options`, `units`, micro-descrições e `crunch/high-gain`.<br>3) Reescrever `INSTRUCTIONS` + `TONE_STYLE_GUIDE` sem contradições, com regras de boost de lead, compensação `amp-return`/`full` (Low/High Cut), política de aproximação e 2 exemplos *few-shot*.<br>4) Aceitar `options`/booleanos em `mbCheckParamValue`.<br>5) Expor `Patch Volume`, `BPM`, nomes reais de `CLONE`/`IR` e `Global EQ` em `mbPresetText`. | Médio (2–4 dias) | **Máximo** — corta ~60% do ruído, devolve visibilidade real dos knobs e eleva drasticamente a precisão musical |
| **P2 — Tool Consolidation, Perfil do Rig & UX** | 1) Roteamento dinâmico de tools (4–5 tools core por padrão; `set_controls`/`set_drums`/`upload_clone` sob demanda) + campo `tone_plan` antes de `blocks` + aceitar `params` como mapa opcional.<br>2) Expandir `RigSelect` com perfil opcional de guitarra/captador e amp/caixa real.<br>3) Sinalizar modelos recomendados vs econômicos (`-lite`) no `<select>` de `PaidProviders.tsx` e desacoplar `thorough` de "é pago".<br>4) Mostrar progresso por etapa (`onStep`) e chips de ajuste rápido pós-resposta. | Médio (3–5 dias) | **Alto** — melhora consistência em modelos econômicos e personaliza o timbre para o equipamento real do usuário |
| **P3 — Suíte de Evals & Calibração Contínua** | 1) Criar suíte de 15 casos de referência (incluindo *Adrian Smith — Moonchild*) com verificadores determinísticos + LLM-as-Judge.<br>2) Rodar benchmark comparando `gemini-flash-lite-latest` (com/sem `thinking_level`), `gemini-flash`, `claude-sonnet`, `gpt-5-mini` e `gpt-oss-120b`. | Baixo-Médio (2 dias) | **Estruturante** — impede regressões futuras e valida cada melhoria com dados objetivos |

---

## 10. Resposta Final à Pergunta do Usuário

> *"Eu não sei se isso está bem otimizado com a melhor query possível."*

**Não está.** A query atual envia **quase 10.000 tokens** misturando **6 KB de modelos proibidos (`CAB`/`IR`)**, **11,7 KB de 12 tools** (muitas irrelevantes) e **instruções com 5 contradições literais**, enquanto **omite informações vitais dos knobs** (99 opções nomeadas, 25 unidades físicas, 69 descrições, BPM, Patch Volume), **não ativa `thinking_level` na Gemini Interactions API** para o `gemini-flash-lite-latest`, **apaga o aviso de `amp-return` após o 1º step** e **não impede `build_tone` de ligar um CAB no FX return**.

Mesmo antes de qualquer grande refatoração, duas mudanças isoladas já devem mostrar salto perceptível imediato ao testar o prompt do *Adrian Smith — Moonchild*:
1. **Trocar o modelo selecionado** de `gemini-flash-lite-latest` para um modelo `flash` completo (ou `pro` / `claude-sonnet` / `gpt-5-mini`) **ou** ativar `generation_config.thinking_level: "medium"/"high"` na Interactions API.
2. **Aplicar o pacote P0 + P1** (cortar o ruído do catálogo em 60%, incluir `options`/`units`/tags reais, blindar `build_tone` + persistir `amp-return`, e substituir o prompt contraditório por regras reais de gain staging de lead + `amp-return` + 2 exemplos few-shot).
