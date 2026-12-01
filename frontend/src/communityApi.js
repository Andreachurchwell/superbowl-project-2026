import { wishListEndpoint } from './wishListSubmission.js'

export function createCommunityApi(url, key, fetcher = globalThis.fetch) {
  const endpoint = wishListEndpoint(url, key)
  if (!endpoint) return null
  const origin = new URL(endpoint).origin

  async function request(path, body, { token, signal } = {}) {
    const response = await fetcher(origin + path, {
      method: 'POST',
      headers: {
        apikey: key, 'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000),
    })
    if (!response.ok) {
      const error = new Error('Supabase could not complete the request.')
      error.status = response.status
      throw error
    }
    return response.status === 204 ? null : response.json()
  }

  function rpc(name, body, options) {
    return request('/rest/v1/rpc/' + name, body, options)
  }

  return {
    list(cursor, signal) {
      return rpc('list_halftime_community', pageInput(cursor), { signal })
    },
    favorites(signal) {
      return rpc('halftime_crowd_favorites', {}, { signal })
    },
    async signIn(email, password) {
      const session = await request('/auth/v1/token?grant_type=password', { email, password })
      if (!session?.access_token) throw new Error('No session returned.')
      return session.access_token
    },
    signOut(token) {
      return request('/auth/v1/logout?scope=local', undefined, { token })
    },
    review(status, cursor, token) {
      return rpc('list_halftime_moderation', { p_status: status, ...pageInput(cursor) }, { token })
    },
    async moderate(publicId, action, token) {
      const receipt = await rpc('moderate_halftime_wishlist', { p_public_id: publicId, p_action: action }, { token })
      if (receipt?.updated !== true) throw new Error('No moderation receipt returned.')
    },
  }
}

function pageInput(cursor) {
  return { p_limit: 6, p_before_at: cursor?.at ?? null, p_before_id: cursor?.id ?? null }
}

export const communityApi = createCommunityApi(
  import.meta.env?.VITE_SUPABASE_URL, import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY,
)
