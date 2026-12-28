import type { CopyGeneratorPort, ContentInputs, CopyGenerationResult, PlatformCopies, ArtifactPlan, AiUsageRecorderPort } from '@socialshelf/domain'
import { PLATFORM_CHARACTER_LIMITS } from '@socialshelf/domain'
import { createGeminiClient, recordGeminiUsage } from './geminiClient.js'

export class GeminiCopyGenerator implements CopyGeneratorPort {
  constructor(
    private readonly projectId: string,
    private readonly location: string,
    private readonly model: string,
    private readonly usageRecorder: AiUsageRecorderPort,
  ) {}

  async generateCopy(inputs: ContentInputs): Promise<CopyGenerationResult> {
    const ai = createGeminiClient(this.projectId, this.location)

    const prompt = this.buildPrompt(inputs)
    const result = await ai.models.generateContent({
      model: this.model,
      contents: prompt,
      config: { responseMimeType: 'application/json', thinkingConfig: { thinkingBudget: 0 } },
    })
    recordGeminiUsage(
      this.usageRecorder,
      { userId: inputs.userId, brandId: inputs.brandId, operation: 'copy-generation', model: this.model },
      result.usageMetadata,
    )
    const text = result.text
    if (!text) throw new Error('Gemini returned no content for copy generation')

    let parsed: unknown
    try {
      parsed = JSON.parse(text)
    } catch {
      throw new Error('Gemini returned invalid JSON for copy generation')
    }

    return this.toCopyGenerationResult(parsed, inputs.artifactPlan, inputs.includeBodyText)
  }

  private buildPrompt(inputs: ContentInputs): string {
    const platformLimits = inputs.targetPlatforms
      .map((platform) => `- ${platform}: máximo ${PLATFORM_CHARACTER_LIMITS[platform]} caracteres`)
      .join('\n')

    const pautaSection = inputs.pautaContext
      ? `\nPauta de referência (notícia verificada): "${inputs.pautaContext.headline}". Relevância: ${inputs.pautaContext.rationale}`
      : ''

    const brandSection = inputs.brandBusiness
      ? `\nMarca: este post é para "${inputs.brandBusiness.name}"${
          inputs.brandBusiness.description ? `, ${inputs.brandBusiness.description}` : ''
        }. Sempre que for citar a empresa no texto, em CTAs ou em hashtags, use o nome "${inputs.brandBusiness.name}" — nunca use o segmento de mercado ("${inputs.brandBusiness.segment}") como se fosse o nome da marca, nem como hashtag principal. O segmento é apenas contexto de mercado, não a identidade da marca.`
      : ''

    const voiceSection = inputs.brandVoice
      ? `\nVoz da marca — escreva seguindo estritamente este tom: ${inputs.brandVoice.tone}.${
          inputs.brandVoice.allowedVocabulary.length > 0
            ? ` Prefira este vocabulário quando fizer sentido: ${inputs.brandVoice.allowedVocabulary.join(', ')}.`
            : ''
        }${
          inputs.brandVoice.prohibitedVocabulary.length > 0
            ? ` Nunca use estas palavras ou expressões: ${inputs.brandVoice.prohibitedVocabulary.join(', ')}.`
            : ''
        }`
      : ''

    const { artifactPlan } = inputs

    // Estratégia de conteúdo por marca (Etapa 1): 'news' (padrão, inclusive marca sem o
    // campo) mantém o caminho histórico — pauta de notícia comentada. 'cases' é opt-in:
    // só a marca configurada assim recebe abertura de situação concreta + pergunta
    // "você tem razão?" + CTA único pro produto. As regras universais (gancho concreto,
    // sem abertura genérica, um CTA principal claro) valem pras duas sem forçar formato
    // de caso em marca de notícia.
    const isCases = inputs.contentStrategy === 'cases'

    // O que é grátis varia por marca, então o convite vem da configuração dela. Sem convite
    // configurado, o texto não pode prometer gratuidade.
    const contentCta = inputs.contentCta?.trim() ?? ''
    const casesCtaRule = contentCta
      ? `CTA principal ÚNICO, definido pela marca: "${contentCta}". Use esse convite no campo "cta" e no fechamento da legenda, sem mudar o que ele oferece e sem acrescentar preço, gratuidade ou garantia que não esteja escrita nele.`
      : 'CTA principal ÚNICO: convidar a conhecer ou testar pelo link da bio (campo "cta" e fechamento da legenda dizem a mesma coisa). Não afirme que é grátis nem cite preço.'

    const strategySection = isCases
      ? `Estratégia da marca: CASOS do cotidiano. Abra a legenda e o primeiro headline com uma situação concreta em segunda pessoa, com detalhe específico (horário, valor, lugar) — ex: "Seu voo foi cancelado às 23h e a companhia só ofereceu um voucher de R$ 30." A segunda frase é a pergunta: "Você tem razão?" (ou variação direta dela). Desenvolva o outro lado da situação e o que pesa a favor de quem viveu o caso. O caso é um EXEMPLO ilustrativo: nunca apresente como fato real, notícia ou caso de um cliente específico. ${casesCtaRule} Não use "arraste para ver mais" como CTA principal — no máximo como instrução secundária de navegação entre slides.`
      : `Estratégia da marca: NOTÍCIAS/pauta (padrão). Comente a pauta com ângulo próprio da marca, sem inventar fato além da pauta e da descrição. CTA principal ÚNICO e claro, ligado à marca/produto (ex: conhecer, testar ou falar com a marca pelo link da bio, quando fizer sentido com a pauta) — o campo "cta" e o fechamento da legenda dizem a mesma coisa. Não use "arraste para ver mais" como CTA principal — no máximo como instrução secundária de navegação entre slides.`

    const hookSection = `Gancho (vale pra qualquer estratégia): a primeira frase da legenda e o primeiro headline são concretos e específicos — uma situação, um número, uma tensão ou uma pergunta direta que a pessoa reconhece na hora. PROIBIDAS aberturas genéricas como "Alerta!", "Você sabia que...", "As discussões sobre X estão em alta", "No mundo de hoje..." ou repetir a manchete da pauta sem ângulo. Hashtags: 3 a 5 específicas do assunto do post, não genéricas do segmento.`

    const formatSection =
      artifactPlan.mode === 'fixed'
        ? artifactPlan.count > 1
          ? 'Formato: carrossel com múltiplos slides. Os slides contam a história em sequência; o último fecha com o CTA principal único.'
          : 'Formato: post único. Feche com o CTA principal único.'
        : 'Formato: a definir por você. Se o conteúdo for melhor contado em um único post, gere um post único; se pedir uma sequência de ideias (passos, itens de uma lista, etapas de um raciocínio), gere um carrossel. Nos dois casos, feche com o CTA principal único.'

    const headlinesSection =
      artifactPlan.mode === 'fixed'
        ? artifactPlan.count > 1
          ? `Gere exatamente ${artifactPlan.count} headlines curtos (até 80 caracteres cada), um por slide, na ordem em que aparecem no carrossel. Eles devem contar uma história coesa, não ser variações do mesmo texto: o primeiro é o gancho/problema que prende a atenção, os do meio desenvolvem a ideia passo a passo, e o último fecha com a conclusão ou reforça o CTA. Cada headline será desenhado como texto sobre a imagem daquele slide.`
          : `Gere também um headline curto (até 80 caracteres), para ser desenhado como texto sobre a imagem de fundo — distinto da legenda completa de cada plataforma.`
        : `Decida você mesmo, a partir do conteúdo, quantos slides este post precisa (de 1 a ${artifactPlan.maxCount}) — não force um número arbitrário. Se o texto menciona explicitamente uma lista de itens, termos, passos ou etapas, o número de slides deve corresponder a esse número. Gere um headline curto (até 80 caracteres) por slide, um array com exatamente um item por slide decidido, na ordem em que devem aparecer. Se for apenas 1 slide, o headline deve ser distinto da legenda completa de cada plataforma. Se forem vários, eles devem contar uma história coesa, não ser variações do mesmo texto: o primeiro é o gancho/problema que prende a atenção, os do meio desenvolvem a ideia passo a passo, e o último fecha com a conclusão ou reforça o CTA. Cada headline será desenhado como texto sobre a imagem daquele slide.`

    const visualBriefsSection = `Para cada headline, gere também uma "visualBrief": uma descrição de cena rica (1-3 frases, em inglês, para um gerador de imagens) que ilustre visualmente a ideia daquele headline especificamente — não a descrição genérica do post. A cena precisa ter contexto e profundidade: um ambiente concreto, objetos de apoio que reforcem a mensagem e camadas (primeiro plano, plano médio e fundo), com luz e atmosfera definidas. Evite o lugar-comum de "uma pessoa sozinha fazendo uma expressão facial sobre fundo neutro" — se houver uma pessoa, ela deve estar imersa em um cenário que conte a história, cercada de elementos relevantes. Ex.: se o headline fala de "perder tempo com burocracia", prefira "an exhausted founder at a desk overflowing with paper stacks, sticky notes covering the wall behind, warm late-afternoon light through the blinds, coffee cups piling up" em vez de "a stressed person". Nunca peça para incluir texto, palavras ou números na cena.`

    const bodyTextsSection = inputs.includeBodyText
      ? `\nPara cada headline, gere também um "bodyText": um parágrafo de apoio (1-3 frases) que será desenhado em texto menor, abaixo do headline, sobre a mesma imagem. Ele complementa o headline — nunca repete a mesma ideia com outras palavras. O headline é o gancho/título; o bodyText é o detalhe, contexto ou explicação que dá profundidade a ele.`
      : ''

    const jsonFormatExample = inputs.includeBodyText
      ? `{"copies": {"<platform>": {"text": "...", "charCount": 0}}, "cta": "...", "headlines": ["...", "..."], "visualBriefs": ["...", "..."], "bodyTexts": ["...", "..."]}`
      : `{"copies": {"<platform>": {"text": "...", "charCount": 0}}, "cta": "...", "headlines": ["...", "..."], "visualBriefs": ["...", "..."]}`

    const arraysMencionados = inputs.includeBodyText ? '"headlines", "visualBriefs" e "bodyTexts"' : '"headlines" e "visualBriefs"'

    return `Gere texto de post para redes sociais a partir da descrição abaixo.

Descrição: ${inputs.description}
${inputs.textContent ? `Texto de referência fornecido pelo usuário: ${inputs.textContent}` : ''}
${pautaSection}
${brandSection}
${voiceSection}
${strategySection}
${hookSection}
${formatSection}

Limites de caracteres por plataforma:
${platformLimits}

${headlinesSection}

${visualBriefsSection}
${bodyTextsSection}

Responda apenas com um JSON no formato:
${jsonFormatExample}
Os arrays ${arraysMencionados} devem ter o mesmo tamanho${
      artifactPlan.mode === 'fixed' ? `, exatamente ${artifactPlan.count} ${artifactPlan.count > 1 ? 'itens cada' : 'item cada'}` : ` (entre 1 e ${artifactPlan.maxCount} itens cada)`
    }, na mesma ordem.`
  }

  private toCopyGenerationResult(
    parsed: unknown,
    artifactPlan: ArtifactPlan,
    includeBodyText: boolean,
  ): CopyGenerationResult {
    if (typeof parsed !== 'object' || parsed === null) {
      throw new Error('Gemini returned malformed copy generation payload')
    }
    const obj = parsed as Record<string, unknown>
    const copies = obj['copies']
    const cta = obj['cta']
    const headlines = obj['headlines']
    const visualBriefs = obj['visualBriefs']
    const bodyTexts = obj['bodyTexts']
    const countIsValid =
      artifactPlan.mode === 'fixed'
        ? (n: number) => n === artifactPlan.count
        : (n: number) => n >= 1 && n <= artifactPlan.maxCount
    if (
      typeof copies !== 'object' ||
      copies === null ||
      typeof cta !== 'string' ||
      !Array.isArray(headlines) ||
      !countIsValid(headlines.length) ||
      !headlines.every((h) => typeof h === 'string') ||
      !Array.isArray(visualBriefs) ||
      visualBriefs.length !== headlines.length ||
      !visualBriefs.every((v) => typeof v === 'string') ||
      (includeBodyText &&
        (!Array.isArray(bodyTexts) || bodyTexts.length !== headlines.length || !bodyTexts.every((b) => typeof b === 'string')))
    ) {
      throw new Error('Gemini returned malformed copy generation payload')
    }
    return {
      copies: this.normalizeCopies(copies as Record<string, unknown>),
      cta,
      headlines: headlines as string[],
      visualBriefs: visualBriefs as string[],
      bodyTexts: includeBodyText ? (bodyTexts as string[]) : headlines.map(() => ''),
    }
  }

  // Gemini ocasionalmente devolve o "text" de uma plataforma como um array de parágrafos em
  // vez de uma única string — mesma classe de inconsistência de formato já tratada para
  // bestTimes/topFormats em GeminiPatternAnalyzer (_local-edr-policy-032), mas na direção
  // oposta (aqui um campo string vem como array). Antes disto, o `as CopyGenerationResult['copies']`
  // deixava esse formato passar direto para o Post salvo, e o erro só aparecia muito depois,
  // ao validar as entradas de Banco de Insights ({"entries":["Expected string, received array"]}).
  // charCount é sempre recalculado a partir do texto final, nunca herdado do modelo, para não
  // ficar dessincronizado depois de juntar os parágrafos.
  private normalizeCopies(rawCopies: Record<string, unknown>): PlatformCopies {
    const copies: PlatformCopies = {}
    for (const [platform, value] of Object.entries(rawCopies)) {
      if (typeof value !== 'object' || value === null) {
        throw new Error('Gemini returned malformed copy generation payload')
      }
      const rawText = (value as Record<string, unknown>)['text']
      const text =
        typeof rawText === 'string'
          ? rawText
          : Array.isArray(rawText) && rawText.every((p) => typeof p === 'string')
            ? rawText.join('\n\n')
            : null
      if (text === null) {
        throw new Error('Gemini returned malformed copy generation payload')
      }
      copies[platform as keyof PlatformCopies] = { text, charCount: text.length }
    }
    return copies
  }
}
