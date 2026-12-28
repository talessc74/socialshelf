'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, ApiError, type ApiBrandProfile } from '../../../lib/api'
import { ALL_TEMPLATE_STYLES, type AutonomyLevel, type ContentStrategy } from '@socialshelf/domain'
import { TagListEditor } from '../../../components/TagListEditor'
import { TopicChecklist } from '../../../components/TopicChecklist'
import { AutonomyTickHistory } from '../../../components/AutonomyTickHistory'
import { BrandPostPreview } from '../../../components/BrandPostPreview'
import { StylePreferenceRanking } from '../../../components/StylePreferenceRanking'
import { PlanLimitPaywall, isPlanLimitError } from '../../../components/PlanLimitPaywall'
import { buildBrandMessage } from '../../../lib/selfieBrandCompleteness'
import { useSelfieNarrateOnReady } from '../../../contexts/AssistantContext'
import { useBrand } from '../../../contexts/BrandContext'
import type { AccountType } from '../../../lib/api'

const ACCOUNT_TYPE_OPTIONS: Array<{ value: AccountType; label: string; description: string }> = [
  {
    value: 'personal',
    label: 'Pessoal',
    description: 'É a sua conta, sobre a sua vida. Os textos falam em primeira pessoa e sem CTA — são só as fotos e o momento.',
  },
  {
    value: 'professional',
    label: 'Profissional',
    description: 'É a conta de um negócio/marca. Os textos citam a marca pelo nome e usam chamadas para ação (CTA).',
  },
]

type BrandProfileForm = Omit<ApiBrandProfile, 'id' | 'userId' | 'brandId' | 'version' | 'createdAt'>

const EMPTY_FORM: BrandProfileForm = {
  business: { name: '', segment: '', description: '' },
  identity: { positioning: '', values: [] },
  visual: { primaryColor: '#9d174d', secondaryColor: '#1f2937', typography: 'Inter', logoStoragePath: null },
  voice: { tone: '', allowedVocabulary: [], prohibitedVocabulary: [] },
  narrative: { recurringThemes: [] },
  operation: {
    autonomyLevel: 'manual',
    autoPublishTopics: [],
    blockedTopics: [],
    maxAutoPostsPerDay: 1,
    stylePreferences: ALL_TEMPLATE_STYLES,
    dailyAiSpendingLimitBrl: null,
    contentStrategy: 'news',
    contentCta: '',
  },
}

const PALETTE_PRESETS: Array<{ label: string; description: string; primaryColor: string; secondaryColor: string }> = [
  { label: 'Mono + Azul', description: 'Clássico extremo', primaryColor: '#2563eb', secondaryColor: '#0f172a' },
  { label: 'Slate + Indigo', description: 'Tech moderno', primaryColor: '#6366f1', secondaryColor: '#1e293b' },
  { label: 'Stone + Âmbar', description: 'Warm editorial', primaryColor: '#f59e0b', secondaryColor: '#44403c' },
  { label: 'Black + Verde', description: 'Energia startup', primaryColor: '#22c55e', secondaryColor: '#171717' },
  { label: 'Off-white + Coral', description: 'Lifestyle', primaryColor: '#f43f5e', secondaryColor: '#27272a' },
  { label: 'Pastel Wellness', description: 'Wellness/coach', primaryColor: '#ec4899', secondaryColor: '#475569' },
  { label: 'Vintage Editorial', description: 'Retrô/literatura', primaryColor: '#b91c1c', secondaryColor: '#292524' },
  { label: 'Tropical Bright', description: 'Juventude/energia', primaryColor: '#fb923c', secondaryColor: '#115e59' },
]

const CONTENT_STRATEGY_OPTIONS: Array<{ value: ContentStrategy; label: string; description: string }> = [
  { value: 'news', label: 'Notícias', description: 'A IA comenta novidades ligadas à marca, com o seu ângulo.' },
  {
    value: 'cases',
    label: 'Casos',
    description: 'A IA abre com uma situação do dia a dia e pergunta: "Você tem razão?".',
  },
]

const CONTENT_CTA_MAX_LENGTH = 160

const AUTONOMY_OPTIONS: Array<{ value: AutonomyLevel; label: string; description: string }> = [
  { value: 'manual', label: 'Manual', description: 'A IA sugere, você revisa e publica cada post manualmente.' },
  {
    value: 'semi-automatic',
    label: 'Semi-automático',
    description: 'A IA cria os rascunhos prontos; você só aprova antes de publicar.',
  },
  {
    value: 'automatic',
    label: 'Automático',
    description: 'A IA cria e publica sozinha, dentro dos tópicos liberados.',
  },
]

const TYPOGRAPHY_OPTIONS = ['Inter', 'sans-serif bold', 'serif']

// Categorias amplas o bastante para fazer sentido em qualquer segmento — quem está começando
// marca o que se aplica em vez de encarar uma caixa de texto em branco sem saber o que digitar.
const AUTO_PUBLISH_TOPIC_OPTIONS = [
  'Lançamento de produto ou serviço',
  'Dicas e conteúdo educativo',
  'Bastidores da empresa',
  'Depoimento ou case de cliente',
  'Novidades do setor',
  'Conquistas e marcos da empresa',
  'Promoções e ofertas',
  'Datas comemorativas do nicho',
]

const BLOCKED_TOPIC_OPTIONS = [
  'Política',
  'Religião',
  'Comparação direta com concorrentes',
  'Processos jurídicos em andamento',
  'Temas polêmicos ou controversos',
  'Crises internas da empresa',
]

export default function BrandSettingsPage() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const [form, setForm] = useState<BrandProfileForm>(EMPTY_FORM)
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [planLimitError, setPlanLimitError] = useState<ApiError | null>(null)
  const [saved, setSaved] = useState(false)
  const [extracting, setExtracting] = useState(false)
  const [extractionNotice, setExtractionNotice] = useState('')
  const [maxAutoPostsPerDayInput, setMaxAutoPostsPerDayInput] = useState('')
  const { activeBrand, setAccountType } = useBrand()
  const [accountTypeSaving, setAccountTypeSaving] = useState(false)
  const [accountTypeError, setAccountTypeError] = useState('')

  const handleAccountTypeChange = async (next: AccountType) => {
    if (!activeBrand || activeBrand.accountType === next || accountTypeSaving) return
    setAccountTypeError('')
    setAccountTypeSaving(true)
    try {
      await setAccountType(activeBrand.id, next)
    } catch (err) {
      setAccountTypeError(err instanceof Error ? err.message : 'Erro ao alterar o tipo de conta.')
    } finally {
      setAccountTypeSaving(false)
    }
  }

  const { data: brandProfile, isLoading } = useQuery({
    queryKey: ['brand-profile'],
    queryFn: () => api.getBrandProfile(),
  })
  useSelfieNarrateOnReady(!isLoading ? buildBrandMessage(brandProfile ?? null) : null)

  useEffect(() => {
    if (brandProfile) {
      setForm({
        business: brandProfile.business,
        identity: brandProfile.identity,
        visual: brandProfile.visual,
        voice: brandProfile.voice,
        narrative: brandProfile.narrative,
        operation: {
          ...brandProfile.operation,
          // Perfis salvos antes desta feature não têm o campo — mesmo default de leitura já
          // usado no tick de autonomia (apps/publisher/FirestoreAutonomyBrandDiscovery).
          stylePreferences:
            brandProfile.operation.stylePreferences && brandProfile.operation.stylePreferences.length > 0
              ? brandProfile.operation.stylePreferences
              : ALL_TEMPLATE_STYLES,
          // Idem: perfis salvos antes do guardrail de teto diário (_local-edr-policy-038)
          // vinham sem este campo — undefined some no JSON e o PUT falhava com "Invalid
          // request body" mesmo pra quem nunca tocou nesse campo. O backend já normaliza na
          // leitura; este fallback é só defesa extra pro estado local do formulário.
          maxAutoPostsPerDay:
            typeof brandProfile.operation.maxAutoPostsPerDay === 'number' ? brandProfile.operation.maxAutoPostsPerDay : 1,
          // Campo mantido só por compatibilidade com o schema salvo — não controla mais nada
          // (substituído pelo saldo de créditos mensal, _local-adr-policy-0NN); sem UI pra
          // editá-lo.
          dailyAiSpendingLimitBrl: brandProfile.operation.dailyAiSpendingLimitBrl ?? null,
          contentStrategy: brandProfile.operation.contentStrategy ?? 'news',
          contentCta: brandProfile.operation.contentCta ?? '',
        },
      })
      setMaxAutoPostsPerDayInput(
        String(typeof brandProfile.operation.maxAutoPostsPerDay === 'number' ? brandProfile.operation.maxAutoPostsPerDay : 1),
      )
    }
  }, [brandProfile])

  const handleLogoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError('')
    setUploading(true)
    try {
      const path = await api.uploadImage(file)
      setForm((prev) => ({ ...prev, visual: { ...prev.visual, logoStoragePath: path } }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao enviar o logo.')
    } finally {
      setUploading(false)
    }
  }

  const handleDocumentChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError('')
    setExtractionNotice('')
    setExtracting(true)
    try {
      const extraction = await api.uploadBrandDocument(file)
      const next: BrandProfileForm = {
        ...form,
        business: { ...form.business },
        identity: { ...form.identity },
        voice: { ...form.voice },
        narrative: { ...form.narrative },
      }
      let filledCount = 0
      const fillText = (current: string, incoming: string | undefined): string => {
        if (current.trim() || !incoming) return current
        filledCount++
        return incoming
      }
      const fillList = (current: string[], incoming: string[] | undefined): string[] => {
        if (current.length > 0 || !incoming?.length) return current
        filledCount++
        return incoming
      }

      if (extraction.business) {
        next.business.name = fillText(next.business.name, extraction.business.name)
        next.business.segment = fillText(next.business.segment, extraction.business.segment)
        next.business.description = fillText(next.business.description, extraction.business.description)
      }
      if (extraction.identity) {
        next.identity.positioning = fillText(next.identity.positioning, extraction.identity.positioning)
        next.identity.values = fillList(next.identity.values, extraction.identity.values)
      }
      if (extraction.voice) {
        next.voice.tone = fillText(next.voice.tone, extraction.voice.tone)
        next.voice.allowedVocabulary = fillList(next.voice.allowedVocabulary, extraction.voice.allowedVocabulary)
        next.voice.prohibitedVocabulary = fillList(next.voice.prohibitedVocabulary, extraction.voice.prohibitedVocabulary)
      }
      if (extraction.narrative) {
        next.narrative.recurringThemes = fillList(next.narrative.recurringThemes, extraction.narrative.recurringThemes)
      }

      setForm(next)
      setExtractionNotice(
        filledCount > 0
          ? `Preenchemos ${filledCount} campo(s) que estavam vazios com base no documento. Revise e salve quando estiver pronto.`
          : 'O documento não trouxe informação nova para os campos que ainda estão vazios.',
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao processar o documento.')
    } finally {
      setExtracting(false)
    }
  }

  const handleSave = async () => {
    setError('')
    setPlanLimitError(null)
    setSaved(false)
    setSaving(true)
    try {
      await api.updateBrandProfile(form)
      await queryClient.invalidateQueries({ queryKey: ['brand-profile'] })
      setSaved(true)
    } catch (err) {
      if (isPlanLimitError(err)) {
        setPlanLimitError(err)
      } else {
        setError(err instanceof Error ? err.message : 'Erro ao salvar a marca.')
      }
    } finally {
      setSaving(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted">
        <div className="h-4 w-4 animate-spin rounded-full border-2 border-accent border-t-transparent" />
        Carregando…
      </div>
    )
  }

  return (
    <div className="space-y-6 pb-12">
      <div className="flex items-center gap-4">
        <button onClick={() => router.back()} className="text-sm text-muted hover:text-ink">
          ← Voltar
        </button>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-accent">Painel da marca</p>
          <h1 className="text-2xl font-bold text-ink">Configurações da Marca</h1>
        </div>
      </div>

      {!brandProfile && (
        <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Você ainda não tem uma marca cadastrada. Preencha os campos abaixo e salve para criar a primeira versão.
        </p>
      )}

      <p className="text-xs text-muted">
        Cada vez que você salva, é criada uma nova versão da marca — posts já criados continuam usando a
        versão da época em que foram gerados.
      </p>

      {activeBrand && (
        <section className="space-y-3 rounded-2xl border border-line bg-card p-5 shadow-card">
          <div>
            <h2 className="text-sm font-semibold text-ink">Tipo de conta</h2>
            <p className="mt-1 text-xs text-muted">
              Define o registro dos textos gerados pela IA — inclusive nas campanhas de fotos.
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {ACCOUNT_TYPE_OPTIONS.map((opt) => {
              const selected = activeBrand.accountType === opt.value
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="switch"
                  aria-checked={selected}
                  disabled={accountTypeSaving}
                  onClick={() => handleAccountTypeChange(opt.value)}
                  className={`rounded-xl border p-3 text-left transition disabled:opacity-60 ${
                    selected ? 'border-accent bg-accent-soft' : 'border-line hover:border-accent'
                  }`}
                >
                  <span className="block text-sm font-semibold text-ink">{opt.label}</span>
                  <span className="mt-0.5 block text-xs text-muted">{opt.description}</span>
                </button>
              )
            })}
          </div>
          {accountTypeSaving && <p className="text-xs text-muted">Salvando tipo de conta…</p>}
          {accountTypeError && <p className="text-xs font-medium text-red-700">{accountTypeError}</p>}
        </section>
      )}

      <section className="space-y-3 rounded-2xl border border-line bg-card p-5 shadow-card">
        <h2 className="text-sm font-semibold text-ink">Documento da marca</h2>
        <p className="text-xs text-muted">
          Opcional: suba um documento (PDF ou TXT) com detalhes da marca ou do produto. A IA lê e preenche
          automaticamente os campos abaixo que ainda estiverem vazios — campos já preenchidos não são alterados.
        </p>
        <input
          type="file"
          accept="application/pdf,text/plain"
          onChange={handleDocumentChange}
          disabled={extracting}
          className="block w-full text-sm text-muted"
        />
        {extracting && <p className="text-xs text-muted">Lendo documento…</p>}
        {extractionNotice && <p className="text-xs font-medium text-accent">{extractionNotice}</p>}
      </section>

      <section className="space-y-4 rounded-2xl border border-line bg-card p-5 shadow-card">
        <h2 className="text-sm font-semibold text-ink">Negócio</h2>
        <div>
          <label className="mb-1.5 block text-sm font-semibold text-ink">Nome da marca</label>
          <input
            type="text"
            value={form.business.name}
            onChange={(e) => setForm((prev) => ({ ...prev, business: { ...prev.business, name: e.target.value } }))}
            className="w-full rounded-xl border border-line bg-card text-ink px-3 py-2 text-sm focus:border-accent focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-semibold text-ink">Segmento</label>
          <input
            type="text"
            value={form.business.segment}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, business: { ...prev.business, segment: e.target.value } }))
            }
            className="w-full rounded-xl border border-line bg-card text-ink px-3 py-2 text-sm focus:border-accent focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-semibold text-ink">Descrição</label>
          <textarea
            value={form.business.description}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, business: { ...prev.business, description: e.target.value } }))
            }
            rows={3}
            className="w-full rounded-xl border border-line bg-card text-ink px-3 py-2 text-sm focus:border-accent focus:outline-none"
          />
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-line bg-card p-5 shadow-card">
        <h2 className="text-sm font-semibold text-ink">Identidade</h2>
        <div>
          <label className="mb-1.5 block text-sm font-semibold text-ink">Posicionamento</label>
          <textarea
            value={form.identity.positioning}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, identity: { ...prev.identity, positioning: e.target.value } }))
            }
            rows={2}
            placeholder="Como a marca quer ser percebida pelo público"
            className="w-full rounded-xl border border-line bg-card text-ink px-3 py-2 text-sm focus:border-accent focus:outline-none"
          />
        </div>
        <TagListEditor
          label="Valores"
          placeholder="Ex: transparência"
          values={form.identity.values}
          onChange={(values) => setForm((prev) => ({ ...prev, identity: { ...prev.identity, values } }))}
        />
        <div>
          <label className="mb-1.5 block text-sm font-semibold text-ink">Logo</label>
          <p className="mb-2 text-xs text-muted">Aparece como ícone fixo em cada card gerado.</p>
          {form.visual.logoStoragePath && (
            <p className="mb-2 text-xs font-medium text-green-700">Logo cadastrado.</p>
          )}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleLogoChange}
            disabled={uploading}
            className="block w-full text-sm text-muted"
          />
          {uploading && <p className="mt-1 text-xs text-muted">Enviando…</p>}
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-line bg-card p-5 shadow-card">
        <h2 className="text-sm font-semibold text-ink">Visual</h2>
        <div>
          <p className="mb-2 text-sm font-semibold text-ink">Paletas prontas</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {PALETTE_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    visual: { ...prev.visual, primaryColor: preset.primaryColor, secondaryColor: preset.secondaryColor },
                  }))
                }
                className="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5 text-left hover:border-accent hover:bg-accent-soft"
              >
                <span className="flex shrink-0 gap-1">
                  <span className="h-6 w-6 rounded-full" style={{ backgroundColor: preset.primaryColor }} />
                  <span className="h-6 w-6 rounded-full" style={{ backgroundColor: preset.secondaryColor }} />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-ink">{preset.label}</span>
                  <span className="block text-xs text-muted">{preset.description}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-ink">Cor primária</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={form.visual.primaryColor}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, visual: { ...prev.visual, primaryColor: e.target.value } }))
                }
                className="h-10 w-10 shrink-0 cursor-pointer rounded-lg border border-line"
              />
              <input
                type="text"
                value={form.visual.primaryColor}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, visual: { ...prev.visual, primaryColor: e.target.value } }))
                }
                className="w-full rounded-xl border border-line bg-card text-ink px-3 py-2 text-sm font-mono focus:border-accent focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-ink">Cor secundária</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={form.visual.secondaryColor}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, visual: { ...prev.visual, secondaryColor: e.target.value } }))
                }
                className="h-10 w-10 shrink-0 cursor-pointer rounded-lg border border-line"
              />
              <input
                type="text"
                value={form.visual.secondaryColor}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, visual: { ...prev.visual, secondaryColor: e.target.value } }))
                }
                className="w-full rounded-xl border border-line bg-card text-ink px-3 py-2 text-sm font-mono focus:border-accent focus:outline-none"
              />
            </div>
          </div>
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-semibold text-ink">Tipografia</label>
          <select
            value={form.visual.typography}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, visual: { ...prev.visual, typography: e.target.value } }))
            }
            className="w-full rounded-xl border border-line bg-card text-ink px-3 py-2 text-sm focus:border-accent focus:outline-none"
          >
            {TYPOGRAPHY_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold text-ink">Pré-visualização</p>
          <p className="mb-3 text-xs text-muted">
            Como o logo e a cor primária aparecem nos cards gerados, em tempo real.
          </p>
          <BrandPostPreview
            primaryColor={form.visual.primaryColor}
            logoStoragePath={form.visual.logoStoragePath}
          />
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-line bg-card p-5 shadow-card">
        <h2 className="text-sm font-semibold text-ink">Voz</h2>
        <div>
          <label className="mb-1.5 block text-sm font-semibold text-ink">Tom de voz</label>
          <input
            type="text"
            value={form.voice.tone}
            onChange={(e) => setForm((prev) => ({ ...prev, voice: { ...prev.voice, tone: e.target.value } }))}
            placeholder="Ex: direto e provocativo"
            className="w-full rounded-xl border border-line bg-card text-ink px-3 py-2 text-sm focus:border-accent focus:outline-none"
          />
        </div>
        <TagListEditor
          label="Vocabulário permitido"
          placeholder="Palavra ou expressão"
          values={form.voice.allowedVocabulary}
          onChange={(allowedVocabulary) =>
            setForm((prev) => ({ ...prev, voice: { ...prev.voice, allowedVocabulary } }))
          }
        />
        <TagListEditor
          label="Termos proibidos"
          placeholder="Palavra que a marca nunca usa"
          values={form.voice.prohibitedVocabulary}
          onChange={(prohibitedVocabulary) =>
            setForm((prev) => ({ ...prev, voice: { ...prev.voice, prohibitedVocabulary } }))
          }
        />
      </section>

      <section className="space-y-4 rounded-2xl border border-line bg-card p-5 shadow-card">
        <h2 className="text-sm font-semibold text-ink">Narrativa</h2>
        <TagListEditor
          label="Temas recorrentes"
          helperText="Assuntos que a marca sempre volta a abordar."
          placeholder="Ex: produtividade"
          values={form.narrative.recurringThemes}
          onChange={(recurringThemes) => setForm((prev) => ({ ...prev, narrative: { recurringThemes } }))}
        />
      </section>

      <section className="space-y-4 rounded-2xl border border-line bg-card p-5 shadow-card">
        <h2 className="text-sm font-semibold text-ink">Operação</h2>
        <div>
          <p className="mb-2 text-sm font-semibold text-ink">Estratégia de conteúdo</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {CONTENT_STRATEGY_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                aria-pressed={form.operation.contentStrategy === opt.value}
                onClick={() =>
                  setForm((prev) => ({ ...prev, operation: { ...prev.operation, contentStrategy: opt.value } }))
                }
                className={`rounded-xl border p-3 text-left ${
                  form.operation.contentStrategy === opt.value
                    ? 'border-accent bg-accent-soft'
                    : 'border-line hover:border-accent'
                }`}
              >
                <span className="block text-sm font-semibold text-ink">{opt.label}</span>
                <span className="block text-xs text-muted">{opt.description}</span>
              </button>
            ))}
          </div>
        </div>
        {form.operation.contentStrategy === 'cases' && (
          <div className="rounded-xl border border-accent/50 bg-accent-soft p-3">
            <label className="block text-sm font-semibold text-ink" htmlFor="content-cta">
              Convite no fim do post
            </label>
            <p id="content-cta-help" className="mb-2 text-xs text-muted">
              Se algo for grátis, diga exatamente o quê. Em branco, a IA convida para o link da bio sem falar em
              grátis.
            </p>
            <textarea
              id="content-cta"
              aria-describedby="content-cta-help"
              rows={2}
              maxLength={CONTENT_CTA_MAX_LENGTH}
              placeholder="Ex: Veja o resultado grátis. Relatório completo é pago. Link na bio."
              value={form.operation.contentCta ?? ''}
              onChange={(e) => {
                const contentCta = e.target.value
                setForm((prev) => ({ ...prev, operation: { ...prev.operation, contentCta } }))
              }}
              className="w-full rounded-lg border border-line bg-card px-3 py-2 text-sm text-ink"
            />
          </div>
        )}
        <div>
          <p className="mb-2 text-sm font-semibold text-ink">Nível de autonomia da IA</p>
          <div className="grid gap-2 sm:grid-cols-3">
            {AUTONOMY_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() =>
                  setForm((prev) => ({ ...prev, operation: { ...prev.operation, autonomyLevel: opt.value } }))
                }
                className={`rounded-xl border p-3 text-left ${
                  form.operation.autonomyLevel === opt.value
                    ? 'border-accent bg-accent-soft'
                    : 'border-line hover:border-accent'
                }`}
              >
                <span className="block text-sm font-semibold text-ink">{opt.label}</span>
                <span className="block text-xs text-muted">{opt.description}</span>
              </button>
            ))}
          </div>
        </div>
        {form.operation.autonomyLevel === 'automatic' && (
          <div className="rounded-xl border border-accent/50 bg-accent-soft p-3">
            <label className="block text-sm font-semibold text-ink" htmlFor="max-auto-posts-per-day">
              Máximo de posts automáticos por dia
            </label>
            <p className="mb-2 text-xs text-muted">
              Guardrail obrigatório do modo automático: a IA nunca publica mais que esse número de
              posts sozinha, por dia, nesta marca.
            </p>
            <input
              id="max-auto-posts-per-day"
              type="number"
              min={1}
              max={10}
              value={maxAutoPostsPerDayInput}
              onChange={(e) => {
                const raw = e.target.value
                setMaxAutoPostsPerDayInput(raw)
                const parsed = Number(raw)
                if (raw !== '' && !Number.isNaN(parsed)) {
                  const clamped = Math.min(10, Math.max(1, parsed))
                  setForm((prev) => ({
                    ...prev,
                    operation: { ...prev.operation, maxAutoPostsPerDay: clamped },
                  }))
                }
              }}
              onBlur={() => {
                const clamped = Math.min(10, Math.max(1, Number(maxAutoPostsPerDayInput) || 1))
                setMaxAutoPostsPerDayInput(String(clamped))
                setForm((prev) => ({
                  ...prev,
                  operation: { ...prev.operation, maxAutoPostsPerDay: clamped },
                }))
              }}
              className="w-24 rounded-lg border border-line bg-card px-3 py-2 text-sm text-ink"
            />
          </div>
        )}
        <div className="rounded-xl border border-line p-3">
          <p className="text-sm font-semibold text-ink">Gasto com IA</p>
          <p className="text-xs text-muted">
            O controle de gasto agora é por créditos mensais do plano, não mais um teto configurado por marca.
            Veja seu saldo em{' '}
            <Link href="/dashboard/billing" className="font-medium text-accent hover:underline">
              Assinatura
            </Link>{' '}
            e o histórico real em{' '}
            <Link href="/dashboard/ai-usage" className="font-medium text-accent hover:underline">
              Meus Gastos de IA
            </Link>
            .
          </p>
        </div>
        <TopicChecklist
          label="Tópicos com publicação automática liberada"
          helperText="Marque o que faz sentido a IA publicar sozinha, sem sua revisão."
          options={AUTO_PUBLISH_TOPIC_OPTIONS}
          customPlaceholder="Ex: lançamento de produto"
          values={form.operation.autoPublishTopics}
          onChange={(autoPublishTopics) =>
            setForm((prev) => ({ ...prev, operation: { ...prev.operation, autoPublishTopics } }))
          }
        />
        <TopicChecklist
          label="Tópicos bloqueados"
          helperText="Marque o que a IA nunca deve publicar — nem como rascunho."
          options={BLOCKED_TOPIC_OPTIONS}
          customPlaceholder="Ex: política"
          values={form.operation.blockedTopics}
          onChange={(blockedTopics) =>
            setForm((prev) => ({ ...prev, operation: { ...prev.operation, blockedTopics } }))
          }
        />
        {form.operation.autonomyLevel !== 'manual' && (
          <StylePreferenceRanking
            values={form.operation.stylePreferences}
            primaryColor={form.visual.primaryColor}
            onChange={(stylePreferences) =>
              setForm((prev) => ({ ...prev, operation: { ...prev.operation, stylePreferences } }))
            }
          />
        )}
        {form.operation.autonomyLevel !== 'manual' && <AutonomyTickHistory />}
      </section>

      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {planLimitError && <PlanLimitPaywall error={planLimitError} />}
      {saved && (
        <p className="rounded-lg bg-green-50 px-4 py-3 text-sm text-green-800">Marca salva com sucesso.</p>
      )}

      <div className="sticky bottom-4 flex justify-end">
        <button
          onClick={handleSave}
          disabled={saving || !form.business.name.trim()}
          className="rounded-xl bg-accent px-6 py-3 text-sm font-semibold text-accent-ink shadow-lg hover:opacity-90 disabled:opacity-40"
        >
          {saving ? 'Salvando…' : 'Salvar marca'}
        </button>
      </div>
    </div>
  )
}
