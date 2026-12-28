// Janelas preferidas de publicação (horário de Brasília, assumido em toda a base —
// _local-edr-policy-041): almoço (12h) e noite (19h-21h), quando a audiência está
// acordada e no celular. Etapa 1 de estratégias por marca: substitui a janela comercial
// antiga (9h-21h espaçado, 1x/dia às 9h), que colocava post em horário de baixo alcance.
// A lista é de preferência: os primeiros N horários são usados, ordenados. Com mais
// posts/dia do que as janelas comportam, os horários extras preenchem a tarde (13h-18h)
// em vez de cair de madrugada ou de manhã cedo.
const PREFERRED_SLOT_HOURS = [12, 19, 20, 21, 13, 18, 14, 17, 15, 16]

// Horários (em decimal, ex: 15.5 = 15h30) de publicação de um dia com `postsPerDay`
// posts — usado tanto pra distribuir os itens de uma campanha ao longo dos dias quanto
// pra decidir, no tick de autonomia, se já é hora do próximo post automático do dia.
// 1x/dia cai às 12h; 2x/dia, 12h e 19h; 3x/dia, 12h, 19h e 20h.
export function computeDailySlotHours(postsPerDay: number): number[] {
  const count = Math.max(1, Math.min(postsPerDay, PREFERRED_SLOT_HOURS.length))
  return PREFERRED_SLOT_HOURS.slice(0, count).sort((a, b) => a - b)
}
