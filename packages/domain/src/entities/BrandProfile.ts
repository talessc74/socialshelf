import type { TemplateStyle } from './TemplateStyle.js'

export interface BrandProfileBusiness {
  name: string
  segment: string
  description: string
}

export interface BrandProfileIdentity {
  positioning: string
  values: string[]
}

export interface BrandProfileVisual {
  primaryColor: string
  secondaryColor: string
  typography: string
  logoStoragePath: string | null
}

export interface BrandProfileVoice {
  tone: string
  allowedVocabulary: string[]
  prohibitedVocabulary: string[]
}

export interface BrandProfileNarrative {
  recurringThemes: string[]
}

export type AutonomyLevel = 'manual' | 'semi-automatic' | 'automatic'

// Estratégia de conteúdo da marca (Etapa 1 de estratégias por marca): 'news' é o
// comportamento histórico — pauta nasce de notícia ligada à marca e a copy comenta a
// notícia. 'cases' é opt-in por marca: a copy abre com uma situação concreta do cotidiano
// em segunda pessoa ("você tem razão?") e fecha com CTA único pro produto/link da bio.
// Marcas sem o campo (perfis antigos) são lidas como 'news' na normalização — nenhum
// perfil existente muda de comportamento sem configuração explícita.
export type ContentStrategy = 'news' | 'cases'

export interface BrandProfileOperation {
  autonomyLevel: AutonomyLevel
  autoPublishTopics: string[]
  blockedTopics: string[]
  // Teto diário de posts que o modo automático pode gerar e publicar sozinho, por marca —
  // guardrail obrigatório antes de ativar publicação autônoma (_local-bdr-plan-002, Fase 4).
  // Só é imposto de fato quando autonomyLevel é 'automatic'; nos demais níveis o campo
  // existe mas não é lido por nenhuma verificação.
  maxAutoPostsPerDay: number
  // Ordem de preferência de estilo visual do card pra geração automática/semi-automática —
  // sempre os 4 TemplateStyle, sem repetir e sem faltar nenhum (validado como permutação em
  // apps/api). O tick não usa sempre o primeiro: TopicAutonomyMatcherPort escolhe, dentro
  // desta ordem, o que combina melhor com o assunto de cada pauta.
  stylePreferences: TemplateStyle[]
  // Teto de gasto estimado com IA (texto + imagem) por dia, em R$, escolhido pelo próprio
  // usuário — null significa "sem limite configurado" (comportamento atual, nunca bloqueia).
  // Ao ser atingido, GenerateContentUseCase/EditArtifactUseCase (apps/generator) recusam gerar
  // e devolvem um erro explicativo; o dia (Brasília) reseta o contador automaticamente, sem
  // e-mail nem ação manual do usuário no momento (_local-edr-policy-073).
  dailyAiSpendingLimitBrl: number | null
  // Opcional por retrocompatibilidade: ausente = 'news' (comportamento atual). Só uma
  // marca configurada explicitamente como 'cases' recebe o formato de caso na copy.
  contentStrategy?: ContentStrategy
  // Convite (CTA) da estratégia 'cases', escrito pelo dono da marca. Vazio/ausente = convite
  // neutro, sem prometer gratuidade: só a marca sabe o que é grátis e o que é pago.
  contentCta?: string
}

export interface BrandProfile {
  id: string
  userId: string
  brandId: string
  version: number
  business: BrandProfileBusiness
  identity: BrandProfileIdentity
  visual: BrandProfileVisual
  voice: BrandProfileVoice
  narrative: BrandProfileNarrative
  operation: BrandProfileOperation
  createdAt: Date
}
