import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { AutonomyTickUseCase } from './AutonomyTickUseCase.js'
import { Platform, TemplateStyle } from '@socialshelf/domain'
import type {
  AutonomyBrandDiscoveryPort,
  AutonomyEligibleBrand,
  AutonomyDailyCounterRepository,
  AutonomyTickLogRepository,
  OAuthRepository,
  OAuthConnection,
  PostRepository,
  Post,
  SubscriptionRepository,
  CreditBalanceRepository,
} from '@socialshelf/domain'
import type { PublishPostUseCase } from './PublishPostUseCase.js'
import type { GeneratorAutonomyClient } from '../infrastructure/generator/GeneratorAutonomyClient.js'

function makeBrand(overrides: Partial<AutonomyEligibleBrand> = {}): AutonomyEligibleBrand {
  return {
    userId: 'user-1',
    brandId: 'brand-1',
    autonomyLevel: 'semi-automatic',
    autoPublishTopics: [],
    blockedTopics: [],
    maxAutoPostsPerDay: 1,
    stylePreferences: [TemplateStyle.BOLD_BOTTOM, TemplateStyle.CENTERED_OVERLAY],
    ...overrides,
  }
}

function makeConnection(platform: Platform): OAuthConnection {
  return {
    id: `conn-${platform}`,
    userId: 'user-1',
    brandId: 'brand-1',
    platform,
    pairwiseId: `pairwise-${platform}`,
    tokenRef: `token-ref-${platform}`,
    scopes: [],
    expiresAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  }
}

function makeDraftPost(id: string): Post {
  return {
    id,
    userId: 'user-1',
    brandId: 'brand-1',
    brandProfileVersion: 1,
    content: [{ platform: Platform.LINKEDIN, text: 'texto', charCount: 5 }],
    imageStoragePaths: ['path.png'],
    videoStoragePath: null,
    videoConsentAcceptedAt: null,
    status: 'ai-draft',
    origin: 'manual',
    campaignId: null,
    scheduledAt: null,
    publishedAt: null,
    externalIds: {},
    sourceArticleUrl: null,
    imagesDeletedAt: null,
    savedForLater: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  }
}

const suggestion = {
  id: 'topic-1',
  headline: 'Cliente relata resultado real',
  summary: 'Resumo',
  rationale: 'Case de sucesso',
}

describe('AutonomyTickUseCase', () => {
  let brandDiscovery: AutonomyBrandDiscoveryPort
  let dailyCounter: AutonomyDailyCounterRepository
  let oauthRepo: OAuthRepository
  let postRepo: PostRepository
  let publishPostUseCase: PublishPostUseCase
  let generatorClient: GeneratorAutonomyClient
  let tickLog: AutonomyTickLogRepository
  let subscriptionRepo: SubscriptionRepository
  let creditBalanceRepo: CreditBalanceRepository
  let useCase: AutonomyTickUseCase

  beforeEach(() => {
    // Meio-dia em Brasília (UTC-3) — primeiro slot das janelas preferidas (12h, 19h-21h) de
    // computeDailySlotHours, então o gate de horário deixa passar por padrão em todo teste
    // que não mexe explicitamente em getCount/maxAutoPostsPerDay. Sem fixar o relógio, esses
    // testes ficariam dependentes da hora real de quando rodam (_local-edr-policy-038, adendo
    // 2026-07-11).
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-07-11T15:00:00.000Z'))

    brandDiscovery = { findEligibleBrands: vi.fn().mockResolvedValue([makeBrand()]) }
    dailyCounter = {
      incrementIfUnderLimit: vi.fn().mockResolvedValue(true),
      getCount: vi.fn().mockResolvedValue(0),
    }
    oauthRepo = {
      save: vi.fn(),
      findById: vi.fn(),
      findByPairwise: vi.fn(),
      findByBrandAndPlatform: vi.fn(),
      findByBrand: vi.fn().mockResolvedValue([makeConnection(Platform.LINKEDIN)]),
      findAllByPlatforms: vi.fn(),
      delete: vi.fn(),
    }
    postRepo = {
      save: vi.fn(),
      findById: vi.fn(),
      findByIdAndBrand: vi.fn(),
      findByBrand: vi.fn().mockResolvedValue([makeDraftPost('post-new')]),
      findScheduledBefore: vi.fn(),
      delete: vi.fn(),
      claimForPublishing: vi.fn(),
      findPublishedForImageCleanup: vi.fn(),
      findSavedForLaterByBrand: vi.fn(),
    }
    publishPostUseCase = {
      execute: vi.fn().mockResolvedValue({ postId: 'post-new', results: [], failedPlatforms: [] }),
    } as unknown as PublishPostUseCase
    generatorClient = {
      suggestTopics: vi.fn().mockResolvedValue([suggestion]),
      classifyAutonomy: vi
        .fn()
        .mockResolvedValue({ blocked: false, autoPublishEligible: true, recommendedStyle: TemplateStyle.CENTERED_OVERLAY }),
      generate: vi.fn().mockResolvedValue({ status: 'ready' }),
    }
    tickLog = { save: vi.fn().mockResolvedValue(undefined), findRecentByBrand: vi.fn().mockResolvedValue([]) }
    // 'legacy' não impõe teto de autonomia/posts automáticos — preserva o comportamento destes
    // testes de antes do reclamping por plano existir (_local-adr-policy-0NN, Fase 4c).
    subscriptionRepo = {
      findByUserId: vi.fn().mockResolvedValue({
        userId: 'user-1',
        tier: 'legacy',
        billingCycle: null,
        status: 'active',
        stripeCustomerId: null,
        stripeSubscriptionId: null,
        additionalProfessionalBrands: 0,
        adminOverrideUnlimited: false,
        trialEndsAt: null,
        currentPeriodEnd: null,
        cancelAtPeriodEnd: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
      findByCardFingerprint: vi.fn().mockResolvedValue([]),
      save: vi.fn().mockResolvedValue(undefined),
    }
    // null = usuário nunca gerou nada ainda — resolveEffectiveCreditState trata isso como saldo
    // cheio do plano; como o plano default destes testes é 'legacy' (monthlyCreditsIncluded
    // null), o resultado é sempre ilimitado a menos que um teste troque subscriptionRepo.
    creditBalanceRepo = {
      findByUserId: vi.fn().mockResolvedValue(null),
      save: vi.fn().mockResolvedValue(undefined),
      atomicUpdate: vi.fn(),
      applyPurchaseOnce: vi.fn().mockResolvedValue(undefined),
    }
    useCase = new AutonomyTickUseCase(
      brandDiscovery,
      dailyCounter,
      oauthRepo,
      postRepo,
      publishPostUseCase,
      generatorClient,
      tickLog,
      subscriptionRepo,
      creditBalanceRepo,
    )
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('skips a brand with no eligible target platforms (TikTok-only connection)', async () => {
    oauthRepo.findByBrand = vi.fn().mockResolvedValue([makeConnection(Platform.TIKTOK)])

    const [result] = await useCase.execute()

    expect(result).toMatchObject({ action: 'skipped-no-platforms' })
    expect(generatorClient.suggestTopics).not.toHaveBeenCalled()
  })

  it('drops a connection with a platform value outside the enum instead of poisoning the whole generate request', async () => {
    // Achado real em produção: uma conexão órfã/legada guardava platform: "TWITTER" (fora do
    // enum, que só aceita 'twitter' minúsculo) — o schema de /generate valida targetPlatforms
    // como um array só, então essa entrada inválida derrubava a geração inteira com 400,
    // mesmo havendo Facebook/LinkedIn/Instagram válidos na mesma marca.
    oauthRepo.findByBrand = vi.fn().mockResolvedValue([
      makeConnection(Platform.FACEBOOK),
      { ...makeConnection(Platform.LINKEDIN), platform: 'TWITTER' as Platform },
    ])

    const [result] = await useCase.execute()

    expect(result).toMatchObject({ action: 'draft-created' })
    expect(generatorClient.generate).toHaveBeenCalledWith(
      expect.objectContaining({ targetPlatforms: [Platform.FACEBOOK] }),
    )
  })

  it('skips a brand with no topic suggestions', async () => {
    generatorClient.suggestTopics = vi.fn().mockResolvedValue([])

    const [result] = await useCase.execute()

    expect(result).toMatchObject({ action: 'skipped-no-suggestions' })
    expect(generatorClient.classifyAutonomy).not.toHaveBeenCalled()
  })

  it('skips a blocked topic without generating anything', async () => {
    generatorClient.classifyAutonomy = vi.fn().mockResolvedValue({ blocked: true, autoPublishEligible: false })

    const [result] = await useCase.execute()

    expect(result).toMatchObject({ action: 'skipped-blocked', topicHeadline: suggestion.headline })
    expect(generatorClient.generate).not.toHaveBeenCalled()
  })

  it('falls through to the next suggestion in the same tick when the top one is blocked', async () => {
    const secondSuggestion = { id: 'topic-2', headline: 'Notícia alternativa', summary: 'Resumo 2', rationale: 'Motivo 2' }
    generatorClient.suggestTopics = vi.fn().mockResolvedValue([suggestion, secondSuggestion])
    generatorClient.classifyAutonomy = vi
      .fn()
      .mockResolvedValueOnce({ blocked: true, autoPublishEligible: false, recommendedStyle: TemplateStyle.BOLD_BOTTOM })
      .mockResolvedValueOnce({ blocked: false, autoPublishEligible: false, recommendedStyle: TemplateStyle.BOLD_BOTTOM })

    const [result] = await useCase.execute()

    expect(result).toMatchObject({ action: 'draft-created', topicHeadline: secondSuggestion.headline })
    expect(generatorClient.classifyAutonomy).toHaveBeenCalledTimes(2)
    expect(generatorClient.generate).toHaveBeenCalledWith(
      expect.objectContaining({ topicSuggestionId: secondSuggestion.id }),
    )
  })

  it('gives up after MAX_TOPIC_CANDIDATES_PER_TICK blocked suggestions in a row, without checking the rest of the list', async () => {
    const suggestions = Array.from({ length: 8 }, (_, i) => ({
      id: `topic-${i}`,
      headline: `Notícia ${i}`,
      summary: 'Resumo',
      rationale: 'Motivo',
    }))
    generatorClient.suggestTopics = vi.fn().mockResolvedValue(suggestions)
    generatorClient.classifyAutonomy = vi.fn().mockResolvedValue({ blocked: true, autoPublishEligible: false })

    const [result] = await useCase.execute()

    expect(result).toMatchObject({ action: 'skipped-blocked', topicHeadline: suggestions[0]!.headline })
    // 8 sugestões disponíveis, mas o teto (5) impede checar a lista inteira.
    expect(generatorClient.classifyAutonomy).toHaveBeenCalledTimes(5)
  })

  it('creates a draft (does not publish) in semi-automatic mode even when the topic would be auto-publish eligible', async () => {
    brandDiscovery.findEligibleBrands = vi.fn().mockResolvedValue([makeBrand({ autonomyLevel: 'semi-automatic' })])

    const [result] = await useCase.execute()

    expect(result).toMatchObject({ action: 'draft-created', topicHeadline: suggestion.headline })
    expect(generatorClient.generate).toHaveBeenCalledTimes(1)
    expect(publishPostUseCase.execute).not.toHaveBeenCalled()
    // O estilo vem do que o classificador recomendou (dentro da ordem de preferência da
    // marca), não de um valor fixo — cobre a troca do TemplateStyle.BOLD_BOTTOM hardcoded.
    expect(generatorClient.generate).toHaveBeenCalledWith(
      expect.objectContaining({ style: TemplateStyle.CENTERED_OVERLAY }),
    )
    expect(generatorClient.classifyAutonomy).toHaveBeenCalledWith(
      expect.objectContaining({
        stylePreferences: [TemplateStyle.BOLD_BOTTOM, TemplateStyle.CENTERED_OVERLAY],
        userId: 'user-1',
        brandId: 'brand-1',
      }),
    )
    // O contador diário passa a valer pros dois níveis de autonomia (não só automático) —
    // agora que o tick roda de hora em hora, sem isso semi-automático geraria um rascunho
    // novo a cada execução.
    expect(dailyCounter.incrementIfUnderLimit).toHaveBeenCalledWith('user-1', 'brand-1', expect.any(String), 1)
  })

  it('skips a brand without generating anything when the next slot of the day has not opened yet', async () => {
    dailyCounter.getCount = vi.fn().mockResolvedValue(1)

    const [result] = await useCase.execute()

    expect(result).toMatchObject({ action: 'skipped-not-yet-time' })
    expect(dailyCounter.getCount).toHaveBeenCalledWith('user-1', 'brand-1', expect.any(String))
    expect(generatorClient.suggestTopics).not.toHaveBeenCalled()
    expect(generatorClient.generate).not.toHaveBeenCalled()
  })

  it('keys the daily counter by the Brasília calendar date, not the UTC date, right after UTC midnight', async () => {
    // Achado real em produção: às 23h30 em Brasília (2h30 UTC do dia seguinte), o gate de
    // horário já considera o dia "no fim" (todos os slots abertos), mas o calendário UTC já
    // virou pro dia seguinte. Usar a data UTC como chave do contador fazia o dia seguinte
    // (em Brasília) começar já com o contador saturado, antes do horário comercial dele
    // sequer começar.
    vi.setSystemTime(new Date('2026-07-13T02:30:00.000Z')) // 23h30 em Brasília (UTC-3) — ainda 12/07 lá

    await useCase.execute()

    expect(dailyCounter.getCount).toHaveBeenCalledWith('user-1', 'brand-1', 'br-2026-07-12')
    expect(dailyCounter.incrementIfUnderLimit).toHaveBeenCalledWith('user-1', 'brand-1', 'br-2026-07-12', 1)
  })

  it('prefixes the counter key so it never collides with a pre-fix document written under the bare UTC date string', async () => {
    // Achado real em produção (2026-07-13): documentos gravados pelo código antigo usavam a
    // data UTC crua como chave — e essa string coincide com a data de Brasília na maior parte
    // do dia. Sem o prefixo "br-", o contador de hoje herdaria de graça as tentativas que já
    // tinham incrementado esse mesmo documento de madrugada, antes desta correção existir,
    // deixando a marca "no teto" antes do horário comercial começar.
    vi.setSystemTime(new Date('2026-07-13T13:00:00.000Z')) // 10h em Brasília — já dentro do expediente

    await useCase.execute()

    expect(dailyCounter.getCount).toHaveBeenCalledWith('user-1', 'brand-1', 'br-2026-07-13')
  })

  it('treats no slots as open right at the start of the Brasília day, not all of them', async () => {
    // Achado real em produção (Node 20): Intl.DateTimeFormat('en-US', { hour12: false, ... })
    // devolve hour="24" em vez de "00" pra meia-noite (bug de ICU específico dessa combinação
    // de locale/opção — não reproduz com 'pt-BR' nem com hourCycle: 'h23'). Isso fazia
    // brasiliaHourNow() achar que já eram ~24h logo no primeiro tick do dia, então TODOS os
    // slots apareciam "abertos" (computeDailySlotHours nunca passa de 21h) — a marca publicava
    // um post de madrugada, antes da primeira janela (12h) sequer começar, gastando uma
    // vaga do dia à toa. Sintoma em produção: "Publicado com sucesso" às 00h04, seguido de
    // "Pulado — ainda não é hora" em quase todo o resto do dia.
    brandDiscovery.findEligibleBrands = vi.fn().mockResolvedValue([makeBrand({ autonomyLevel: 'automatic', maxAutoPostsPerDay: 3 })])
    dailyCounter.getCount = vi.fn().mockResolvedValue(0)
    vi.setSystemTime(new Date('2026-07-14T03:04:00.000Z')) // 00h04 em Brasília (UTC-3)

    const [result] = await useCase.execute()

    expect(result).toMatchObject({ action: 'skipped-not-yet-time' })
    expect(generatorClient.suggestTopics).not.toHaveBeenCalled()
  })

  it('opens the second slot of the day for a brand configured with more than one post per day', async () => {
    brandDiscovery.findEligibleBrands = vi
      .fn()
      .mockResolvedValue([makeBrand({ autonomyLevel: 'automatic', maxAutoPostsPerDay: 2 })])
    // Já publicou o primeiro post do dia (slot das 12h) — o segundo slot (19h Brasília) já
    // abriu às 21h.
    dailyCounter.getCount = vi.fn().mockResolvedValue(1)
    vi.setSystemTime(new Date('2026-07-12T00:00:00.000Z')) // 21h em Brasília (UTC-3)

    const [result] = await useCase.execute()

    expect(result).toMatchObject({ action: 'published' })
    expect(generatorClient.suggestTopics).toHaveBeenCalledTimes(1)
  })

  it('skips generating anything in automatic mode when the topic is not auto-publish eligible', async () => {
    brandDiscovery.findEligibleBrands = vi.fn().mockResolvedValue([makeBrand({ autonomyLevel: 'automatic' })])
    generatorClient.classifyAutonomy = vi.fn().mockResolvedValue({ blocked: false, autoPublishEligible: false })

    const [result] = await useCase.execute()

    expect(result).toMatchObject({ action: 'skipped-not-eligible' })
    expect(generatorClient.generate).not.toHaveBeenCalled()
  })

  it('generates and publishes in automatic mode when the topic is eligible and under the daily limit', async () => {
    brandDiscovery.findEligibleBrands = vi.fn().mockResolvedValue([makeBrand({ autonomyLevel: 'automatic' })])

    const [result] = await useCase.execute()

    expect(dailyCounter.incrementIfUnderLimit).toHaveBeenCalledWith('user-1', 'brand-1', expect.any(String), 1)
    expect(generatorClient.generate).toHaveBeenCalledWith(
      expect.objectContaining({ brandId: 'brand-1', topicSuggestionId: 'topic-1', targetPlatforms: [Platform.LINKEDIN] }),
    )
    expect(postRepo.findByBrand).toHaveBeenCalledWith('user-1', 'brand-1', 'ai-draft')
    expect(publishPostUseCase.execute).toHaveBeenCalledWith('post-new', 'user-1', 'brand-1')
    expect(result).toMatchObject({ action: 'published', topicHeadline: suggestion.headline })
  })

  it('records published-partial with the failure reasons when some platforms fail to publish', async () => {
    brandDiscovery.findEligibleBrands = vi.fn().mockResolvedValue([makeBrand({ autonomyLevel: 'automatic' })])
    publishPostUseCase.execute = vi.fn().mockResolvedValue({
      postId: 'post-new',
      results: [{ platform: Platform.FACEBOOK, externalId: 'fb-1', publishedAt: new Date() }],
      failedPlatforms: [{ platform: Platform.INSTAGRAM, reason: 'Instagram publish failed: 400' }],
    })

    const [result] = await useCase.execute()

    expect(result).toMatchObject({
      action: 'published-partial',
      topicHeadline: suggestion.headline,
    })
    expect(result!.error).toContain('instagram')
    expect(result!.error).toContain('Instagram publish failed: 400')
    // O histórico persistido também tem que carregar o motivo, não só o resultado em memória.
    expect(tickLog.save).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'published-partial', error: expect.stringContaining('Instagram publish failed') }),
    )
  })

  it('records an error (not published) when every platform fails to publish', async () => {
    brandDiscovery.findEligibleBrands = vi.fn().mockResolvedValue([makeBrand({ autonomyLevel: 'automatic' })])
    publishPostUseCase.execute = vi.fn().mockResolvedValue({
      postId: 'post-new',
      results: [],
      failedPlatforms: [{ platform: Platform.LINKEDIN, reason: 'No OAuth connection for linkedin' }],
    })

    const [result] = await useCase.execute()

    expect(result).toMatchObject({ action: 'error', topicHeadline: suggestion.headline })
    expect(result!.error).toContain('No OAuth connection for linkedin')
  })

  it('skips publishing (and does not call generate) once the daily limit is reached', async () => {
    brandDiscovery.findEligibleBrands = vi.fn().mockResolvedValue([makeBrand({ autonomyLevel: 'automatic' })])
    dailyCounter.incrementIfUnderLimit = vi.fn().mockResolvedValue(false)

    const [result] = await useCase.execute()

    expect(result).toMatchObject({ action: 'skipped-daily-limit' })
    expect(generatorClient.generate).not.toHaveBeenCalled()
    expect(publishPostUseCase.execute).not.toHaveBeenCalled()
  })

  it('reports an error when generation does not finish ready', async () => {
    generatorClient.generate = vi.fn().mockResolvedValue({ status: 'failed' })

    const [result] = await useCase.execute()

    expect(result).toMatchObject({ action: 'error' })
    expect(publishPostUseCase.execute).not.toHaveBeenCalled()
  })

  it('reports an error when generation succeeds but no ai-draft post can be found', async () => {
    postRepo.findByBrand = vi.fn().mockResolvedValue([])

    const [result] = await useCase.execute()

    expect(result).toMatchObject({ action: 'error', error: expect.stringContaining('no ai-draft post') })
  })

  it('isolates a per-brand failure so other brands still get processed', async () => {
    brandDiscovery.findEligibleBrands = vi.fn().mockResolvedValue([makeBrand({ brandId: 'brand-err' }), makeBrand({ brandId: 'brand-ok' })])
    oauthRepo.findByBrand = vi
      .fn()
      .mockRejectedValueOnce(new Error('firestore unavailable'))
      .mockResolvedValueOnce([makeConnection(Platform.LINKEDIN)])

    const results = await useCase.execute()

    expect(results).toHaveLength(2)
    expect(results[0]).toMatchObject({ brandId: 'brand-err', action: 'error', error: 'firestore unavailable' })
    expect(results[1]).toMatchObject({ brandId: 'brand-ok', action: 'draft-created' })
  })

  it('deduplicates platforms and excludes TikTok when there are multiple connections', async () => {
    oauthRepo.findByBrand = vi
      .fn()
      .mockResolvedValue([makeConnection(Platform.LINKEDIN), makeConnection(Platform.INSTAGRAM), makeConnection(Platform.TIKTOK)])

    await useCase.execute()

    expect(generatorClient.generate).toHaveBeenCalledWith(
      expect.objectContaining({ targetPlatforms: [Platform.LINKEDIN, Platform.INSTAGRAM] }),
    )
  })

  describe('histórico do tick', () => {
    it('grava uma entrada de log para cada marca processada, com a mesma ação e motivo do resultado', async () => {
      brandDiscovery.findEligibleBrands = vi.fn().mockResolvedValue([makeBrand({ autonomyLevel: 'automatic' })])

      await useCase.execute()

      expect(tickLog.save).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-1',
          brandId: 'brand-1',
          action: 'published',
          topicHeadline: suggestion.headline,
          error: null,
        }),
      )
    })

    it('grava o motivo do skip mesmo quando nenhum tópico foi avaliado', async () => {
      dailyCounter.getCount = vi.fn().mockResolvedValue(1)

      await useCase.execute()

      expect(tickLog.save).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'skipped-not-yet-time', topicHeadline: null, error: null }),
      )
    })

    it('grava a mensagem de erro quando a marca falha antes de qualquer resultado normal', async () => {
      oauthRepo.findByBrand = vi.fn().mockRejectedValue(new Error('firestore unavailable'))

      await useCase.execute()

      expect(tickLog.save).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'error', error: 'firestore unavailable' }),
      )
    })

    it('não deixa uma falha ao gravar o log derrubar o tick nem o resultado devolvido', async () => {
      tickLog.save = vi.fn().mockRejectedValue(new Error('log write failed'))

      const [result] = await useCase.execute()

      expect(result).toMatchObject({ action: 'draft-created' })
    })
  })

  describe('reclamping pelo plano de assinatura', () => {
    it('pula com skipped-plan-limit quando o nível de autonomia da marca excede o teto do plano', async () => {
      brandDiscovery.findEligibleBrands = vi.fn().mockResolvedValue([makeBrand({ autonomyLevel: 'automatic' })])
      subscriptionRepo.findByUserId = vi.fn().mockResolvedValue({
        userId: 'user-1',
        tier: 'starter',
        billingCycle: 'monthly',
        status: 'active',
        stripeCustomerId: 'cus_1',
        stripeSubscriptionId: 'sub_1',
        additionalProfessionalBrands: 0,
        adminOverrideUnlimited: false,
        trialEndsAt: null,
        currentPeriodEnd: null,
        cancelAtPeriodEnd: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      })

      const [result] = await useCase.execute()

      expect(result).toMatchObject({ action: 'skipped-plan-limit' })
      expect(generatorClient.suggestTopics).not.toHaveBeenCalled()
    })

    it('clampa maxAutoPostsPerDay pelo teto do plano mesmo com um valor maior salvo na marca', async () => {
      // Relógio em 13h30 Brasília. Sem clamp, maxAutoPostsPerDay=5 abre
      // computeDailySlotHours(5) = [12,13,19,20,21] → 2 slots até 13h30 (12 e 13), então
      // alreadyToday=1 ainda estaria sob o teto (passaria). Com o plano Pro clampando pra 2,
      // computeDailySlotHours(2) = [12,19] → só 1 slot até 13h30 — alreadyToday=1 já bate
      // nesse teto e o tick pula, provando que é o valor clampado (2) que está em uso, não
      // o 5 salvo na marca.
      vi.setSystemTime(new Date('2026-07-11T16:30:00.000Z'))
      brandDiscovery.findEligibleBrands = vi.fn().mockResolvedValue([
        makeBrand({ autonomyLevel: 'automatic', maxAutoPostsPerDay: 5 }),
      ])
      dailyCounter.getCount = vi.fn().mockResolvedValue(1)
      subscriptionRepo.findByUserId = vi.fn().mockResolvedValue({
        userId: 'user-1',
        tier: 'pro',
        billingCycle: 'monthly',
        status: 'active',
        stripeCustomerId: 'cus_1',
        stripeSubscriptionId: 'sub_1',
        additionalProfessionalBrands: 0,
        adminOverrideUnlimited: false,
        trialEndsAt: null,
        currentPeriodEnd: null,
        cancelAtPeriodEnd: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      })

      const [result] = await useCase.execute()

      expect(result).toMatchObject({ action: 'skipped-not-yet-time' })
      expect(dailyCounter.incrementIfUnderLimit).not.toHaveBeenCalled()
    })

    it('libera tudo (sem teto de plano) quando o usuário tem adminOverrideUnlimited', async () => {
      brandDiscovery.findEligibleBrands = vi.fn().mockResolvedValue([makeBrand({ autonomyLevel: 'automatic' })])
      subscriptionRepo.findByUserId = vi.fn().mockResolvedValue({
        userId: 'user-1',
        tier: 'free',
        billingCycle: null,
        status: 'active',
        stripeCustomerId: null,
        stripeSubscriptionId: null,
        additionalProfessionalBrands: 0,
        adminOverrideUnlimited: true,
        trialEndsAt: null,
        currentPeriodEnd: null,
        cancelAtPeriodEnd: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      })

      const [result] = await useCase.execute()

      expect(result).not.toMatchObject({ action: 'skipped-plan-limit' })
    })

    it('não bloqueia quando o usuário ainda não tem Subscription persistido (fail-open)', async () => {
      brandDiscovery.findEligibleBrands = vi.fn().mockResolvedValue([makeBrand({ autonomyLevel: 'automatic' })])
      subscriptionRepo.findByUserId = vi.fn().mockResolvedValue(null)

      const [result] = await useCase.execute()

      expect(result).not.toMatchObject({ action: 'skipped-plan-limit' })
    })

    it('pula com skipped-no-credits quando o saldo de créditos do mês já zerou', async () => {
      subscriptionRepo.findByUserId = vi.fn().mockResolvedValue({
        userId: 'user-1',
        tier: 'starter',
        billingCycle: 'monthly',
        status: 'active',
        stripeCustomerId: 'cus_1',
        stripeSubscriptionId: 'sub_1',
        additionalProfessionalBrands: 0,
        adminOverrideUnlimited: false,
        trialEndsAt: null,
        currentPeriodEnd: null,
        cancelAtPeriodEnd: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      // periodKey '2026-07' bate com o relógio fixo do beforeEach (2026-07-11 em Brasília) —
      // saldo do plano (100) todo consumido, sem avulso.
      creditBalanceRepo.findByUserId = vi.fn().mockResolvedValue({
        userId: 'user-1',
        periodKey: '2026-07',
        planCreditsTotal: 100,
        planCreditsUsed: 100,
        purchasedCreditsBalance: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      })

      const [result] = await useCase.execute()

      expect(result).toMatchObject({ action: 'skipped-no-credits' })
      expect(generatorClient.suggestTopics).not.toHaveBeenCalled()
    })

    it('não pula por falta de crédito quando ainda sobra saldo avulso, mesmo com o do plano zerado', async () => {
      subscriptionRepo.findByUserId = vi.fn().mockResolvedValue({
        userId: 'user-1',
        tier: 'starter',
        billingCycle: 'monthly',
        status: 'active',
        stripeCustomerId: 'cus_1',
        stripeSubscriptionId: 'sub_1',
        additionalProfessionalBrands: 0,
        adminOverrideUnlimited: false,
        trialEndsAt: null,
        currentPeriodEnd: null,
        cancelAtPeriodEnd: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      creditBalanceRepo.findByUserId = vi.fn().mockResolvedValue({
        userId: 'user-1',
        periodKey: '2026-07',
        planCreditsTotal: 100,
        planCreditsUsed: 100,
        purchasedCreditsBalance: 5,
        createdAt: new Date(),
        updatedAt: new Date(),
      })

      const [result] = await useCase.execute()

      expect(result).not.toMatchObject({ action: 'skipped-no-credits' })
    })
  })
})
