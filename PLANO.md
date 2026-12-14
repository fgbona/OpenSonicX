# Plano de correção e otimização do assistente de timbre (IA) — OpenSonicX

> **Para quem implementa (Fable 5.2):** este plano é a especificação. Ele parte de `ANALISE-IA.md` (auditoria feita por outra IA), mas **não** a segue cegamente: cada achado foi conferido no código em `main` (`1cd0292`, v2.0.4) e recebeu um veredito na seção 1. Onde este plano e a análise divergem, **vale este plano**. Siga as tarefas na ordem das fases; cada tarefa traz arquivos, interfaces, testes e critério de pronto. Registre qualquer decisão que fuja do plano no PR da tarefa, com o motivo.

**Objetivo:** fazer o assistente gerar timbres musicalmente corretos e respeitar sempre o rig do músico ("Sem simulação de cab"), nas três pedaleiras (Pocket Master, Smart Box, Matribox II Pro) e em qualquer provedor, inclusive modelos leves como `gemini-flash-lite-latest`.

**Arquitetura alvo, em uma frase:** prefixo estável e cacheável (instruções + catálogo curado) + um bloco de **estado** que vai em **todo** request (rig, perfil do equipamento, preset atual, clones/IRs) + regras de rig impostas **em código** + medição por evals antes e depois de mexer no prompt.

---

## 0. Restrições globais (valem para todas as tarefas)

São as regras do dono do projeto. Nenhuma tarefa as relaxa.

- **Idioma:** código, identificadores, commits, CHANGELOG e versões em inglês. Textos de UI em EN e PT-BR (`apps/web/lib/messages.ts`, `siteMessages.ts`). Prompts para a IA em inglês.
- **Commits:**
  - Conventional commits com corpo detalhado.
  - Assinados por SSH (`git commit -S`). Se a assinatura falhar, **pare** e peça ao dono para destravar o 1Password. Nunca contorne.
  - Sem linhas de atribuição a IA.
  - `git add` só com caminhos explícitos. Nunca `git add -A`, nunca `git stash` sem argumentos.
  - Uma entrada no CHANGELOG em `## [Unreleased]` por PR.
- **Branches:** um branch e um PR por tarefa, ou por grupo pequeno de tarefas da mesma fase. Use git worktree e não mexa na cópia principal. Comandos git de rotina podem ser executados sem perguntar.
- **Merge:** só com CI verde, via `gh pr merge N --squash --match-head-commit <sha>`. **Nunca `--admin`.** Cada merge precisa de OK explícito do dono. Se aparecer BLOCKED, pergunte.
- **Releases:** só com OK do dono. Toda release atualiza o README, `docs/` e o /about (`apps/web/lib/siteMessages.ts`, EN e PT).
- **Testes:**
  - Rode no host de build: `ssh build@192.168.1.254`, com `export PATH=$HOME/.nvm/versions/node/v24.22.3/bin:$PATH`.
  - Sincronize com `rsync` excluindo `node_modules`, `.git`, `*.wav`, `*.nam`, `*.clo`, `*.prst`, `alg_data.json`, `captures`, `*probe*.log`, `manuals` e `*.pdf`.
  - As únicas falhas aceitáveis são as de fixtures NAM/CLO/WAV/IR.
  - Use uma porta de Playwright única por agente.
- **TDD:** escreva o teste, veja-o falhar e só então implemente. Todo bug deste plano ganha um teste de regressão.
- **Segurança:**
  - Nunca receba, digite ou use chaves de API ou tokens reais. Evals com modelo real são rodados **pelo dono**, com a chave em variável de ambiente.
  - Nunca escreva numa pedaleira real: não toque em P01–P04 e use P31–P33 só se o dono pedir, com ele presente.
  - Nunca envie frames de firmware ou bootloader.
  - Nunca faça commit de `alg_data.json`, dados ou manuais da Sonicake, arquivos `.prst` reais ou uploads do dono.
  - Não copie código do Hotone AmperoMini; ideias apenas.
- **Paridade:** toda regra de comportamento vale para as três pedaleiras. O que for comum mora em `packages/core/src/assistant/`; o que for específico mora no agente da pedaleira.
- **Bloqueio de permissão:** se um comando for negado, pare e relate. Não contorne nem peça a outro agente.

---

## 1. Avaliação da `ANALISE-IA.md`

Legenda:
- **Confirmado:** verifiquei no código e está certo.
- **Parcial:** o problema existe, mas o diagnóstico ou a solução proposta precisa de ajuste.
- **Não verificado:** depende de documentação externa; confira antes de implementar.
- **Rejeitado:** não entra no plano.

### 1.1 Bugs

| # | Achado da análise | Veredito | Observação |
|---|---|---|---|
| B1 | `build_tone` da Matribox não tem a trava de `amp-return` (`matriboxAgent.ts:303-307`) | **Confirmado** | O PR **#376** já corrige isso com teste e está com o CI verde, mas não foi mesclado. A tarefa 1.1 parte dele. |
| B1b | `edit_preset` só impede *aumentar* o número de CAB/IR ligados. Um CAB que já estava ligado continua ligado e pode até trocar de modelo. | **Confirmado** | A política está decidida na seção 2, decisão D1. |
| B2 | Depois do 1º passo, `text.later` substitui `text.first` e apaga o aviso de rig, os clones e os IRs. Os follow-ups também nunca recebem esse contexto. | **Confirmado** | `requestTexts` em `assistant.ts:202-206` monta `later` só com `agent.current()`. Na Matribox, `current` é `mbPresetText` e não inclui o aviso de rig nem clones ou IRs. Na Pocket Master e na Smart Box, `current` é `currentPresetText` e também não inclui o aviso. Afeta as três pedaleiras e os quatro adapters (`gemini.ts:123`, `openai-compat.ts:160`, `anthropic.ts:101`). Esse é provavelmente o motivo de a IA "esquecer" o modo sem cab. |
| B3 | `MODELS_NOT_REPEATED` traz a sintaxe da Pocket Master (`"AMP, DRV"`) e é enviado também na Matribox | **Confirmado** | É uma constante global em `assistant.ts:195`. O `list_models` da Matribox recebe `models` e `modules`, não `block`. |
| B4 | Reescrever `messages[asked]` quebra o cache de prompt pago (Anthropic grava o cache a 1,25× e nunca o lê) | **Confirmado** | Na Anthropic a reescrita só acontece quando não há bloco `thinking`, mas nesse caso o cache gravado se perde. Para Gemini e OpenAI o efeito é o mesmo em princípio (o prefixo muda). |
| B4b | Mutar o `input` antes de reenviar passos com `thought` arrisca erro de assinatura no Gemini | **Não verificado** | Plausível, mas não observado. Com a tarefa 1.4 o problema deixa de existir, porque o prefixo não será mais mutado nos provedores pagos. |
| B5 | `mbCheckParamValue` só aceita número ou divisão de tempo, e não aceita `true`/`"on"`/nome de opção | **Confirmado** | `packages/core/src/matribox/edit.ts:58-78`. Na Pocket Master, `assistant/change.ts` (`typedValue`) aceita. |
| B6 | `mbPresetText` não mostra Patch Volume, BPM, nomes de CLONE e IR nem o estado do Global EQ | **Confirmado** para o texto (`matriboxText.ts:102-105`) | O chat da Matribox não ter como alterar BPM e volume é **plausível**; confira as ferramentas antes da tarefa 2.2. |
| B7 | `providers.ts:149-157` força `thorough: true` para todo modelo pago, inclusive os "lite" | **Confirmado** | Decisão D5. |
| B8 | O Gemini não recebe nenhuma configuração de raciocínio (`gemini.ts:106`) | **Confirmado**: o body só tem `model`, `store`, `system_instruction`, `tools` e `input` | O **nome do campo** (`generation_config.thinking_level`?), os valores aceitos e o comportamento padrão de cada modelo **não foram verificados**. Consulte a documentação oficial da Interactions API antes de implementar (tarefa 1.5). |
| B9 | `mbAmpVoice` classifica o JCM800 (`BRIT-LD`), o Friedman BE e o Mark IIC+ como "crunch" | **Parcial** | Vem do campo `type` da própria unidade ("Drive"), não de um erro nosso. Vale sobrescrever pelo nosso `model-text.json` (dado nosso), mas a prioridade é baixa (tarefa 2.1). |

### 1.2 Prompt e contexto

| Achado | Veredito | Observação |
|---|---|---|
| Contradição "two to four sentences" × "four to six sentences" | **Confirmado** | Aparece nas três pedaleiras quando `thorough` está ligado. |
| "first call list_models" na Matribox, apesar de o catálogo `thorough` já trazer os parâmetros | **Confirmado** | Força uma chamada extra, que dispara o B2. |
| "crunch to high gain" aparece no guia comum, mas a Matribox não tem esse rótulo | **Confirmado** para a Matribox | Confira a função `gainClass` nas outras pedaleiras e escreva o rótulo pela pedaleira. |
| As instruções mencionam `search_tone3000` mesmo quando a ferramenta não é enviada | **Confirmado** | `matriboxAgent.ts:409` remove a ferramenta, mas o texto continua citando-a. |
| A regra de delay prejudica leads | **Parcial** | A regra já diz "unless the style is known for it". O defeito real é não distinguir base de solo, o que a tarefa 2.3 resolve. |
| O catálogo não traz opções nomeadas nem unidades | **Confirmado** | `mbCatalogText` mostra `0..1` e omite a unidade; `MbParam.options` e `unit` existem e não são usados ali. |
| O catálogo não traz descrições | **Confirmado** | `mbCatalogText` não usa `description`; só `mbModelsText` (o `list_models`) usa. |
| CAB e IR são listados mesmo no modo sem cab, junto com slots vazios e modelos de baixo e violão | **Confirmado** | Isso é ruído e, pior, convida a IA a usar CAB. |
| Faltam regras de engenharia de timbre (boost de solo, ordem pré e pós-amp, compensação para o retorno de efeitos, Low Cut e High Cut no modo `full`) | **Confirmado** | É o núcleo da tarefa 2.3. |
| Os valores de 3.1 e 3.3 da análise ("Adrian Smith usava Gallien-Krueger 250ML", "TS9", a cadeia de referência) | **Rejeitado como verdade** | São afirmações sobre artistas que não foram verificadas. **Nada específico de artista entra no prompt.** A cadeia da seção 3.3 só pode servir de inspiração para *faixas* de valores nos evals. |
| Os tamanhos medidos (cerca de 37 KB e 9,9 mil tokens) | **Coerente** | A minha captura do mesmo pedido, com JSON indentado, deu cerca de 49 KB. A ordem de grandeza é a mesma. |

### 1.3 Ferramentas, provedores e UX

| Proposta | Veredito | Observação |
|---|---|---|
| Escolher as ferramentas por palavra-chave do pedido | **Rejeitado como está** | É frágil em PT e EN e quebra pedidos legítimos. Em vez disso: as instruções só citam as ferramentas que foram enviadas, as descrições e schemas ficam mais curtos, e a decisão sobre esconder ferramentas vem dos números dos evals (tarefa 3.3, opcional). |
| Campo `tone_plan` como primeira propriedade de `build_tone` e `edit_preset` | **Aceito** | Barato e funciona em qualquer modelo. Opcional no schema e ignorado pelo código (tarefa 2.4). |
| `params` como mapa (`{Gain: 68}`) | **Aceito**, aceitando os dois formatos | Sem quebrar o formato atual (tarefa 2.4). |
| Indicar modelos recomendados e avisar nos "lite" e "nano" | **Aceito**, em versão simples | Tarefa 3.1. |
| Perfil "Meu equipamento" (guitarra, captador, amp e caixa reais) | **Aceito** | Um campo de texto livre, salvo e enviado no bloco de estado (tarefa 3.2). |
| Streaming de resposta | **Fora do escopo** | Não melhora o timbre. |
| Chips de ajuste rápido | **Fora do escopo** | Só se o dono pedir. |
| Mostrar o progresso das etapas (`onStep`) | **Opcional** | Tarefa 3.4, só se for barato. |
| Suíte de evals | **Aceito, e antecipado** | Vira a Fase 0, porque sem um baseline não dá para provar que o prompt novo é melhor. |

---

## 2. Decisões tomadas por este plano

- **D1 — Política de rig no modo sem cab (`rig === 'amp-return'`):**
  - `build_tone` (Matribox), que substitui a cadeia: recusa qualquer CAB/IR **ligado**. Um CAB/IR desligado é permitido.
  - `edit_preset`, nas três pedaleiras: recusa ligar, adicionar ou trocar o modelo de um CAB/IR ligado. Se o preset **já tinha** um CAB/IR ligado, a IA não é forçada a mexer nele, mas o bloco de estado avisa: "this preset has a CAB/IR on while the person plays into an amp's FX return; turn it off unless they ask to keep it". **Não desligue sozinho.** O preset é do músico, e desligar sem pedir surpreende.
  - Mensagem de erro única, `AMP_RETURN_REFUSAL`, em `packages/core/src/assistant/chat.ts`.
- **D2 — Bloco de estado em todo request:**
  - O que a IA precisa saber para não errar vai em **todo** request de **toda** mensagem: rig, perfil do equipamento, preset atual, clones e IRs preenchidos, BPM, volume e Global EQ.
  - O que pode sair depois do 1º request é só o **catálogo**, e apenas nos provedores gratuitos com limite de tokens por minuto.
- **D3 — Prefixo estável nos provedores pagos:** nos pagos, o `input`/`messages` nunca é mutado. Assim o cache de prompt funciona. A economia de tokens (tirar o catálogo depois do 1º request) só vale para os provedores gratuitos com limite apertado: Groq gratuito e o plano gratuito do Gemini. O código decide isso por uma flag do provedor, e não por "pago ou gratuito" espalhado pelo código.
- **D4 — Sem afirmações de artista no prompt.** Exemplos few-shot usam estilos genéricos ("80s British hard-rock lead", "tight modern metal rhythm"), nunca "o rig do fulano".
- **D5 — `thorough` deixa de significar "pago".** A riqueza do catálogo e das instruções passa a ser decidida por um único campo de capacidade do modelo, que cobre se ele precisa de contexto enxuto e qual nível de raciocínio usar. O padrão para pagos continua sendo o catálogo completo, porque o catálogo novo (tarefa 2.1) já é menor. Os modelos "lite" e "nano" recebem raciocínio ativado, quando o provedor suporta, e um aviso na interface.
- **D6 — Uma fonte de verdade para o guia de timbre:** `TONE_STYLE_GUIDE` continua em `packages/core/src/assistant/style.ts` e é usado pelo chat das três pedaleiras, pelo MCP standalone (`apps/mcp`) e pela conexão de IA do desktop (`apps/desktop/src/ai-server.ts`). Ao reescrever o guia, atualize as três superfícies juntas.

---

## 3. Fases e tarefas

Ordem obrigatória: **Fase 0 → 1 → 2 → 3**. A Fase 1 pode virar uma release de correção (2.0.5), se o dono quiser. As Fases 2 e 3 viram 2.1.0.

### Fase 0 — Baseline mensurável

#### Tarefa 0.1 — Testes de "forma do request" (offline, sem rede)

A ideia é transformar a captura que fizemos à mão (fetch falso que guarda o primeiro body) num teste permanente.

- **Criar:** `apps/web/test/request-shape.test.ts`.
- **Usar:** os hosts falsos já existentes:
  - `FakePedal({ smartBox: true })` com `pocketMasterAgent`, como em `test/smart-box-tone-flow.test.ts`;
  - `FakeMatribox` com `MB_CATALOG` e `matriboxAgent`, como em `test/matribox-agent.test.ts`.
- **Para cada pedaleira**, nas combinações rig {`full`, `amp-return`} × provedor {Gemini, OpenAI-compat (Groq), Anthropic}, capture **todos os requests** de um fluxo com duas chamadas de ferramenta (`list_models` e depois `build_tone`/`edit_preset`). O modelo falso responde com chamadas de ferramenta prontas.
- **Asserções**, que nascem falhando e ficam verdes ao longo da Fase 1:
  1. Com `amp-return`, o texto `How the person plays` aparece em **todos** os requests de **todas** as mensagens (1ª, 2º passo e follow-up).
  2. Clones e IRs preenchidos aparecem em todos os requests.
  3. Nos provedores pagos, o prefixo (system + 1ª mensagem) é **idêntico, byte a byte**, entre o request 0 e o request N da mesma mensagem.
  4. O texto de follow-up da Matribox não contém `"AMP, DRV"`.
  5. As instruções não citam ferramentas que não estão em `tools`.
  6. As instruções não contêm duas regras de tamanho de resposta.
- Registre também o tamanho de cada request num log de teste, para servir de baseline na Fase 2.

#### Tarefa 0.2 — Eval com modelo real (rodado pelo dono)

- **Criar:** `apps/web/eval/tones.ts` e o script `"eval:tones"` em `apps/web/package.json`. O script **não** entra no `npm test` nem no CI.
- **Funcionamento:**
  - Lê o provedor, o modelo e a chave de variáveis de ambiente (`OSX_EVAL_PROVIDER`, `OSX_EVAL_MODEL`, `OSX_EVAL_KEY`). Nunca grava a chave em disco nem a imprime em log.
  - Roda os casos contra os hosts falsos, sem pedaleira real.
  - Grava em `apps/web/eval/results/<data>-<modelo>.json` a cadeia final, as chamadas e os erros. Ponha `results/` no `.gitignore`.
- **Casos**, no mínimo 8:
  1. 80s British lead, `amp-return`, Matribox.
  2. Tight modern metal rhythm, `full`, Matribox.
  3. Clean ambient, `full`, Matribox.
  4. Blues crunch com overdrive, `full`, Smart Box.
  5. 80s lead, `amp-return`, Smart Box.
  6. Clean, Pocket Master.
  7. Follow-up de duas mensagens em `amp-return` ("mais quente", depois "troca o amp para um Mesa").
  8. Matribox com um clone preenchido de nome compatível e outro incompatível.
- **Verificações determinísticas** (os limites ficam como constantes no arquivo do eval):
  - nenhum CAB/IR ligado com `amp-return`;
  - até 3 requests por pedido e nenhum erro de ferramenta repetido;
  - drive antes do amp;
  - delay e reverb depois do amp;
  - em lead, o drive usado como boost tem `Gain ≤ 35` e `Volume ≥ 60`;
  - bandas de EQ dentro de ±15;
  - na Matribox, no máximo 9 blocos e no máximo 2 entre CAB, IR e CLONE.
- **Opcional:** um juiz LLM (rubrica de 1 a 5) atrás de `OSX_EVAL_JUDGE=1`.
- **Critério de pronto:** o dono roda `npm run eval:tones` com `gemini-flash-lite-latest` e com um modelo forte e guarda os resultados **antes** da Fase 1. Esse é o baseline.

### Fase 1 — Bugs (P0)

#### Tarefa 1.1 — Trava de rig completa (B1, B1b, D1)

- **Partir do PR #376.** Revise o diff, que tem 27 linhas: trava em `build_tone` e um teste. Se estiver correto, peça OK ao dono e mescle. Senão, refaça neste branch.
- **Implementar o resto da D1:**
  - **Matribox:** em `apps/web/lib/matriboxAgent.ts`, crie um helper no nível do módulo, `cabsOn(catalog, chain)`, usado por `build_tone` e `edit_preset`. No `edit_preset`, recuse também a troca de modelo de um CAB/IR ligado.
  - **Pocket Master e Smart Box:** em `packages/core/src/assistant/chat.ts`, o mesmo para o bloco `ir`. Confira também se existe um bloco `cab` no catálogo dessas pedaleiras.
  - **Aviso no bloco de estado:** o aviso de "CAB/IR já ligado" faz parte do bloco de estado da tarefa 1.2.
- **Fora do chat:** o MCP standalone (`apps/mcp`) e o `ai-server` do desktop não têm um conceito de rig no código. Só relate no PR. Se for fácil passar o rig da janela do editor para o `ai-server` através do `aiBridge`, faça; senão, deixe registrado como débito.
- **Testes:**
  - Matribox: `build_tone` com CAB ligado é recusado e nada é aplicado.
  - Matribox: `build_tone` com CAB desligado é aceito.
  - `edit_preset` que troca o modelo de um CAB ligado é recusado com `amp-return`.
  - Com rig `full` nada muda.
  - Smart Box: o mesmo conjunto, para o IR.

#### Tarefa 1.2 — Bloco de estado em todo request (B2, D2)

- **Interface em `apps/web/lib/assistant.ts`:**
  ```ts
  interface ToneAgent {
    /** Instruções estáveis (cacheáveis). */
    instructions(detail: Detail): string;
    /** Catálogo estável (cacheável); pode sair depois do 1º request só nos provedores com `lean`. */
    catalog(detail: Detail): string;
    /** Estado que vai em TODO request: rig + perfil + preset + clones/IRs + avisos. */
    state(): string;
    /** Dica de follow-up própria da pedaleira (substitui MODELS_NOT_REPEATED). */
    modelsHint: string;
    // ...demais membros atuais (tools, acts, runner, watch, offerSave, pedalName)
  }
  ```
  `context()` e `current()` deixam de existir e viram `catalog()` + `state()`. Atualize `pocketAgent.ts`, `matriboxAgent.ts` e quem mais implementar `ToneAgent`.
- **`requestTexts`:**
  - 1ª mensagem: `catalog + state + Request`.
  - Requests seguintes do mesmo pedido, nos provedores `lean`: `state + Request`.
  - Requests seguintes nos demais provedores: o texto não muda.
  - Follow-ups (`turns.length > 0`): `modelsHint` (só nos `lean`) + `state` + `Request`.
  - O estado sempre reflete o rig **no momento do request**, de modo que trocar o `RigSelect` no meio da conversa vale na hora.
- **Mover:**
  - `AMP_RETURN_NOTE` sai de `chatContext()` e de `matriboxAgent.context()` e passa para `state()`;
  - `capturesText` e `irsText` passam para `state()`.
- **Testes:** as asserções 1, 2 e 4 da tarefa 0.1 ficam verdes.

#### Tarefa 1.3 — Dica de follow-up por pedaleira (B3)

- `modelsHint` na Pocket Master e na Smart Box: o texto atual.
- `modelsHint` na Matribox: `before changing models, call list_models once with the models you want, e.g. {"models": ["BRIT-LD", "SKR2"]}`. Não use `modules` com vários módulos, porque a resposta fica enorme.
- Remova `MODELS_NOT_REPEATED` de `assistant.ts`.
- **Teste:** follow-up da Matribox não contém `"AMP, DRV"` e contém `"models"`.

#### Tarefa 1.4 — Prefixo estável e cache (B4, D3)

- **Flag por provedor:** `lean: boolean`. É `true` no Groq gratuito e no plano gratuito do Gemini, e `false` nos pagos (`PAID` em `providers.ts`). O adapter recebe a flag nas opções.
- **Nos adapters `gemini.ts`, `openai-compat.ts` e `anthropic.ts`:**
  - `input[asked] = text.later` e `messages[asked] = ...` só acontecem quando `lean` é verdadeiro.
  - Na Anthropic, preserve a lógica atual de `signed` (não mexer depois de um bloco `thinking`).
- **Cache:** o catálogo vai no 1º bloco da mensagem (já é assim), e o `state()` vai num bloco separado depois dele. Assim o catálogo fica cacheável mesmo quando o estado muda. Na Anthropic, `cache_control` vai no bloco do catálogo e não no do estado.
- **Testes:** a asserção 3 da tarefa 0.1 (prefixo idêntico nos pagos) e um teste de que nos `lean` o catálogo some depois do 1º request, mas o estado continua.

#### Tarefa 1.5 — Raciocínio no Gemini (B8)

1. **Antes de codar:** leia a documentação oficial atual da Gemini Interactions API (`generativelanguage.googleapis.com`, endpoint `/v1beta/interactions`) e registre no PR:
   - o nome exato do campo de configuração de raciocínio e dos valores;
   - quais modelos o aceitam;
   - o que acontece quando um modelo não o aceita.

   **Não confie** no nome sugerido pela análise (`generation_config.thinking_level`) sem confirmar.
2. **Implementação:**
   - envie o nível de raciocínio a partir do campo de capacidade da D5 (pagos: médio; plano gratuito: o que couber no limite);
   - se a API recusar o campo para um modelo, repita uma vez sem ele e guarde o resultado na sessão, para não errar de novo.
3. **Faça o mesmo** onde o provedor oferecer o equivalente e o código ainda não usar, por exemplo `reasoning_effort` em outros modelos OpenAI-compat que o aceitam. Confirme cada um na documentação do provedor.
4. **Testes:** com fetch falso, confira que o body inclui o campo, e que um 400 "unknown field" leva a uma nova tentativa sem o campo.

#### Tarefa 1.6 — Valores nomeados na Matribox (B5)

- Em `packages/core/src/matribox/edit.ts`, `mbCheckParamValue` passa a aceitar:
  - booleanos;
  - `"on"`/`"off"`;
  - o nome de uma opção de `param.options`, sem diferenciar maiúsculas de minúsculas, convertido no índice.
- A lógica de divisões de tempo e Sync continua como está.
- Reaproveite a lógica de `packages/core/src/assistant/change.ts` (`typedValue`) se ela puder ser compartilhada sem acoplar os catálogos; senão, escreva um helper pequeno no próprio `edit.ts`.
- **Testes em `packages/core/test/`:**
  - `true` → 1;
  - `"On"` → 1;
  - nome de opção → índice;
  - opção inexistente → erro que lista as opções válidas;
  - divisões continuam funcionando.

**Fim da Fase 1:** o dono roda o eval de novo e compara com o baseline. Se quiser, release 2.0.5.

### Fase 2 — Catálogo e prompt

#### Tarefa 2.1 — Catálogo curado

**Matribox (`mbCatalogText` em `apps/web/lib/matriboxText.ts`), nova assinatura:**
```ts
mbCatalogText(catalog: MbCatalog, opts: { detail: Detail; rig: PlayRig; filledClones: readonly number[]; filledIrs: readonly number[]; instrument: 'guitar' | 'all' }): string
```

- **Filtrar:**
  - Com `amp-return`, os módulos CAB e IR saem.
  - CLONE e IR mostram só os slots preenchidos, com o nome real (`Clone 2 "JCM800 2203"`). Se nenhum estiver preenchido, o módulo sai.
  - Modelos de baixo e violão saem quando `instrument === 'guitar'`, que é o padrão. Eles continuam acessíveis pelo `list_models`, e o prompt diz isso numa linha. A marcação "é de baixo ou violão" vem de um campo no nosso `model-text.json`, não de uma regex no nome.
- **Fatorar parâmetros:**
  - Cada módulo declara uma vez no cabeçalho os parâmetros mais comuns, por exemplo `AMP (params unless listed: Gain, Presence, Volume, Bass, Middle, Treble; 0..100)`.
  - Cada modelo só lista os parâmetros que fogem do padrão.
- **Acrescentar:**
  - opções nomeadas (`Bright off/on`, `Low Cut off/100Hz/200Hz/400Hz`);
  - unidades (`Time 20..4000 ms`, `Rate 0.1..10 Hz`);
  - notas de faixa (`Feedback -100..100: positive is normal repeats`, `EQ bands -50..50: ±12 is a gentle move`, `CAB Low Cut 19 = off, High Cut 20001 = off`);
  - uma descrição de 3 a 6 palavras para quem não tem `basedOn`, tirada de `model-text.json`, que é nosso.
- **Variantes quase iguais** (`LD2-A/B/C`, `HOT-A/B`...): mostre todas, mas com uma palavra que as diferencie, tirada da descrição. Não esconda nenhuma.
- **Classe de ganho:** permita sobrescrever pelo `model-text.json` (B9).
- **Pocket Master e Smart Box** (`formatModels`/`formatModelsCompact` em `packages/core/src/assistant/format.ts` e `chatContext`): mesmos filtros de rig (sem IR/CAB com `amp-return`) e as mesmas notas de faixa que se aplicarem.
- **Testes:**
  - catálogo `amp-return` sem `CAB:`/`IR:`;
  - slots vazios ausentes;
  - opções e unidades presentes;
  - baixo e violão ausentes por padrão;
  - tamanho do catálogo `full` da Matribox ≤ 60% do baseline da tarefa 0.1.

#### Tarefa 2.2 — Estado completo do preset (B6)

- **`mbPresetText`:** inclua Patch Volume, BPM do preset, nome real de CLONE e IR na linha do bloco e `Global EQ: on (…)/off`, se esse dado estiver disponível no host. Se não estiver, exponha-o em `MbAgentHost.snapshot()`.
- **Ferramentas:** se o chat da Matribox não tiver como mudar o BPM e o Patch Volume, acrescente `kind: 'bpm'` e `kind: 'volume'` ao `edit_preset` da Matribox, espelhando a Smart Box (`SMART_BOX_CHANGE`) e usando a mesma escrita que o MCP já usa (`matribox_set_bpm`/`matribox_set_volume` em `apps/mcp`). Não invente um protocolo novo.
- **Testes:** o texto contém volume, BPM e o nome do clone; `edit_preset` com `bpm` aplica e valida a faixa.

#### Tarefa 2.3 — Prompt v2

**Arquivos:**
- `packages/core/src/assistant/style.ts` (`TONE_STYLE_GUIDE`);
- `packages/core/src/assistant/chat.ts` (`CHAT_INSTRUCTIONS`, `CHAT_INSTRUCTIONS_THOROUGH`);
- `apps/web/lib/matriboxAgent.ts` (`INSTRUCTIONS`);
- `apps/mcp/src/tools.ts`, nas instruções do servidor;
- `apps/desktop/src/ai-server.ts` (`INSTRUCTIONS`).

**Estrutura:** seções curtas com tags (`<role>`, `<rig_rules>`, `<tone_engineering>`, `<approximation>`, `<examples>`, `<output>`), montadas por uma função:
```ts
buildInstructions(pedal: Pedal, tools: readonly string[], detail: Detail): string
```
A função só cita as ferramentas que estão em `tools`.

**Conteúdo obrigatório:**
1. **Regras de rig**, inegociáveis:
   - `amp-return`: nenhum CAB/IR;
   - limite de processamento da Matribox (5 a 9 blocos, no máximo 2 entre CAB, IR e CLONE).
2. **Função musical:**
   - **lead:** gate moderado → drive como boost (Gain baixo, Volume alto) → amp com médios em 55–70 → EQ pós-amp opcional → modulação de largura pós-amp quando a era pede → delay de 300–450 ms com Mix 15–25 e Feedback 20–30 → reverb com Mix 12–22.
   - **rhythm:** gate mais firme, boost apertado e delay desligado ou slap curto.
   - **clean e ambient:** compressor antes do amp, amp limpo, e modulação, delay e reverb mais generosos.
   - Quando o pedido não disser se é base ou solo, deduza pelo texto ("solo", "lead", "base", "rhythm"); se não der, faça para base e diga isso.
3. **Ganho:** drive como boost (Gain 0–25, Volume 70–95) ou como fonte da distorção (Gain 45–75, Volume perto do unitário). Mantenha as faixas por estilo do guia atual.
4. **Ordem do sinal:** wah, dinâmica e drive antes do amp; EQ, chorus e detune, delay e reverb depois. As exceções clássicas antes do amp (phaser, flanger, uni-vibe) só quando a referência pedir.
5. **Compensação por rig:**
   - `amp-return`: Bass 35–50, Presence 35–50, Volume do amp em 45–60, sem `Power Amp Sat`.
   - `full` com distorção: Low Cut do CAB em 80–100 Hz e High Cut em 6500–9000 Hz.
   - Use o perfil do equipamento (tarefa 3.2) quando houver.
6. **Aproximação:** quando o equipamento da referência não existe na pedaleira, escolha o mais próximo pela família e pela classe de ganho e **diga ao músico que é uma aproximação**. Proponha uma captura NAM só se a ferramenta estiver disponível.
7. **Saída:** uma única regra de tamanho, de 3 a 5 frases citando o equipamento real e o que mexer primeiro. Responda na língua do pedido.
8. **Few-shot:** 2 exemplos compactos e genéricos (D4), um de lead dos anos 80 em `amp-return` e um de base high-gain em `full`, como chamadas `build_tone` curtas. Na Pocket Master e na Smart Box, o equivalente com `edit_preset`.

**Remover:** as cinco contradições da seção 1.2, o "first call list_models" e o rótulo "crunch to high gain" onde a pedaleira não tiver esse rótulo.

**Limite de tamanho:** instruções finais ≤ 4.500 caracteres por pedaleira, few-shot incluído. Um teste trava isso.

**Testes:** asserções 5 e 6 da tarefa 0.1; o tamanho das instruções; e cada pedaleira recebe só as ferramentas e regras que lhe dizem respeito.

**Critério de pronto:** o eval do dono melhora em relação ao baseline nas verificações determinísticas (nenhuma regressão), com `gemini-flash-lite-latest` e com um modelo forte.

#### Tarefa 2.4 — Schema das ferramentas

- **`tone_plan`:** campo opcional e **primeiro na ordem das propriedades** em `build_tone` (Matribox) e `edit_preset` (todas):
  ```ts
  tone_plan?: { reference: string; approximation: string; gain_strategy: string }
  ```
  O código ignora o conteúdo. A descrição pede para preenchê-lo antes de `blocks`/`changes`.
- **`params` como mapa:** `build_tone` e `edit_preset` da Matribox aceitam `params` como lista `[{name, value}]` (formato atual) **ou** como mapa `{ "Gain": 68 }`. O parser normaliza para lista antes de validar.
- **Descrições:** encurte as descrições e os `anyOf` das ferramentas (`set_controls`, `set_drums`, `upload_clone`) sem perder o significado. **Meta:** schemas da Matribox −30% em caracteres.
- **Testes:** o mapa e a lista produzem a mesma cadeia; `tone_plan` é aceito e ignorado; o tamanho total dos schemas fica dentro do limite.

### Fase 3 — Provedores e interface

#### Tarefa 3.1 — Capacidade do modelo (D5) e seletor

- Em `apps/web/lib/providers.ts`:
  ```ts
  modelTier(providerId: string, modelId: string): 'light' | 'standard'
  ```
  Considera `light` todo modelo com `lite`, `nano`, `mini` de geração antiga ou `8b` no id.
- `converseWith` deixa de forçar `thorough: true` e passa `{ detail, reasoning }` com base no tier.
- Em `apps/web/components/PaidProviders.tsx`, no `<select>`:
  - modelos `light` ganham o sufixo "(rápido, menos preciso para timbres)";
  - o modelo preferido do provedor (`prefer`) aparece primeiro, como "recomendado".
  - Textos em EN e PT em `messages.ts`.
- Ajuste o texto `assistant.paidInfo`, para não prometer mais fidelidade com qualquer modelo pago.
- **Testes:** classificação de ids; ordem do `<select>`; teste e2e do seletor existente, se houver.

#### Tarefa 3.2 — Perfil "Meu equipamento"

- **Campo de texto opcional** (até 200 caracteres) ao lado de `RigSelect` (`apps/web/components/RigSelect.tsx`), por exemplo "Superstrat com humbucker na ponte; retorno de efeitos de um Marshall DSL40CR 1x12".
- **Persistência:** salvo como o `mb.rig` em `apps/web/lib/playRig.ts`, com `try/catch`, porque o storage pode falhar. Vale para todas as pedaleiras.
- **Uso:** entra no `state()` como `Player's gear: …`. O prompt v2 diz como usar.
- **Segurança:** tire quebras de linha e as tags usadas no prompt v2 antes de inserir o texto. Ele é dado do usuário, não instrução.
- **Testes:** persistência com storage que lança erro; aparece no estado; a sanitização funciona.

#### Tarefa 3.3 — (Opcional, decidido pelos evals) Ferramentas sob demanda

Só faça se o eval da Fase 2 mostrar que modelos leves ainda erram por excesso de ferramentas. Nesse caso, prefira **dois conjuntos fixos**, "timbre" e "completo", escolhidos por um toggle na interface (por exemplo, "Configurar controles ao vivo / bateria"), em vez de regex no pedido.

#### Tarefa 3.4 — (Opcional) Progresso por etapa

Se for barato, mostre `onStep` no `AssistantPanel` ("Montando a cadeia…", "Aplicando na Matribox…"), com textos em EN e PT.

---

## 4. Review Focus

O que um revisor deve testar de propósito, porque os testes por tarefa podem não pegar:

1. **Trocar o rig no meio da conversa.** O próximo request precisa refletir o novo rig. Com `full` → `amp-return`, um CAB que já estava ligado gera o aviso, mas não é desligado sozinho.
2. **Preset com CAB/IR já ligado, em `amp-return`.** `edit_preset` com mudanças que não tocam no CAB funciona. Trocar o modelo do CAB é recusado. `build_tone` sem CAB funciona.
3. **Provedor gratuito no limite de tokens (`lean`).** O 2º request do mesmo pedido não pode estourar o limite do Groq gratuito e ainda precisa trazer o estado.
4. **Modelo que recusa o campo de raciocínio.** Exatamente uma nova tentativa sem o campo e nenhum loop.
5. **Texto de "Meu equipamento" malicioso ou com quebras de linha e tags.** Não pode quebrar a estrutura do prompt nem virar instrução.

---

## 5. Fora do escopo (decidido)

- Streaming de resposta e chips de ajuste rápido.
- Qualquer afirmação específica de artista dentro do prompt (D4).
- Escolha de ferramentas por regex no pedido (substituída pela tarefa 3.3 opcional).
- Mudanças de protocolo SysEx e de firmware.

---

## 6. Ordem de entrega sugerida

| PR | Tarefas | Release |
|---|---|---|
| 1 | 0.1 | — |
| 2 | 0.2 | — (o dono roda o baseline) |
| 3 | 1.1 (parte do #376) | |
| 4 | 1.2 + 1.3 | |
| 5 | 1.4 | |
| 6 | 1.5 | |
| 7 | 1.6 | → 2.0.5 com OK do dono (o dono roda o eval) |
| 8 | 2.1 | |
| 9 | 2.2 | |
| 10 | 2.3 + 2.4 | (o dono roda o eval) |
| 11 | 3.1 | |
| 12 | 3.2 | → 2.1.0 com OK do dono; README, docs e /about EN+PT |
| — | 3.3 / 3.4 | só se os evals ou o dono pedirem |
