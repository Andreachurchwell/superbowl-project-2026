import { catalogId } from './wishListCatalog.js'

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

export const MAX_WISH_LIST_ITEMS = 30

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

export function addWishListItem(selected, item) {
  const id = catalogId(item)
  if (selected.length >= MAX_WISH_LIST_ITEMS || selected.some((entry) => entry.id === id)) return selected
  return [...selected, { id, title: item.title }]
}
