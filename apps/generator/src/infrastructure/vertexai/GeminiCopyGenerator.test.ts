import { describe, it, expect, vi, beforeEach } from 'vitest'
import { Platform } from '@socialshelf/domain'
import type { AiUsageRecorderPort, ArtifactPlan, ContentInputs } from '@socialshelf/domain'

const generateContent = vi.fn()

vi.mock('@google/genai', () => ({
  GoogleGenAI: vi.fn().mockImplementation(() => ({
    models: { generateContent },
  })),
}))

import { GeminiCopyGenerator } from './GeminiCopyGenerator.js'

function respondWith(payload: unknown) {
  generateContent.mockResolvedValueOnce({ text: JSON.stringify(payload) })
}

function makeInputs(overrides: Partial<ContentInputs> = {}): ContentInputs {
  return {
    userId: 'user-1',
    brandId: 'brand-1',
    description: 'Post de exemplo',
    images: [],
    targetPlatforms: [Platform.LINKEDIN],
    artifactPlan: { mode: 'fixed', count: 1 } as ArtifactPlan,
    pautaContext: null,
    brandBusiness: null,
    brandVoice: null,
    includeBodyText: false,
    ...overrides,
  }
}

function makeValidPayload(overrides: Record<string, unknown> = {}) {
  return {
    copies: { [Platform.LINKEDIN]: { text: 'Legenda pronta', charCount: 14 } },
    cta: 'Saiba mais',
    headlines: ['Título'],
    visualBriefs: ['A cozy scene'],
    ...overrides,
  }
}

function makeUsageRecorder(): AiUsageRecorderPort {
  return { record: vi.fn() }
}

describe('GeminiCopyGenerator', () => {
  beforeEach(() => {
    generateContent.mockReset()
  })

  it('parses a well-formed copy from the model response', async () => {
    respondWith(makeValidPayload())

    const result = await new GeminiCopyGenerator('p', 'global', 'gemini-2.5-flash', makeUsageRecorder()).generateCopy(
      makeInputs(),
    )

    expect(result.copies[Platform.LINKEDIN]).toEqual({ text: 'Legenda pronta', charCount: 14 })
    expect(result.cta).toBe('Saiba mais')
  })

  it('joins a platform text that comes back as an array of paragraphs instead of a single string', async () => {
    respondWith(
      makeValidPayload({
        copies: { [Platform.LINKEDIN]: { text: ['Primeiro parágrafo.', 'Segundo parágrafo.'], charCount: 999 } },
      }),
    )

    const result = await new GeminiCopyGenerator('p', 'global', 'gemini-2.5-flash', makeUsageRecorder()).generateCopy(
      makeInputs(),
    )

    const linkedinCopy = result.copies[Platform.LINKEDIN]!
    expect(linkedinCopy.text).toBe('Primeiro parágrafo.\n\nSegundo parágrafo.')
    // charCount é sempre recalculado a partir do texto final, nunca herdado do modelo (que
    // mandou 999 para um texto de bem menos que isso).
    expect(linkedinCopy.charCount).toBe(linkedinCopy.text.length)
  })

  it('throws when a platform text is neither a string nor an array of strings', async () => {
    respondWith(makeValidPayload({ copies: { [Platform.LINKEDIN]: { text: 42, charCount: 2 } } }))

    await expect(
      new GeminiCopyGenerator('p', 'global', 'gemini-2.5-flash', makeUsageRecorder()).generateCopy(makeInputs()),
    ).rejects.toThrow('malformed copy generation payload')
  })

  function lastPrompt(): string {
    const call = generateContent.mock.calls.at(-1)![0] as { contents: string }
    return call.contents
  }

  it('defaults to the news strategy: concrete hook and single CTA, no case format forced', async () => {
    respondWith(makeValidPayload({ headlines: ['A', 'B', 'C'], visualBriefs: ['a', 'b', 'c'] }))

    await new GeminiCopyGenerator('p', 'global', 'gemini-2.5-flash', makeUsageRecorder()).generateCopy(
      makeInputs({ artifactPlan: { mode: 'fixed', count: 3 } }),
    )

    const prompt = lastPrompt()
    expect(prompt).toContain('Estratégia da marca: NOTÍCIAS/pauta (padrão)')
    expect(prompt).not.toContain('Você tem razão?')
    // Regras universais valem também pra marca de notícia.
    expect(prompt).toContain('PROIBIDAS aberturas genéricas')
    expect(prompt).toContain('CTA principal ÚNICO')
    // "arraste para ver mais" não é mais o CTA principal do carrossel.
    expect(prompt).not.toContain('O CTA deve incentivar a navegação entre os slides')
  })

  it('uses the cases format only when the brand is configured with contentStrategy cases', async () => {
    respondWith(makeValidPayload({ headlines: ['A', 'B', 'C'], visualBriefs: ['a', 'b', 'c'] }))

    await new GeminiCopyGenerator('p', 'global', 'gemini-2.5-flash', makeUsageRecorder()).generateCopy(
      makeInputs({ artifactPlan: { mode: 'fixed', count: 3 }, contentStrategy: 'cases' }),
    )

    const prompt = lastPrompt()
    expect(prompt).toContain('Estratégia da marca: CASOS do cotidiano')
    expect(prompt).toContain('situação concreta em segunda pessoa')
    expect(prompt).toContain('Você tem razão?')
    expect(prompt).toContain('EXEMPLO ilustrativo')
    expect(prompt).toContain('link da bio')
    expect(prompt).not.toContain('O CTA deve incentivar a navegação entre os slides')
  })

  it('uses the CTA configured by the brand in the cases strategy', async () => {
    respondWith(makeValidPayload())

    await new GeminiCopyGenerator('p', 'global', 'gemini-2.5-flash', makeUsageRecorder()).generateCopy(
      makeInputs({ contentStrategy: 'cases', contentCta: ' Veja grátis o resultado em %. ' }),
    )

    expect(lastPrompt()).toContain('definido pela marca: "Veja grátis o resultado em %."')
  })

  it('never promises something free when the brand has no CTA configured', async () => {
    respondWith(makeValidPayload())

    await new GeminiCopyGenerator('p', 'global', 'gemini-2.5-flash', makeUsageRecorder()).generateCopy(
      makeInputs({ contentStrategy: 'cases' }),
    )

    expect(lastPrompt()).toContain('Não afirme que é grátis')
    expect(lastPrompt()).not.toContain('simular grátis')
  })

  it('ignores the configured CTA in the news strategy', async () => {
    respondWith(makeValidPayload())

    await new GeminiCopyGenerator('p', 'global', 'gemini-2.5-flash', makeUsageRecorder()).generateCopy(
      makeInputs({ contentStrategy: 'news', contentCta: 'Convite de casos' }),
    )

    expect(lastPrompt()).not.toContain('Convite de casos')
  })

  it('throws when the model response is missing required fields', async () => {
    respondWith({ cta: 'Saiba mais' })

    await expect(
      new GeminiCopyGenerator('p', 'global', 'gemini-2.5-flash', makeUsageRecorder()).generateCopy(makeInputs()),
    ).rejects.toThrow('malformed copy generation payload')
  })

  it('throws when the model returns invalid JSON', async () => {
    generateContent.mockResolvedValueOnce({ text: 'not json at all' })

    await expect(
      new GeminiCopyGenerator('p', 'global', 'gemini-2.5-flash', makeUsageRecorder()).generateCopy(makeInputs()),
    ).rejects.toThrow('invalid JSON for copy generation')
  })
})
