import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { communityApi } from './communityApi.js'
import { carouselTarget, FAVORITE_GROUPS } from './communityModel.js'
import './CommunityWishLists.css'

export function WishListContents({ entry, displayText }) {
  return (
    <>
      <ol className="community-items">
        {entry.items.map(({ title, kind }, index) => (
          <li key={index}>{displayText(title)} <small>{kind === 'mix' ? 'Recorded mix' : 'Song'}</small></li>
        ))}
      </ol>
      <p className="community-guests">
        <strong>Guest picks</strong>{' '}
        {entry.guests.length ? entry.guests.map(displayText).join(', ') : 'None selected'}
      </p>
    </>
  )
}

function FavoriteOptions({ options }) {
  return (
    <ul className="favorite-options">
      {options.map(({ label, count, percentage }, index) => (
        <li key={index}>
          <span>{label}</span>
          <span>{count} <small>({percentage}%)</small></span>
        </li>
      ))}
    </ul>
  )
}

function CrowdFavorites({ result, displayText }) {
  return (
    <section aria-labelledby="crowd-favorites-heading">
      <h3 id="crowd-favorites-heading">Crowd favorites</h3>
      <p className="community-note">Only approved public wish lists count. Percentages can add up to more than 100% because each list can include multiple choices.</p>
      {result.state === 'loading' && <p role="status">Loading crowd favorites…</p>}
      {result.state === 'error' && <p role="alert">Crowd favorites couldn’t load. Use Refresh to try again.</p>}
      {result.state === 'ready' && (
        <>
          <p>{result.data.total} approved public wish {result.data.total === 1 ? 'list' : 'lists'}</p>
          {result.data.total === 0 ? <p className="community-note">There are no selections to count yet.</p> : (
            <div className="favorite-groups">
              {FAVORITE_GROUPS.map(({ key, label, empty }) => {
                const options = result.data[key].map((choice) => ({ ...choice, label: displayText(choice.label) }))
                return (
                  <div className="community-card" key={key}>
                    <h4>{label}</h4>
                    {options.length === 0 ? <p className="community-note">{empty}</p> : (
                      <FavoriteOptions options={options.slice(0, 6)} />
                    )}
                    {options.length > 6 && (
                      <details className="community-details">
                        <summary>Show more {label.toLowerCase()}</summary>
                        <FavoriteOptions options={options.slice(6)} />
                      </details>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}
    </section>
  )
}

export default function CommunityWishLists({ displayText }) {
  const [feed, setFeed] = useState({ state: 'loading', entries: [], cursor: null })
  const [favorites, setFavorites] = useState({ state: 'loading' })
  const [active, setActive] = useState(0)
  const [pageStarts, setPageStarts] = useState([null])
  const [pageState, setPageState] = useState(null)
  const track = useRef(null)
  const loading = useRef(null)
  const pendingIndex = useRef(null)

  useLayoutEffect(() => {
    if (pendingIndex.current !== null && track.current) {
      track.current.scrollLeft = track.current.clientWidth * pendingIndex.current
      pendingIndex.current = null
    }
  }, [feed])

  useEffect(() => {
    if (!communityApi) return
    const controller = new AbortController()
    loading.current = controller
    loadCommunity(controller.signal, setFeed, setFavorites)
    return () => loading.current?.abort()
  }, [])

  function refresh() {
    loading.current?.abort()
    const controller = new AbortController()
    loading.current = controller
    pendingIndex.current = null
    setActive(0)
    setPageStarts([null])
    setPageState(null)
    setFeed({ state: 'loading', entries: [], cursor: null })
    setFavorites({ state: 'loading' })
    loadCommunity(controller.signal, setFeed, setFavorites)
  }

  const canGoBack = pageStarts.length > 1
  const previous = carouselTarget(active, -1, feed.entries.length, Boolean(feed.cursor), canGoBack)
  const next = carouselTarget(active, 1, feed.entries.length, Boolean(feed.cursor), canGoBack)

  async function move(target) {
    if (target === null || pageState === 'loading') return
    if (typeof target === 'number') {
      track.current.scrollLeft = track.current.clientWidth * target
      setActive(target)
      return
    }
    const signal = loading.current.signal
    setPageState('loading')
    try {
      const forward = target === 'next-page'
      const start = forward ? feed.cursor : pageStarts.at(-2)
      const page = await communityApi.list(start, signal)
      if (signal.aborted) return
      const index = forward ? 0 : Math.max(0, page.entries.length - 1)
      pendingIndex.current = page.entries.length ? index : null
      setActive(index)
      setPageStarts(forward ? [...pageStarts, start] : pageStarts.slice(0, -1))
      setFeed({ state: 'ready', entries: page.entries, cursor: page.next_cursor })
      setPageState(null)
    } catch {
      if (!signal.aborted) setPageState('error')
    }
  }

  return (
    <section className="content-section community" aria-labelledby="community-heading">
      <div className="section-heading community-heading">
        <h2 id="community-heading">Community wish lists</h2>
        {communityApi && (
          <button type="button" className="community-button" onClick={refresh}>Refresh</button>
        )}
      </div>
      {!communityApi ? <p className="community-note">Community wish lists and crowd favorites are unavailable right now.</p> : (
        <>
          {feed.state === 'loading' && <p role="status">Loading community wish lists…</p>}
          {feed.state === 'error' && <p role="alert">Community wish lists couldn’t load. Use Refresh to try again.</p>}
          {feed.state === 'ready' && feed.entries.length === 0 && (
            <p>{canGoBack ? 'No approved public wish lists remain on this page.' : 'No approved public wish lists yet.'}</p>
          )}
          {(feed.entries.length > 0 || canGoBack) && (
            <section className="community-carousel" aria-label="Browse public wish lists">
              <div className="community-controls">
                <button type="button" className="community-button" aria-controls="community-track"
                  aria-disabled={previous === null || pageState === 'loading'} onClick={() => move(previous)}>Previous</button>
                <button type="button" className="community-button" aria-controls="community-track"
                  aria-disabled={next === null || pageState === 'loading'} onClick={() => move(next)}>Next</button>
                <span className="community-note" role="status">
                  {pageState === 'loading' ? 'Loading more wish lists…' : 'Page ' + pageStarts.length + (feed.entries.length ? ', wish list ' + (active + 1) + ' of ' + feed.entries.length : '')}
                </span>
              </div>
              {pageState === 'error' && <p role="alert">That page couldn’t load. Try again or use Refresh.</p>}
              <div
                className="community-track"
                id="community-track"
                ref={track}
                onScroll={(event) => {
                  const { scrollLeft, clientWidth } = event.currentTarget
                  if (clientWidth) setActive(Math.round(scrollLeft / clientWidth))
                }}
              >
                {feed.entries.map((entry, index) => (
                  <article className="community-card community-slide" key={entry.public_id} inert={index !== active}>
                    <h3>{displayText(entry.nickname)}</h3>
                    <p>{entry.items.slice(0, 3).map(({ title, kind }) =>
                      displayText(title) + (kind === 'mix' ? ' (mix)' : ''),
                    ).join(' · ')}</p>
                    <details className="community-details">
                      <summary>Full wish list and guest picks</summary>
                      <WishListContents entry={entry} displayText={displayText} />
                    </details>
                  </article>
                ))}
              </div>
            </section>
          )}
          <CrowdFavorites result={favorites} displayText={displayText} />
        </>
      )}
    </section>
  )
}

function loadCommunity(signal, setFeed, setFavorites) {
  communityApi.list(null, signal).then((page) => {
    if (!signal.aborted) setFeed({ state: 'ready', entries: page.entries, cursor: page.next_cursor })
  }).catch(() => {
    if (!signal.aborted) setFeed({ state: 'error', entries: [], cursor: null })
  })
  communityApi.favorites(signal).then((data) => {
    if (!signal.aborted) setFavorites({ state: 'ready', data })
  }).catch(() => {
    if (!signal.aborted) setFavorites({ state: 'error' })
  })
}
