---
name: _local-edr-policy-080-convite-por-marca-e-seletor-de-estrategia
description: O convite (CTA) da estratégia 'cases' passa a ser configurado por marca em BrandProfile.operation.contentCta, e a tela da marca ganha o seletor Notícias/Casos; sem convite configurado, a copy não afirma gratuidade nem cita preço. Use ao mexer em GeminiCopyGenerator.buildPrompt, no cadastro da marca ou ao criar novas estratégias de conteúdo.
apply-to: packages/domain — BrandProfile, CopyGeneratorPort; apps/generator — GeminiCopyGenerator, GenerateContentUseCase, normalização; apps/api — brand-profile.routes, normalização; apps/web — tela da marca
valid-from: 2026-12-28
---

# _local-edr-policy-080: Convite por marca e seletor de estratégia

## Context and Problem Statement

A Etapa 1 (_local-edr-policy-079) fixou "simular grátis no link da bio" no prompt da
estratégia 'cases', para qualquer marca. O que é grátis varia por marca: no EAI?, o
resultado em % é grátis e o laudo completo é pago. Também não havia tela para escolher
a estratégia. Como cada marca define o convite sem que a copy prometa o que o produto
não entrega?

## Decision Outcome

**O convite é texto da marca, em `operation.contentCta`. Sem convite configurado, a copy
usa um convite neutro e não afirma gratuidade nem cita preço.**

### Details

- Campo opcional, até 160 caracteres (validado na API). Ausente ou inválido lê `''`.
- Só vale para `'cases'`; a estratégia `'news'` ignora o campo.
- O prompt instrui a manter o que o convite oferece, sem acrescentar preço, gratuidade
  ou garantia.
- A tela da marca mostra Notícias/Casos em "Operação"; o campo de convite aparece só em
  Casos. Trocar de estratégia não apaga o convite já escrito.
- Substitui, da policy 079, o convite fixo no prompt e a ausência de tela.

## What this does not solve

O modelo recebe a instrução, mas o texto gerado não é conferido automaticamente contra o
convite: a revisão do post continua necessária. O site do produto precisa mostrar a mesma
oferta que o convite anuncia.

## References

- [_local-edr-policy-079-estrategias-de-conteudo-por-marca-etapa1](079-estrategias-de-conteudo-por-marca-etapa1.md) - Etapa 1, que esta policy complementa
