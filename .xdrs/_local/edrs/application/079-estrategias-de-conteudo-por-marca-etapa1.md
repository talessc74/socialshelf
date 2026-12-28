---
name: _local-edr-policy-079-estrategias-de-conteudo-por-marca-etapa1
description: Etapa 1 das estratégias de conteúdo por marca — BrandProfile.operation.contentStrategy opcional ('news' padrão, 'cases' opt-in) muda só o prompt de copy da marca configurada; regras universais de gancho concreto/CTA único valem pra todas sem forçar formato de caso em marca de notícia; janelas preferidas de publicação passam a 12h e 19h-21h Brasília. Use ao mexer em GeminiCopyGenerator.buildPrompt, no cadastro da marca ou em computeDailySlotHours.
apply-to: packages/domain — BrandProfile, CopyGeneratorPort, DailyPostingSlots; apps/generator — GeminiCopyGenerator, GenerateContentUseCase, normalização; apps/api — brand-profile.routes, normalização, computeScheduledTimes; apps/web — preservação do campo no formulário da marca
valid-from: 2026-12-28
---

# _local-edr-policy-079: Estratégias de conteúdo por marca — Etapa 1 (copy + horário)

## Context and Problem Statement

O perfil @eaijuridico (produto "descubra se você tem razão") tinha alcance mínimo com
posts de notícia de IA/direito em carrossel. A correção do dono do produto: o caminho
das notícias NÃO pode morrer — outro perfil (ex.: um jogo) precisa de outra abordagem,
e notícia ligada à marca continua sendo uma fonte válida. A mudança é o SocialShelf
ganhar estratégias por marca, não virar uma máquina de casos jurídicos.

## Decision Outcome

**`BrandProfile.operation.contentStrategy: 'news' | 'cases'`, opcional, padrão
`'news'`. Só a marca configurada explicitamente como `'cases'` recebe o formato de
caso na copy. Nenhum perfil existente muda de comportamento sem configuração.**

### Details

**Onde o campo vive e como é lido**

- Domínio: `ContentStrategy` em `BrandProfile.ts`; campo opcional em
  `BrandProfileOperation` (perfis antigos não têm o campo).
- Normalização na leitura (cópias em `apps/api` e `apps/generator`): ausente ou
  inválido lê `'news'`; só `'cases'` gravado vira `'cases'`.
- API: `PUT /brand-profile` aceita `contentStrategy` opcional com padrão `'news'`.
- Web: sem UI nesta etapa; o formulário da marca só preserva o valor já configurado
  pra um salvamento qualquer não resetar uma marca `'cases'` de volta pra `'news'`.
- `GenerateContentUseCase` passa a estratégia pro `CopyGeneratorPort`
  (`ContentInputs.contentStrategy`, opcional).

**Prompt de copy (`GeminiCopyGenerator.buildPrompt`)**

- `'cases'`: abertura com situação concreta em segunda pessoa (detalhe específico),
  segunda frase "Você tem razão?", outro lado da situação, caso sempre como EXEMPLO
  ilustrativo (nunca fato real/notícia/cliente), CTA principal único pro link da bio.
- `'news'` (padrão): caminho histórico — pauta comentada com ângulo da marca, sem
  inventar fato além da pauta/descrição.
- Universais (as duas): primeira frase/headline concretos; proibidas aberturas
  genéricas ("Alerta!", "Você sabia que...", repetir a manchete sem ângulo); um CTA
  principal único (campo `cta` e fechamento da legenda dizem a mesma coisa);
  "arraste para ver mais" deixa de ser CTA principal (no máximo instrução secundária);
  3-5 hashtags específicas do assunto.

**Horário de publicação**

- `computeDailySlotHours` (domínio, usado pelo gate do tick de autonomia e pela
  distribuição de campanha): janelas preferidas 12h e 19h-21h Brasília. 1x/dia = 12h;
  2x = 12h/19h; 3x = 12h/19h/20h; acima disso preenche a tarde (13h-18h), nunca
  madrugada/manhã cedo. Substitui a janela antiga 9h-21h espaçada (1x/dia às 9h).
- `computeScheduledTimes` (campanha, apps/api) interpretava o slot com `setHours` no
  fuso do processo (UTC no Cloud Run): slot "12h" virava 9h em Brasília. Agora o slot
  é hora de parede de Brasília (offset fixo -03:00, sem horário de verão desde 2019 —
  mesma suposição de `brasiliaDateNow`).
- O tick de autonomia em si continua de hora em hora (Cloud Scheduler); quem decide a
  hora de publicar é o gate de slots. Nenhum dado de produção foi alterado nesta etapa.

## What this does not solve

Biblioteca de casos como fonte de pauta, pontuação por alcance, Reel e medição por
UTM/simulação são etapas seguintes do plano — esta etapa só muda copy e horário.
Não há UI pra escolher a estratégia (configuração hoje é via API/cadastro); a tela
entra quando a estratégia virar recurso de produto. Fuso por marca continua fixo em
Brasília (_local-edr-policy-041).

## References

- [_local-edr-policy-024-pipeline-de-pauta-verificacao-e-sugestao](024-pipeline-pauta-verificacao-sugestao.md) - Caminho de notícias que continua sendo o padrão
- [_local-edr-policy-038-tick-de-autonomia-implementacao](038-tick-autonomia-implementacao.md) - Gate de slots que consome computeDailySlotHours
- [_local-edr-policy-041-melhor-janela-com-dado-real-de-horario](041-melhor-janela-com-dado-real-de-horario.md) - Fuso fixo America/Sao_Paulo
