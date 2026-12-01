const START_HERE_TITLES = [
  'Public Service Announcement',
  'Empire State of Mind',
  '99 Problems',
  'Dirt Off Your Shoulder',
  'Izzo (H.O.V.A.)',
  'Hard Knock Life (Ghetto Anthem)',
  'Big Pimpin’',
  'I Just Wanna Love U (Give It 2 Me)',
  'Can I Get A…',
  'Run This Town',
  'U Don’t Know',
  'Encore',
]

export const TIMING_OPTIONS = [
  { id: 'snippet', label: 'Snippet', seconds: 20 },
  { id: 'short', label: 'Short segment', seconds: 40 },
  { id: 'extended', label: 'Extended segment', seconds: 75 },
  { id: 'mix', label: 'Mix', seconds: 90 },
  { id: 'custom', label: 'Custom', seconds: null },
]

function searchKey(value) {
  return value.normalize('NFKD').toLocaleLowerCase().replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]/gu, '')
}

function catalogTitle(value) {
  return value.normalize('NFKC').replace(/[’‘]/g, "'")
}

function startHere(collection) {
  const songs = collection.filter(({ kind }) => kind === 'song')
  const used = new Set()
  return START_HERE_TITLES.flatMap((title) => {
    const key = catalogTitle(title)
    const exact = songs.filter((song) => catalogTitle(song.title) === key)
    const matches = exact.length ? exact : songs.filter((song) =>
      song.alternateTitles?.some((alias) => catalogTitle(alias) === key),
    )
    if (matches.length !== 1 || used.has(matches[0].title)) return []
    used.add(matches[0].title)
    return matches
  })
}

export function browseCollection(collection, tab, query) {
  const alphabetically = (a, b) => a.title.localeCompare(b.title, 'en', { sensitivity: 'base' })
  if (query.trim()) {
    const key = searchKey(query)
    return key ? collection.filter((item) =>
      [item.title, item.chartTitle ?? '', ...(item.alternateTitles ?? [])].some((title) => searchKey(title).includes(key)),
    ).sort(alphabetically) : []
  }
  if (tab === 'start') return startHere(collection)
  if (tab === 'chart') {
    return collection.filter((item) => item.kind === 'song' && Number.isInteger(item.chartPeak))
      .sort((a, b) => a.chartPeak - b.chartPeak || alphabetically(a, b))
  }
  return collection.filter((item) => item.kind === (tab === 'mix' ? 'mix' : 'song')).sort(alphabetically)
}

export function wholeNumber(value, minimum = 1) {
  const input = value.trim()
  const number = Number(input)
  return /^\d+$/.test(input) && Number.isSafeInteger(number) && number >= minimum ? number : null
}

export function durationSeconds({ preset, custom }) {
  return preset === 'custom'
    ? wholeNumber(custom)
    : TIMING_OPTIONS.find((option) => option.id === preset)?.seconds ?? null
}

export function planningBudget(timings, targetMinutes, transitionSeconds) {
  const target = wholeNumber(targetMinutes) * 60
  const transitions = wholeNumber(transitionSeconds, 0)
  const seconds = timings.map(durationSeconds)
  if (!target || !Number.isSafeInteger(target) || transitions === null || seconds.includes(null)) return null
  const segments = seconds.reduce((sum, duration) => sum + duration, 0)
  const total = segments + transitions
  return Number.isSafeInteger(total) ? { segments, transitions, total, remaining: target - total } : null
}
