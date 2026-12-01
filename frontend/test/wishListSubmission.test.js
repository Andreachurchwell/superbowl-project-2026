import assert from 'node:assert/strict'
import test from 'node:test'
import { webcrypto } from 'node:crypto'
import { Buffer } from 'node:buffer'
import { catalogId } from '../src/wishListCatalog.js'
import { buildWishListPayload, submitWishList, toggleGuest, wishListEndpoint } from '../src/wishListSubmission.js'

const song = { id: catalogId({ kind: 'song', title: 'Never Change' }) }
const mix = { id: catalogId({ kind: 'mix', title: 'A / B' }) }
const valid = {
  selected: [song, mix], nickname: ' ',
  guests: ['rihanna', 'beyonce'],
}

test('community submission requests sharing and preserves order and catalog IDs without timing fields', () => {
  assert.equal(catalogId({ kind: 'song', title: 'Cafe\u0301' }), 'song:Café')
  assert.deepEqual(buildWishListPayload(valid), {
    items: [
      { catalog_id: 'song:Never Change' },
      { catalog_id: 'mix:A / B' },
    ],
    nickname: null,
    guest_ids: ['beyonce', 'rihanna'],
    share_publicly: true,
  })
  const reordered = buildWishListPayload({ ...valid, selected: [mix, song] })
  assert.deepEqual(reordered.items.map(({ catalog_id }) => catalog_id), ['mix:A / B', 'song:Never Change'])
  assert.equal(reordered.share_publicly, true)
})

test('invalid counts, catalog IDs, and nickname values block submission', () => {
  const oversized = Array.from({ length: 31 }, (_, index) => ({ id: 'song:Track ' + index }))
  assert.throws(() => buildWishListPayload({ ...valid, selected: [] }), {
    message: 'Add at least one song or mix before submitting.',
  })
  assert.throws(() => buildWishListPayload({ ...valid, selected: oversized }), /at most 30/)
  assert.equal(buildWishListPayload({ ...valid, selected: oversized.slice(1) }).items.length, 30)
  for (const overrides of [
    { selected: [song, song] }, { selected: [{ id: 'guest:someone-else' }] },
    { nickname: 'a'.repeat(31) },
  ]) assert.throws(() => buildWishListPayload({ ...valid, ...overrides }))
})

test('guest choices cap at three and solo stays exclusive', () => {
  assert.deepEqual(toggleGuest(['beyonce', 'rihanna'], 'solo'), ['solo'])
  assert.deepEqual(toggleGuest(['solo'], 'someone-else'), ['someone-else'])
  assert.deepEqual(toggleGuest(['solo'], 'solo'), [])
  const three = ['beyonce', 'rihanna', 'kanye-west']
  assert.deepEqual(toggleGuest(three, 'someone-else'), three)
  assert.deepEqual(toggleGuest(three, 'rihanna'), ['beyonce', 'kanye-west'])
  for (const guests of [['solo', 'rihanna'], ['solo', 'solo'], ['invalid'], [...three, 'someone-else']]) {
    assert.throws(() => buildWishListPayload({ ...valid, guests }))
  }
})

test('retry reuses the persisted token and only a write receipt confirms success', async () => {
  const saved = new Map()
  const requests = []
  const endpoint = wishListEndpoint('https://example.supabase.co', 'sb_publishable_example')
  assert.equal(endpoint, 'https://example.supabase.co/rest/v1/rpc/submit_halftime_wishlist_v2')
  assert.equal(wishListEndpoint('https://example.supabase.co', 'sb_secret_example'), null)
  assert.equal(wishListEndpoint('', ''), null)
  const input = {
    endpoint, key: 'sb_publishable_example', payload: buildWishListPayload(valid), crypto: webcrypto,
    storage: { getItem: (name) => saved.get(name), setItem: (name, value) => saved.set(name, value) },
    fetcher: async (url, options) => {
      assert.equal(url, endpoint)
      assert.equal(options.headers.apikey, 'sb_publishable_example')
      requests.push(JSON.parse(options.body))
      if (requests.length === 1) throw new Error('Connection interrupted')
      return { ok: true, json: async () => requests.length === 2 ? {} : { accepted: true } }
    },
  }
  const fingerprint = await webcrypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([endpoint, input.payload])))
  const legacyKey = 'halftime-wishlist:' + Buffer.from(fingerprint).toString('hex')
  const legacyToken = webcrypto.randomUUID()
  saved.set(legacyKey, legacyToken)
  const privatePayload = { ...input.payload, share_publicly: false }
  const privateFingerprint = await webcrypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([endpoint, privatePayload])))
  const privateKey = 'halftime-wishlist:v2:' + Buffer.from(privateFingerprint).toString('hex')
  const privateToken = webcrypto.randomUUID()
  saved.set(privateKey, privateToken)
  await assert.rejects(submitWishList(input), /couldn’t confirm/)
  await assert.rejects(submitWishList(input), /couldn’t confirm/)
  await submitWishList(input)
  assert.equal(requests[0].p_payload.share_publicly, true)
  assert.deepEqual(requests[0], requests[1])
  assert.deepEqual(requests[1], requests[2])
  await submitWishList({ ...input, payload: { ...input.payload, nickname: 'A new list' } })
  assert.notEqual(requests[3].p_token, requests[0].p_token)
  assert.notEqual(requests[0].p_token, legacyToken)
  assert.equal(saved.get(legacyKey), legacyToken)
  assert.equal(saved.get('halftime-wishlist:v2:' + Buffer.from(fingerprint).toString('hex')), requests[0].p_token)
  assert.notEqual(requests[0].p_token, privateToken)
  assert.equal(saved.get(privateKey), privateToken)
  assert.equal(saved.size, 4)
})
