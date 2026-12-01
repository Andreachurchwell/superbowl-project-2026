import assert from 'node:assert/strict'
import test from 'node:test'
import { createCommunityApi } from '../src/communityApi.js'
import { carouselTarget, FAVORITE_GROUPS, moderationActions } from '../src/communityModel.js'

function setup(responses) {
  const calls = []
  const api = createCommunityApi('https://example.supabase.co', 'sb_publishable_example', async (url, options) => {
    calls.push({ url, ...options, body: options.body ? JSON.parse(options.body) : undefined })
    const [status, data] = responses.shift()
    return { ok: status >= 200 && status < 300, status, json: async () => data }
  })
  return { calls, api }
}

test('carousel navigation uses items first, then page cursors at either boundary', () => {
  assert.equal(carouselTarget(0, -1, 3, true, false), null)
  assert.equal(carouselTarget(0, 1, 3, true, false), 1)
  assert.equal(carouselTarget(2, -1, 3, true, false), 1)
  assert.equal(carouselTarget(2, 1, 3, true, false), 'next-page')
  assert.equal(carouselTarget(2, 1, 3, false, true), null)
  assert.equal(carouselTarget(0, -1, 3, false, true), 'previous-page')
  assert.equal(carouselTarget(0, -1, 0, false, true), 'previous-page')
  assert.equal(carouselTarget(0, 1, 0, false, false), null)
})

test('public reads use bounded pages, support empty snapshots and never request persistent caching', async () => {
  const cursor = { at: '2026-12-01T00:00:00Z', id: 'test-public-id' }
  const first = { entries: [{ public_id: cursor.id }], next_cursor: cursor }
  const empty = { entries: [], next_cursor: null }
  const totals = { total: 0, songs: [], mixes: [], guests: [] }
  const { api, calls } = setup([[200, first], [200, empty], [200, totals], [503, {}]])
  assert.deepEqual(await api.list(), first)
  assert.deepEqual(await api.list(cursor), empty)
  const favorites = await api.favorites()
  assert.equal(favorites.total, 0)
  assert.deepEqual(FAVORITE_GROUPS.map(({ key }) => favorites[key]), [[], [], []])
  assert.equal(FAVORITE_GROUPS.find(({ key }) => key === 'guests').empty, 'No guests selected.')
  await assert.rejects(api.favorites(), { status: 503 })
  assert.deepEqual(calls[0].body, { p_limit: 6, p_before_at: null, p_before_id: null })
  assert.deepEqual(calls[1].body, { p_limit: 6, p_before_at: cursor.at, p_before_id: cursor.id })
  assert(calls[2].url.endsWith('/rpc/halftime_crowd_favorites'))
  assert(calls.every((call) => call.cache === 'no-store' && !call.headers.Authorization))
  assert.equal(createCommunityApi(undefined, undefined), null)
})

test('moderation only offers valid transitions, sends the Auth token, and requires a receipt', async () => {
  const token = 'local-test-session'
  const { api, calls } = setup([
    [200, { access_token: token }], [403, {}], [200, { entries: [], next_cursor: null }],
    [200, {}], [200, { updated: true }], [204],
  ])
  assert.deepEqual(moderationActions('pending'), ['approve', 'reject'])
  assert.deepEqual(moderationActions('approved'), ['hide', 'reject'])
  assert.deepEqual(moderationActions('hidden'), [])
  assert.equal(await api.signIn('owner@example.invalid', 'test-password'), token)
  assert(calls[0].url.endsWith('/auth/v1/token?grant_type=password'))
  await assert.rejects(api.review('pending', null, 'non-owner-test-session'), { status: 403 })
  assert.deepEqual(await api.review('approved', null, token), { entries: [], next_cursor: null })
  assert.equal(calls[2].headers.Authorization, 'Bearer ' + token)
  assert.equal(calls[2].body.p_status, 'approved')
  await assert.rejects(api.moderate('test-public-id', 'hide', token), /receipt/)
  await api.moderate('test-public-id', 'hide', token)
  assert.deepEqual(calls[4].body, { p_public_id: 'test-public-id', p_action: 'hide' })
  await api.signOut(token)
  assert(calls[5].url.endsWith('/auth/v1/logout?scope=local'))
})
