import { randomUUID } from 'node:crypto'
import {
  TemplateStyle,
  PLATFORM_CHARACTER_LIMITS,
  NO_CREDITS_AVAILABLE_MESSAGE,
  resolveEffectivePlanLimits,
  resolveEffectiveCreditState,
  applyCreditConsumption,
} from '@socialshelf/domain'
import type {
  CopyGeneratorPort,
  ArtDirectorPort,
  ImageGeneratorPort,
  ImageStoragePort,
  TemplateRendererPort,
  GenerationRequestRepository,
  PostRepository,
  BrandProfileRepository,
  TopicSuggestionRepository,
  CreditBalanceRepository,
  SubscriptionRepository,
  GenerationRequest,
  GenerationArtifact,
  Platform,
  PlatformContent,
  AspectRatio,
  ArtifactPlan,
  TopicSuggestion,
  PostOrigin,
} from '@socialshelf/domain'
import { resolveEffectiveMaxArtifacts, hasCreditsAvailable } from '../lib/creditSpending.js'

export interface GenerateContentInput {
  userId: string
  brandId: string
  description: string
  textContent: string | null
  imageStoragePaths: string[]
  targetPlatforms: Platform[]
  topicSuggestionId: string | null
  style: TemplateStyle
  aspectRatio: AspectRatio
  includeBodyText: boolean
  origin: PostOrigin
}

export class GenerateContentUseCase {
  constructor(
    private readonly copyGenerator: CopyGeneratorPort,
    private readonly artDirector: ArtDirectorPort,
    private readonly imageGenerator: ImageGeneratorPort,
    private readonly templateRenderer: TemplateRendererPort,
    private readonly imageStorage: ImageStoragePort,
    private readonly generationRequestRepo: GenerationRequestRepository,
    private readonly postRepo: PostRepository,
    private readonly brandProfileRepo: BrandProfileRepository,
    private readonly topicSuggestionRepo: TopicSuggestionRepository,
    private readonly creditBalanceRepo: CreditBalanceRepository,
    private readonly subscriptionRepo: SubscriptionRepository,
  ) {}

  async execute(input: GenerateContentInput): Promise<GenerationRequest> {
    const now = new Date()
    let request: GenerationRequest = {
      id: randomUUID(),
      userId: input.userId,
      brandId: input.brandId,
      status: 'pending',
      inputs: {
        description: input.description,
        textContent: input.textContent,
        imageStoragePaths: input.imageStoragePaths,
        targetPlatforms: input.targetPlatforms,
        topicSuggestionId: input.topicSuggestionId,
        aspectRatio: input.aspectRatio,
        style: input.style,
        includeBodyText: input.includeBodyText,
      },
      outputs: null,
      error: null,
      createdAt: now,
      updatedAt: now,
    }
    await this.generationRequestRepo.save(request)

    const brandProfile = await this.brandProfileRepo.findLatestByBrand(input.userId, input.brandId)

    // Subscription deveria sempre existir aqui (toda marca passa por EnsureSubscriptionUseCase
    // na criação, em apps/api) — null é tratado como "ilimitado" por segurança contra falha,
    // mesma filosofia fail-open do mecanismo que isto substitui (_local-adr-policy-0NN).
    const subscription = await this.subscriptionRepo.findByUserId(input.userId)
    const monthlyCreditsIncluded = subscription ? resolveEffectivePlanLimits(subscription).monthlyCreditsIncluded : null
    const creditBalance = await this.creditBalanceRepo.findByUserId(input.userId)
    const creditState = resolveEffectiveCreditState(creditBalance, monthlyCreditsIncluded, now)

    if (!hasCreditsAvailable(creditState.totalAvailable)) {
      await this.generationRequestRepo.updateStatus(request.id, 'failed', NO_CREDITS_AVAILABLE_MESSAGE)
      return { ...request, status: 'failed', error: NO_CREDITS_AVAILABLE_MESSAGE }
    }

    const topicSuggestion = await this.resolveTopicSuggestion(input.userId, input.brandId, input.topicSuggestionId)
    const pautaContext = topicSuggestion
      ? { headline: topicSuggestion.headline, rationale: topicSuggestion.rationale }
      : null

    request.status = 'generating_copy'
    await this.generationRequestRepo.updateStatus(request.id, 'generating_copy')

    // Fotos próprias (modo 'fixed') nunca chamam o gerador de imagem por IA — não consomem
    // crédito, então o saldo não entra no teto. Modo 'free' (geração de verdade) é clampado pelo
    // saldo disponível, pra nunca tentar produzir mais imagens do que o usuário pode pagar.
    const artifactPlan: ArtifactPlan =
      input.imageStoragePaths.length > 0
        ? { mode: 'fixed', count: input.imageStoragePaths.length }
        : { mode: 'free', maxCount: resolveEffectiveMaxArtifacts(creditState.totalAvailable) }

    let copyResult
    try {
      copyResult = await this.copyGenerator.generateCopy({
        userId: input.userId,
        brandId: input.brandId,
        description: input.description,
        ...(input.textContent !== null && { textContent: input.textContent }),
        images: [],
        targetPlatforms: input.targetPlatforms,
        artifactPlan,
        pautaContext,
        brandBusiness: brandProfile?.business ?? null,
        brandVoice: brandProfile?.voice ?? null,
        contentStrategy: brandProfile?.operation.contentStrategy ?? 'news',
        contentCta: brandProfile?.operation.contentCta ?? '',
        includeBodyText: input.includeBodyText,
      })
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err)
      await this.generationRequestRepo.updateStatus(request.id, 'failed', error)
      return { ...request, status: 'failed', error }
    }

    // Gemini sometimes ignores the character limits stated in the prompt, so clamp here
    // as a safety net to avoid rejecting the post downstream (CreatePostUseCase enforces the same limits).
    for (const [platform, copy] of Object.entries(copyResult.copies) as [Platform, { text: string; charCount: number }][]) {
      const limit = PLATFORM_CHARACTER_LIMITS[platform]
      if (copy.text.length > limit) {
        const truncated = truncateToLimit(copy.text, limit)
        copyResult.copies[platform] = { text: truncated, charCount: truncated.length }
      }
    }

    const artifacts: GenerationArtifact[] = copyResult.headlines.map((_, i) => ({
      position: i + 1,
      status: 'pending',
      imageStoragePath: null,
      backgroundImageStoragePath: null,
      error: null,
    }))

    request = {
      ...request,
      status: 'generating_image',
      outputs: {
        copies: copyResult.copies,
        cta: copyResult.cta,
        headlines: copyResult.headlines,
        visualBriefs: copyResult.visualBriefs,
        bodyTexts: copyResult.bodyTexts,
        artifacts,
        composedVideo: null,
      },
    }
    await this.generationRequestRepo.updateOutputs(request.id, request.outputs!)
    await this.generationRequestRepo.updateStatus(request.id, 'generating_image')

    const brandTokens = brandProfile
      ? {
          primaryColor: brandProfile.visual.primaryColor,
          secondaryColor: brandProfile.visual.secondaryColor,
          typography: brandProfile.visual.typography,
        }
      : null

    const logoImage = brandProfile?.visual.logoStoragePath
      ? await this.imageStorage.download(brandProfile.visual.logoStoragePath)
      : null

    // Direção de arte só importa quando alguma imagem será gerada por IA — em modo `fixed`
    // (fotos próprias enviadas), todo artefato usa a foto do usuário e o ImageGeneratorPort
    // nunca é chamado, então pedi-la aqui seria uma chamada de IA desperdiçada.
    const imagePromptsByPosition = new Map<number, string>(
      artifacts.map((artifact) => [artifact.position, copyResult.visualBriefs[artifact.position - 1]!]),
    )
    const negativePromptsByPosition = new Map<number, string>()
    if (input.imageStoragePaths.length === 0) {
      try {
        const direction = await this.artDirector.direct({
          userId: input.userId,
          brandId: input.brandId,
          description: input.description,
          targetPlatforms: input.targetPlatforms,
          artifacts: artifacts.map((artifact) => ({
            position: artifact.position,
            headline: copyResult.headlines[artifact.position - 1]!,
            visualBrief: copyResult.visualBriefs[artifact.position - 1]!,
          })),
          style: input.style,
          aspectRatio: input.aspectRatio,
          brandVoice: brandProfile?.voice ?? null,
          brandTokens,
          pautaContext,
        })
        for (const artifactDirection of direction.artifacts) {
          imagePromptsByPosition.set(artifactDirection.position, artifactDirection.imagePrompt)
          if (artifactDirection.negativePrompt.trim().length > 0) {
            negativePromptsByPosition.set(artifactDirection.position, artifactDirection.negativePrompt)
          }
        }
      } catch {
        // Falha na direção de arte não deve travar a geração — seguimos com o visualBrief cru.
      }
    }

    for (const artifact of artifacts) {
      artifact.status = 'generating'
    }
    await this.generationRequestRepo.updateOutputs(request.id, request.outputs!)

    await Promise.all(
      artifacts.map(async (artifact) => {
        try {
          const headline = copyResult.headlines[artifact.position - 1]!
          const bodyText = copyResult.bodyTexts[artifact.position - 1]!
          const hasBodyOverlay = input.includeBodyText && bodyText.trim().length > 0
          const uploadedPath = input.imageStoragePaths[artifact.position - 1]
          const image = uploadedPath
            ? await this.imageStorage.download(uploadedPath)
            : await this.imageGenerator.generateImage({
                userId: input.userId,
                brandId: input.brandId,
                description: imagePromptsByPosition.get(artifact.position)!,
                ...(negativePromptsByPosition.has(artifact.position) && {
                  negativePrompt: negativePromptsByPosition.get(artifact.position)!,
                }),
                brandTokens,
                position: artifact.position,
                totalArtifacts: artifacts.length,
                aspectRatio: input.aspectRatio,
                templateStyle: input.style,
                hasTextOverlay: input.style !== TemplateStyle.NO_TEXT && headline.trim().length > 0,
                hasBodyOverlay,
              })
          const backgroundImageStoragePath = uploadedPath
            ?? (await this.imageStorage.upload(
              input.userId,
              input.brandId,
              Buffer.from(image.base64, 'base64'),
              image.mimeType,
              `${request.id}-bg`,
            ))
          const finalImage = await this.templateRenderer.render({
            backgroundImage: image,
            headline,
            body: hasBodyOverlay ? bodyText : null,
            style: input.style,
            brandTokens,
            logoImage,
          })
          const path = await this.imageStorage.upload(
            input.userId,
            input.brandId,
            Buffer.from(finalImage.base64, 'base64'),
            finalImage.mimeType,
            request.id,
          )
          artifact.status = 'ready'
          artifact.imageStoragePath = path
          artifact.backgroundImageStoragePath = backgroundImageStoragePath
        } catch (err) {
          artifact.status = 'failed'
          artifact.error = err instanceof Error ? err.message : String(err)
        }
        await this.generationRequestRepo.updateOutputs(request.id, request.outputs!)
      }),
    )

    const readyArtifacts = artifacts.filter((a) => a.status === 'ready')
    if (readyArtifacts.length === 0) {
      const error = 'All artifacts failed to generate'
      request = { ...request, status: 'failed', error }
      await this.generationRequestRepo.updateStatus(request.id, 'failed', error)
      return request
    }

    // Cobra só pelo que de fato foi produzido (não pelo teto negociado antes de gerar) — modo
    // 'fixed' (fotos próprias) nunca chega aqui tendo consumido nada, e contas ilimitadas
    // (monthlyCreditsIncluded null) não gravam saldo nenhum. atomicUpdate (não save) porque o
    // saldo lido no início desta função pode estar velho — a geração toda roda entre a leitura
    // e aqui, e outra geração concorrente do mesmo usuário pode ter gravado nesse meio-tempo;
    // uma transação garante que a dedução parte do estado real, não do snapshot antigo
    // (_local-adr-policy-044).
    if (input.imageStoragePaths.length === 0 && monthlyCreditsIncluded !== null) {
      await this.creditBalanceRepo.atomicUpdate(input.userId, (current) =>
        applyCreditConsumption(current, input.userId, monthlyCreditsIncluded, readyArtifacts.length, new Date()),
      )
    }

    request = { ...request, status: 'ready' }
    await this.generationRequestRepo.updateStatus(request.id, 'ready')

    const content: PlatformContent[] = Object.entries(copyResult.copies).map(([platform, copy]) => ({
      platform: platform as Platform,
      text: copy!.text,
      charCount: copy!.charCount,
    }))

    await this.postRepo.save({
      id: randomUUID(),
      userId: input.userId,
      brandId: input.brandId,
      brandProfileVersion: brandProfile?.version ?? null,
      content,
      imageStoragePaths: readyArtifacts.map((a) => a.imageStoragePath!),
      videoStoragePath: null,
      videoConsentAcceptedAt: null,
      status: 'ai-draft',
      origin: input.origin,
      campaignId: null,
      scheduledAt: null,
      publishedAt: null,
      externalIds: {},
      sourceArticleUrl: topicSuggestion?.articleUrl ?? null,
      imagesDeletedAt: null,
      savedForLater: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    })

    return request
  }

  private async resolveTopicSuggestion(
    userId: string,
    brandId: string,
    topicSuggestionId: string | null,
  ): Promise<TopicSuggestion | null> {
    if (!topicSuggestionId) return null
    return this.topicSuggestionRepo.findById(userId, brandId, topicSuggestionId)
  }
}

function truncateToLimit(text: string, limit: number): string {
  const ellipsis = '…'
  const truncated = text.slice(0, limit - ellipsis.length)
  const lastSpace = truncated.lastIndexOf(' ')
  return (lastSpace > 0 ? truncated.slice(0, lastSpace) : truncated) + ellipsis
}
