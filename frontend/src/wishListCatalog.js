export const GUEST_OPTIONS = [
  { id: 'beyonce', name: 'Beyoncé' },
  { id: 'rihanna', name: 'Rihanna' },
  { id: 'alicia-keys', name: 'Alicia Keys' },
  { id: 'kanye-west', name: 'Kanye West' },
  { id: 'pharrell-williams', name: 'Pharrell Williams' },
  { id: 'justin-timberlake', name: 'Justin Timberlake' },
  { id: 'someone-else', name: 'Someone else' },
  { id: 'solo', name: 'Solo show—no guests' },
]

// The existing sanitized canonical label is the identity, independent of list order and scores.
export function catalogId({ kind, title }) {
  if (!['song', 'mix'].includes(kind) || typeof title !== 'string' || !title.trim()) {
    throw new Error('Invalid catalog entry.')
  }
  return kind + ':' + title.normalize('NFC')
}
