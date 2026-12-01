import assert from 'node:assert/strict'
import test from 'node:test'
import { addWishListItem, browseCollection, MAX_WISH_LIST_ITEMS } from '../src/halftimeSetModel.js'

test('Start here resolves catalog songs in curated order using only exact titles or unique catalog aliases', () => {
  const encoreMix = { title: 'Numb / Encore', kind: 'mix', alternateTitles: ['Encore'] }
  const bigPimpin = { title: "Big Pimpin'", kind: 'song' }
  const canIGetA = { title: 'Can I Get A...', kind: 'song' }
  const izzo = { title: 'Izzo', kind: 'song', alternateTitles: ['Izzo (H.O.V.A.)'] }
  const earlier = { title: 'Public Service Announcement', kind: 'song' }
  const items = [encoreMix, canIGetA, bigPimpin, earlier, izzo]
  assert.deepEqual(browseCollection(items, 'start', ''), [earlier, izzo, bigPimpin, canIGetA])
  assert.deepEqual(browseCollection(items, 'start', 'numb encore'), [encoreMix])
  assert.deepEqual(browseCollection(items, 'start', ''), [earlier, izzo, bigPimpin, canIGetA])
  const ambiguous = { title: 'Izzo alternate version', kind: 'song', alternateTitles: ['Izzo (H.O.V.A.)'] }
  assert.deepEqual(browseCollection([...items, ambiguous], 'start', ''), [earlier, bigPimpin, canIGetA])
})

test('chart browsing keeps only confirmed songs and sorts tied peaks alphabetically', () => {
  const items = [
    { title: 'Run This Town', kind: 'song', chartPeak: 2 },
    { title: 'Umbrella', kind: 'song', chartPeak: 1 },
    { title: 'Déjà Vu', kind: 'song', chartPeak: 1 },
    { title: 'Never Change', kind: 'song', chartPeak: null },
    { title: 'N**** in Paris / Big Pimpin’', kind: 'mix' },
  ]
  assert.deepEqual(browseCollection(items, 'chart', '').map(({ title }) => title), ['Déjà Vu', 'Umbrella', 'Run This Town'])
  assert.deepEqual(browseCollection(items, 'song', '').map(({ title }) => title), ['Déjà Vu', 'Never Change', 'Run This Town', 'Umbrella'])
  assert.equal(browseCollection(items, 'chart', ' NEVER change ')[0].title, 'Never Change')
  assert.equal(browseCollection(items, 'mix', 'deja-vu')[0].title, 'Déjà Vu')
  assert.equal(browseCollection(items, 'chart', "big pimpin'")[0].kind, 'mix')
})

test('search recognizes alternate labels and returns recorded mixes by their full title', () => {
  const items = [
    { title: 'Izzo (H.O.V.A.)', alternateTitles: ['Izzo'], kind: 'song' },
    { title: 'Public Service Announcement', chartTitle: 'Public Service Announcement (Interlude)', kind: 'song' },
    { title: 'Excuse Me Miss / La-La-La', kind: 'mix' },
  ]
  assert.equal(browseCollection(items, 'mix', 'IZZO HOVA')[0].kind, 'song')
  assert.equal(browseCollection(items, 'chart', 'interlude')[0].title, items[1].title)
  assert.equal(browseCollection(items, 'song', 'la la la')[0].title, items[2].title)
  assert.deepEqual(browseCollection(items, 'song', '!?'), [])
})

test('Add immediately appends songs and mixes in order and blocks duplicates and overflow', () => {
  const title = 'Never Change'
  const song = { title, kind: 'song' }
  const mix = { title: 'A / B', kind: 'mix' }
  const first = addWishListItem([], song)
  assert.deepEqual(first, [{ id: 'song:Never Change', title }])
  const both = addWishListItem(first, mix)
  assert.deepEqual(both.map(({ id }) => id), ['song:Never Change', 'mix:A / B'])
  assert.equal(addWishListItem(both, { ...song }), both)
  const full = Array.from({ length: MAX_WISH_LIST_ITEMS }, (_, i) => ({ id: 'song:' + i }))
  assert.equal(addWishListItem(full, song), full)
})
