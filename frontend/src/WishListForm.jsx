import { useRef, useState } from 'react'
import { GUEST_OPTIONS } from './wishListCatalog.js'
import { buildWishListPayload, submitWishList, toggleGuest, wishListEndpoint } from './wishListSubmission.js'

const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
const endpoint = wishListEndpoint(import.meta.env.VITE_SUPABASE_URL, publishableKey)

export default function WishListForm({ selected, sanitizeText }) {
  const [nickname, setNickname] = useState('')
  const [guests, setGuests] = useState([])
  const [status, setStatus] = useState(null)
  const submitting = useRef(false)
  const pending = status?.type === 'pending'

  async function submit(event) {
    event.preventDefault()
    if (submitting.current || !endpoint) return
    submitting.current = true
    try {
      const payload = buildWishListPayload({ selected, nickname, guests })
      setStatus({ type: 'pending', text: 'Submitting your wish list…' })
      await submitWishList({
        endpoint, key: publishableKey, payload, storage: window.localStorage,
        crypto: window.crypto, fetcher: window.fetch.bind(window),
      })
      setStatus({ type: 'success', text: 'Your wish list was saved.' })
    } catch (error) {
      setStatus({ type: 'error', text: error.message })
    } finally {
      submitting.current = false
    }
  }

  return (
    <form className="halftime-wishlist" onSubmit={submit} noValidate aria-labelledby="wishlist-heading">
      <h3 id="wishlist-heading">Submit a wish list</h3>
      <fieldset disabled={pending}>
        <label className="halftime-wishlist-field">
          <span>Nickname (optional)</span>
          <input
            id="wishlist-nickname"
            type="text"
            maxLength={30}
            autoComplete="off"
            value={nickname}
            onChange={(event) => setNickname([...sanitizeText(event.target.value)].slice(0, 30).join(''))}
          />
        </label>
        <fieldset className="halftime-wishlist-guests">
          <legend>Guest picks (optional, up to three)</legend>
          {GUEST_OPTIONS.map(({ id, name }) => (
            <label className="halftime-wishlist-choice" key={id}>
              <input
                type="checkbox"
                checked={guests.includes(id)}
                disabled={id !== 'solo' && guests.length === 3 && !guests.includes(id)}
                onChange={() => setGuests((current) => toggleGuest(current, id))}
              />
              {name}
            </label>
          ))}
        </fieldset>
        <p id="wishlist-sharing-note" className="halftime-set-help">
          Your nickname and picks may appear publicly after approval. Leave your nickname blank to appear as Anonymous.
        </p>
        <button type="submit" className="halftime-set-control" aria-describedby="wishlist-sharing-note" disabled={!endpoint || pending}>
          Submit to community
        </button>
      </fieldset>
      {!endpoint && <p className="halftime-set-help">Wish list submissions are unavailable. You can still use the set builder.</p>}
      <p className={status?.type === 'error' ? 'halftime-set-error' : 'halftime-set-help'}
        role={status?.type === 'error' ? 'alert' : 'status'}>{status?.text}</p>
    </form>
  )
}
