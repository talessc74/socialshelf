// Entities
export type { User, AiConsent } from './entities/User.js'
export type { Brand } from './entities/Brand.js'
export type { AccountType } from './entities/AccountType.js'
export { ALL_ACCOUNT_TYPES, DEFAULT_ACCOUNT_TYPE, isAccountType } from './entities/AccountType.js'
export type { OAuthConnection } from './entities/OAuthConnection.js'
export type { Post, PostStatus, PostOrigin, PlatformContent } from './entities/Post.js'
export type { PhotoCampaign, PhotoCampaignStatus } from './entities/PhotoCampaign.js'
export type { CampaignPhoto } from './entities/CampaignPhoto.js'
export type { CampaignItem, CampaignItemStatus } from './entities/CampaignItem.js'
export type { AutonomyTickLogEntry, AutonomyTickAction } from './entities/AutonomyTickLogEntry.js'
export type { AiUsageEvent, AiUsageCategory } from './entities/AiUsageEvent.js'
export type { Subscription, PlanTier, BillingCycle, SubscriptionStatus } from './entities/Subscription.js'
export type { CreditBalance } from './entities/CreditBalance.js'
export type {
  BrandProfile,
  BrandProfileBusiness,
  BrandProfileIdentity,
  BrandProfileVisual,
  BrandProfileVoice,
  BrandProfileNarrative,
  BrandProfileOperation,
  AutonomyLevel,
  ContentStrategy,
} from './entities/BrandProfile.js'
export type {
  GenerationRequest,
  GenerationStatus,
  PlatformCopy,
  ArtifactStatus,
  GenerationArtifact,
  ComposedVideo,
} from './entities/GenerationRequest.js'
export type { AudienceSignal } from './entities/AudienceSignal.js'
export type { NewsItem } from './entities/NewsItem.js'
export type { VerifiedNewsItem } from './entities/VerifiedNewsItem.js'
export type { TopicSuggestion } from './entities/TopicSuggestion.js'
export type { PerformanceSuggestion, PerformanceSuggestionFeedback } from './entities/PerformanceSuggestion.js'
export {
  Platform,
  PLATFORM_CHARACTER_LIMITS,
  PLATFORM_MEDIA_SUPPORT,
  ALL_PLATFORMS,
  MAX_GENERATION_ARTIFACTS,
} from './entities/Platform.js'
export type { PlatformMediaSupport } from './entities/Platform.js'
export { TemplateStyle, ALL_TEMPLATE_STYLES, TEMPLATE_STYLE_LABELS } from './entities/TemplateStyle.js'
export { AspectRatio, ALL_ASPECT_RATIOS } from './entities/AspectRatio.js'

// Ports
export type { OAuthRepository } from './ports/OAuthRepository.js'
export type { PostRepository } from './ports/PostRepository.js'
export type { TokenVaultPort } from './ports/TokenVaultPort.js'
export type { PublisherPort, PublishResult } from './ports/PublisherPort.js'
export type {
  CopyGeneratorPort,
  ContentInputs,
  ArtifactPlan,
  PlatformCopies,
  PautaContext,
  CopyGenerationResult,
} from './ports/CopyGeneratorPort.js'
export type {
  ImageGeneratorPort,
  ImagePrompt,
  GeneratedImage,
  BrandTokens,
} from './ports/ImageGeneratorPort.js'
export type {
  ArtDirectorPort,
  ArtDirectionInput,
  ArtifactBrief,
  ArtifactDirection,
  ArtDirectionResult,
} from './ports/ArtDirectorPort.js'
export type { ImageStoragePort } from './ports/ImageStoragePort.js'
export type { VideoStoragePort } from './ports/VideoStoragePort.js'
export type { VideoComposerPort } from './ports/VideoComposerPort.js'
export type { TextToSpeechPort } from './ports/TextToSpeechPort.js'
export type {
  TemplateRendererPort,
  TemplateRenderInput,
  RenderedTemplateImage,
} from './ports/TemplateRendererPort.js'
export type { GenerationRequestRepository } from './ports/GenerationRequestRepository.js'
export type { TopicAutonomyMatcherPort, TopicAutonomyMatch } from './ports/TopicAutonomyMatcherPort.js'
export type { AutonomyBrandDiscoveryPort, AutonomyEligibleBrand } from './ports/AutonomyBrandDiscoveryPort.js'
export type { AutonomyDailyCounterRepository } from './ports/AutonomyDailyCounterRepository.js'
export type { AutonomyTickLogRepository } from './ports/AutonomyTickLogRepository.js'
export type { BrandRepository } from './ports/BrandRepository.js'
export type { BrandProfileRepository } from './ports/BrandProfileRepository.js'
export type { AnalyticsReaderPort, PostMetrics } from './ports/AnalyticsReaderPort.js'
export { ContentNotFoundError } from './ports/AnalyticsReaderPort.js'
export type { AudienceSignalRepository } from './ports/AudienceSignalRepository.js'
export type { NewsSourcePort } from './ports/NewsSourcePort.js'
export type { TopicQueryPlannerPort, TopicQueryPlannerInput } from './ports/TopicQueryPlannerPort.js'
export type { TranslatorPort, TranslateInput } from './ports/TranslatorPort.js'
export type { ThumbnailFetcherPort } from './ports/ThumbnailFetcherPort.js'
export type {
  AudienceFitScorerPort,
  AudienceFitScorerInput,
  AudienceFitScorerItem,
  AudienceFitResult,
} from './ports/AudienceFitScorerPort.js'
export type { TopicSuggestionRepository } from './ports/TopicSuggestionRepository.js'
export type { PerformanceSuggestionRepository } from './ports/PerformanceSuggestionRepository.js'
export type { PerformanceSuggesterPort, PerformanceSuggestionDraft } from './ports/PerformanceSuggesterPort.js'
export type {
  PatternAnalyzerPort,
  PostPerformanceSummary,
  ProfileDiagnostic,
  ProfileDiagnosticChecklistItem,
  ProfileDiagnosticTheme,
  ProfileDiagnosticActionStep,
} from './ports/PatternAnalyzerPort.js'
export type { BrandDocumentExtractorPort, BrandProfileExtraction } from './ports/BrandDocumentExtractorPort.js'
export type {
  CampaignCaptionWriterPort,
  CampaignCaptionWriterInput,
  CampaignCaptionWriterResult,
} from './ports/CampaignCaptionWriterPort.js'
export type { ProfileDiagnosticRepository, ProfileDiagnosticRecord } from './ports/ProfileDiagnosticRepository.js'
export type { PhotoCampaignRepository } from './ports/PhotoCampaignRepository.js'
export type { CampaignPhotoRepository } from './ports/CampaignPhotoRepository.js'
export type { CampaignItemRepository } from './ports/CampaignItemRepository.js'
export type { CampaignTimelineLockRepository } from './ports/CampaignTimelineLockRepository.js'
export type { AiUsageRecorderPort, NewAiUsageEvent } from './ports/AiUsageRecorderPort.js'
export type { AiUsageReaderPort } from './ports/AiUsageReaderPort.js'
export type { SubscriptionRepository } from './ports/SubscriptionRepository.js'
export type { SelfieAssistantPort, SelfieChatTurn, SelfieAccountStatus } from './ports/SelfieAssistantPort.js'
export type { CreditBalanceRepository } from './ports/CreditBalanceRepository.js'

// Value Objects
export { derivePairwiseId } from './value-objects/PairwiseId.js'
export { computeDailySlotHours } from './value-objects/DailyPostingSlots.js'
export {
  isAspectRatioUnsupportedForInstagram,
  INSTAGRAM_MIN_ASPECT_RATIO,
  INSTAGRAM_MAX_ASPECT_RATIO,
} from './value-objects/InstagramAspectRatio.js'
export {
  PUBLISHED_POST_IMAGE_RETENTION_DAYS,
  CANCELLED_CAMPAIGN_PHOTO_RETENTION_DAYS,
} from './value-objects/StorageRetention.js'
export {
  GEMINI_FLASH_INPUT_USD_PER_1M_TOKENS,
  GEMINI_FLASH_OUTPUT_USD_PER_1M_TOKENS,
  GEMINI_IMAGE_USD_PER_IMAGE,
  GOOGLE_TTS_USD_PER_MILLION_CHARS,
  USD_TO_BRL_RATE,
  estimateGeminiCostUsd,
  estimateGeminiImageCostUsd,
  estimateTtsCostUsd,
  convertUsdToBrl,
  NO_CREDITS_AVAILABLE_MESSAGE,
} from './value-objects/AiPricing.js'
export type { GeminiUsageTokens } from './value-objects/AiPricing.js'
export { isAdminEmail } from './value-objects/AdminAccess.js'
export {
  PLAN_LIMITS,
  TRIAL_CREDITS_ALLOWANCE,
  resolveEffectivePlanLimits,
  isAutonomyLevelWithinPlan,
} from './value-objects/PlanLimits.js'
export type { PlanLimits } from './value-objects/PlanLimits.js'
export { brasiliaDateNow, startOfBrasiliaDay, brasiliaMonthKey } from './value-objects/BrasiliaDate.js'
export { groupAiUsageEventsByMonth } from './value-objects/AiUsageAggregation.js'
export type { AiUsageMonthSummary } from './value-objects/AiUsageAggregation.js'
export {
  CREDIT_COST_BRL,
  resolveEffectiveCreditState,
  applyCreditConsumption,
  applyCreditPurchase,
} from './value-objects/Credits.js'
export type { EffectiveCreditState } from './value-objects/Credits.js'
