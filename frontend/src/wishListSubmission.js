import { MAX_WISH_LIST_ITEMS } from './halftimeSetModel.js'
import { GUEST_OPTIONS } from './wishListCatalog.js'

const SOLO = 'solo'
const MAX_GUESTS = 3

export function toggleGuest(current, id) {
  if (current.includes(id)) return current.filter((guest) => guest !== id)
  if (id === SOLO) return [SOLO]
  const guests = current.filter((guest) => guest !== SOLO)
  return guests.length < MAX_GUESTS ? [...guests, id] : current
}

export function buildWishListPayload({ selected, nickname = '', guests = [], sharePublicly = false }) {
  if (!selected.length) throw new Error('Add at least one song or mix before submitting.')
  if (selected.length > MAX_WISH_LIST_ITEMS) {
    throw new Error('Choose at most ' + MAX_WISH_LIST_ITEMS + ' songs or mixes before submitting.')
  }
  const items = selected.map(({ id }) => {
    if (!/^(?:song|mix):.+/u.test(id ?? '')) throw new Error('A selected song or mix is outside the catalog.')
    return { catalog_id: id }
  })
  if (new Set(items.map((item) => item.catalog_id)).size !== items.length) {
    throw new Error('Choose each song or mix only once.')
  }
  if (guests.length > MAX_GUESTS || new Set(guests).size !== guests.length ||
      guests.some((id) => !GUEST_OPTIONS.some((guest) => guest.id === id)) ||
      (guests.includes(SOLO) && guests.length !== 1)) {
    throw new Error('Choose up to three guests, or select Solo show by itself.')
  }
  if ([...nickname].length > 30) throw new Error('Use a nickname of at most 30 characters.')
  const trimmedName = nickname.trim()
  return {
    items,
    nickname: trimmedName || null,
    guest_ids: GUEST_OPTIONS.filter(({ id }) => guests.includes(id)).map(({ id }) => id),
    share_publicly: Boolean(sharePublicly),
  }
}

export function wishListEndpoint(url, key) {
  if (!url || !key?.startsWith('sb_publishable_')) return null
  try {
    const project = new URL(url)
    if (project.protocol !== 'https:' || project.username || project.password ||
        project.pathname !== '/' || project.search || project.hash) return null
    return new URL('/rest/v1/rpc/submit_halftime_wishlist_v2', project).href
  } catch {
    return null
  }
}

export async function submitWishList({ endpoint, key, payload, storage, crypto, fetcher }) {
  let token
  try {
    const bytes = new TextEncoder().encode(JSON.stringify([endpoint, payload]))
    const digest = await crypto.subtle.digest('SHA-256', bytes)
    const fingerprint = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
    const storageKey = 'halftime-wishlist:v2:' + fingerprint
    token = storage.getItem(storageKey)
    if (!token) {
      token = crypto.randomUUID()
      storage.setItem(storageKey, token)
    }
  } catch {
    throw new Error('This browser could not save a retry token. Enable site storage and try again.')
  }

  try {
    const response = await fetcher(endpoint, {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_token: token, p_payload: payload }),
      signal: AbortSignal.timeout(15000),
    })
    if (response.ok && (await response.json())?.accepted === true) return
  } catch {
    // A failed or interrupted response can follow a successful write.
  }
  throw new Error('We couldn’t confirm your submission. Try again with the same wish list.')
}
