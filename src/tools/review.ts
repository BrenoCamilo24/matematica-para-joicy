export type Flash = { id: string; difficulty: string }
export type Review = { cardId: string; remembered: boolean; at: number }
export function studyOrder(cards: Flash[], reviews: Review[], prioritize: boolean): string[] {
  const recent = new Map<string, Review>()
  for (const r of reviews)
    if (!recent.has(r.cardId) || recent.get(r.cardId)!.at < r.at) recent.set(r.cardId, r)
  function score(card: Flash) {
    const last = recent.get(card.id)
    return (
      (last && !last.remembered ? 10 : 0) +
      (card.difficulty === 'Difícil' ? 3 : card.difficulty === 'Média' ? 2 : 1)
    )
  }
  return cards
    .slice()
    .sort((a, b) =>
      prioritize ? score(b) - score(a) || (recent.get(a.id)?.at || 0) - (recent.get(b.id)?.at || 0) : 0,
    )
    .map((c) => c.id)
}
