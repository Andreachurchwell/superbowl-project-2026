import { useState } from 'react'
import { communityApi } from './communityApi.js'
import { moderationActions } from './communityModel.js'
import { WishListContents } from './CommunityWishLists.jsx'
import { displayText } from './displayText.js'

const ACTION_LABELS = { approve: 'Approve', reject: 'Reject', hide: 'Hide' }
const ACTION_RECEIPTS = { approve: 'Wish list approved.', reject: 'Wish list rejected.', hide: 'Wish list hidden.' }

export default function WishListAdmin() {
  const [token, setToken] = useState(null)
  const [queue, setQueue] = useState('pending')
  const [page, setPage] = useState(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)

  async function signIn(event) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const { email, password } = Object.fromEntries(new FormData(form))
    form.reset()
    setBusy(true)
    setNotice(null)
    let session
    try {
      session = await communityApi.signIn(email, password)
      const firstPage = await communityApi.review('pending', null, session)
      setPage(firstPage)
      setQueue('pending')
      setToken(session)
    } catch (error) {
      if (session) {
        communityApi.signOut(session).catch(() => {})
      }
      setNotice({ error: true, text: session
        ? error.status === 403 ? 'This account is not configured as the owner.' : 'The moderation queue is unavailable. Check the migration and owner setup.'
        : 'Sign-in failed. Check your email and password, then try again.' })
    } finally {
      setBusy(false)
    }
  }

  async function signOut() {
    setToken(null)
    setPage(null)
    setBusy(true)
    setNotice(null)
    try {
      await communityApi.signOut(token)
      setNotice({ text: 'Signed out.' })
    } catch {
      setNotice({ error: true, text: 'Signed out in this tab. Supabase did not confirm sign-out.' })
    } finally {
      setBusy(false)
    }
  }

  function reviewError(error, fallback) {
    if (error.status === 401 || error.status === 403) {
      setToken(null)
      setPage(null)
      setNotice({ error: true, text: 'Owner access expired or changed. Sign in again to continue.' })
    } else {
      setNotice({ error: true, text: fallback })
    }
  }

  async function load(status, cursor = null) {
    setBusy(true)
    setQueue(status)
    setPage(null)
    setNotice(null)
    try {
      setPage(await communityApi.review(status, cursor, token))
    } catch (error) {
      reviewError(error, 'The queue couldn’t load. Use Refresh to try again.')
    } finally {
      setBusy(false)
    }
  }

  async function changeStatus(publicId, action) {
    setBusy(true)
    setNotice(null)
    try {
      await communityApi.moderate(publicId, action, token)
      setPage((current) => ({ ...current, entries: current.entries.filter((entry) => entry.public_id !== publicId) }))
      setNotice({ text: ACTION_RECEIPTS[action] })
    } catch (error) {
      reviewError(error, 'The action couldn’t be confirmed. Refresh the queue to check the current status.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="content-section community community-admin">
      <a className="text-link" href={import.meta.env.BASE_URL}>Back to The Halftime Blueprint</a>
      <h1>Wish list moderation</h1>
      {!communityApi ? (
        <p>Owner access is unavailable. Configure the Supabase project URL and publishable key to enable sign-in.</p>
      ) : token ? (
        <>
          <div className="community-controls" role="group" aria-label="Moderation queues">
            <button className="community-button" type="button" aria-pressed={queue === 'pending'} disabled={busy}
              onClick={() => load('pending')}>Pending public lists</button>
            <button className="community-button" type="button" aria-pressed={queue === 'approved'} disabled={busy}
              onClick={() => load('approved')}>Approved public lists</button>
            <button className="community-button" type="button" disabled={busy} onClick={() => load(queue)}>Refresh</button>
            <button className="community-button" type="button" disabled={busy} onClick={signOut}>Sign out</button>
          </div>
          {busy && <p role="status">{page ? 'Saving moderation action…' : 'Loading the queue…'}</p>}
          {page?.entries.length === 0 && <p>No {queue} submissions on this page.</p>}
          <div className="moderation-list">
            {page?.entries.map((entry) => (
              <article className="community-card" key={entry.public_id}>
                <h2>{displayText(entry.nickname)}</h2>
                <WishListContents entry={entry} displayText={displayText} />
                <div className="community-controls">
                  {moderationActions(queue).map((action) => (
                    <button className="community-button" type="button" key={action} disabled={busy}
                      aria-label={ACTION_LABELS[action] + ' wish list from ' + displayText(entry.nickname)}
                      onClick={() => changeStatus(entry.public_id, action)}>{ACTION_LABELS[action]}</button>
                  ))}
                </div>
              </article>
            ))}
          </div>
          {page?.next_cursor && <button className="community-button" type="button" disabled={busy}
            onClick={() => load(queue, page.next_cursor)}>Next page</button>}
        </>
      ) : (
        <form className="community-card moderation-login" onSubmit={signIn} aria-label="Owner sign-in">
          <label>Email<input name="email" type="email" autoComplete="username" required disabled={busy} /></label>
          <label>Password<input name="password" type="password" autoComplete="current-password" required disabled={busy} /></label>
          <button className="community-button" type="submit" disabled={busy}>
            {busy ? 'Please wait…' : 'Sign in'}
          </button>
        </form>
      )}
      {notice && <p role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
    </main>
  )
}
