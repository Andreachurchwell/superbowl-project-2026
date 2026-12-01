export function carouselTarget(active, direction, count, hasNext, hasPrevious) {
  const next = active + direction
  if (next >= 0 && next < count) return next
  if (direction === 1 && hasNext) return 'next-page'
  if (direction === -1 && hasPrevious) return 'previous-page'
  return null
}

export const FAVORITE_GROUPS = [
  { key: 'songs', label: 'Individual songs', empty: 'No individual songs selected.' },
  { key: 'mixes', label: 'Recorded mixes', empty: 'No recorded mixes selected.' },
  { key: 'guests', label: 'Guest choices', empty: 'No guests selected.' },
]

export function moderationActions(queue) {
  if (queue === 'pending') return ['approve', 'reject']
  if (queue === 'approved') return ['hide', 'reject']
  return []
}
