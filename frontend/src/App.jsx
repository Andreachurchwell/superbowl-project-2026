import { useEffect, useMemo, useState } from 'react'
import './App.css'

const DATA_URL = `${import.meta.env.BASE_URL}data/halftime-blueprint.json`
const GUEST_PAGE_SIZE = 8
const GUEST_SHORTLIST = [
  {
    name: 'Beyoncé',
    song: "'03 Bonnie & Clyde",
    explanation: 'Listed in 70 of 71 collected Jay-Z/Beyoncé setlists with song entries; recent guest credits are separate records.',
  },
  {
    name: 'Rihanna',
    song: 'Run This Town',
    explanation: 'A July 12, 2026 Yankee Stadium setlist credits Rihanna on Run This Town; it documents a past performance only.',
  },
  {
    name: 'Alicia Keys',
    song: 'Empire State of Mind',
    explanation: 'A July 10, 2026 Yankee Stadium setlist credits Alicia Keys on Empire State of Mind.',
  },
  {
    name: 'Kanye West',
    song: 'N**** in Paris',
    explanation: 'Listed in 48 of 49 collected Jay-Z/Kanye setlists with song entries; the 2026 guest log has no explicit Kanye credit.',
  },
  {
    name: 'Pharrell Williams',
    song: "Frontin'",
    explanation: "A September 10, 2026 Stade de France setlist credits Pharrell Williams on Frontin'.",
  },
  {
    name: 'Justin Timberlake',
    song: 'Holy Grail',
    explanation: 'Holy Grail is listed in all 14 collected Jay-Z/Justin Timberlake setlists with song entries; a 2026 setlist also has a guest credit.',
  },
]

function displayText(value) {
  return String(value ?? '').replace(/\bnigg(?:a|as|az|er|ers)\b/gi, 'N****')
}

function normalizeSearch(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’‘]/g, "'")
    .toLocaleLowerCase()
}

function safeDate(value) {
  if (!value) return 'Date not recorded'
  const date = new Date(`${value}T12:00:00`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date)
}

function SourceLink({ href, children = 'View source on setlist.fm' }) {
  if (!href) return null
  return (
    <a className="source-link" href={href} target="_blank" rel="noopener noreferrer">
      {children}<span aria-hidden="true"> ↗</span>
    </a>
  )
}

function EmptyState({ children }) {
  return <p className="empty-state">{children}</p>
}

function SearchField({ id, label, value, onChange, placeholder }) {
  return (
    <label className="search-field" htmlFor={id}>
      <span className="sr-only">{label}</span>
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <circle cx="10.8" cy="10.8" r="6.8" />
        <path d="m16 16 5 5" />
      </svg>
      <input
        id={id}
        type="search"
        value={value}
        onChange={(event) => onChange(displayText(event.target.value))}
        placeholder={placeholder}
      />
    </label>
  )
}

function SegmentRecord({ record }) {
  const notes = [record.performanceNote, record.showNote].filter(Boolean)
  const reviewed = [
    record.reviewedVocals && `Reviewed vocals: ${record.reviewedVocals}`,
    record.reviewedInstrumentals && `Reviewed instrumentals: ${record.reviewedInstrumentals}`,
  ].filter(Boolean)

  return (
    <li className="evidence-record">
      <div className="record-topline">
        <span>{safeDate(record.date)}</span>
        <span>{record.venue || 'Venue not recorded'}</span>
      </div>
      {notes.length > 0 && <p>{notes.join(' ')}</p>}
      {reviewed.length > 0 && <p>{reviewed.join(' · ')}</p>}
      {record.documentedGuest && <p>Documented guest credit: {record.documentedGuest}</p>}
      <SourceLink href={record.sourceUrl} />
    </li>
  )
}

function SongRows({ songs }) {
  return (
    <ol className="song-list" aria-label="Experimental song ranking">
      {songs.map((song) => (
        <li className="song-row" key={`${song.rank}-${song.song}`}>
          <span className="song-rank">{String(song.rank).padStart(2, '0')}</span>
          <span className="song-title">{song.song}</span>
          <span className="song-counts"><span><b>{song.recentShows}</b> recent</span><span><b>{song.historicalShows}</b> earlier</span></span>
          <span className="song-points"><strong>{song.rankingPoints.toFixed(2)}</strong><small>PTS</small></span>
        </li>
      ))}
    </ol>
  )
}

function SegmentRows({ segments }) {
  return (
    <div className="segment-list">
      {segments.map((segment) => (
        <details className="segment-entry" key={segment.segment}>
          <summary>
            <span className="segment-summary-main">
              <span className="segment-motif" aria-hidden="true">／</span>
              <span className="segment-title">{segment.segment}</span>
            </span>
            <span className="segment-meta"><b>{segment.showsPlayed}</b> {segment.showsPlayed === 1 ? 'show' : 'shows'} <span aria-hidden="true">＋</span></span>
          </summary>
          <div className="segment-detail">
            <p className="segment-last">Last documented: {safeDate(segment.lastPerformed)}</p>
            {segment.records.length ? (
              <ul className="evidence-list">{segment.records.map((record, index) => <SegmentRecord key={`${record.sourceUrl}-${record.date}-${index}`} record={record} />)}</ul>
            ) : <p className="muted-note">The count is available, but no reviewed source record is attached.</p>}
          </div>
        </details>
      ))}
    </div>
  )
}

function App() {
  const [data, setData] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [evidenceSongQuery, setEvidenceSongQuery] = useState('')
  const [segmentQuery, setSegmentQuery] = useState('')
  const [guestQuery, setGuestQuery] = useState('')
  const [allRecentGuests, setAllRecentGuests] = useState(false)

  useEffect(() => {
    let active = true

    fetch(DATA_URL)
      .then((response) => {
        if (!response.ok) throw new Error(`Data request failed (${response.status}).`)
        return response.json()
      })
      .then((payload) => {
        if (!Array.isArray(payload.songs) || !Array.isArray(payload.segments) || !Array.isArray(payload.possibleGuests) || !Array.isArray(payload.recentGuestCredits)) {
          throw new Error('The static data file has an unexpected format.')
        }
        if (active) setData(payload)
      })
      .catch((error) => {
        if (active) setLoadError(error.message || 'The dashboard data could not be loaded.')
      })

    return () => { active = false }
  }, [reloadKey])

  const songs = useMemo(() => {
    const query = evidenceSongQuery.trim().toLocaleLowerCase()
    return (data?.songs ?? []).filter((item) => item.song.toLocaleLowerCase().includes(query))
  }, [data, evidenceSongQuery])
  const initialSongs = useMemo(() => (data?.songs ?? []).slice(0, 8), [data])
  const segments = useMemo(() => {
    const query = segmentQuery.trim().toLocaleLowerCase()
    return (data?.segments ?? []).filter((item) => item.segment.toLocaleLowerCase().includes(query))
  }, [data, segmentQuery])
  const combinations = useMemo(
    () => (data?.segments ?? []).filter((segment) => segment.segment.includes('/')),
    [data],
  )
  const standaloneSegments = useMemo(
    () => segments.filter((segment) => !segment.segment.includes('/')),
    [segments],
  )
  const shortlist = useMemo(() => GUEST_SHORTLIST.map((entry) => ({
      ...entry,
      evidence: (data?.possibleGuests ?? []).find(
        (candidate) => normalizeSearch(candidate.name) === normalizeSearch(entry.name),
      ),
    })), [data])
  const recentGuestCredits = useMemo(() => {
    const query = normalizeSearch(guestQuery.trim())
    return (data?.recentGuestCredits ?? []).filter((item) => [
      item.name,
      ...(item.sourceCredits ?? []),
      ...(item.records ?? []).map((record) => record.segment),
    ].map(normalizeSearch).join(' ').includes(query))
  }, [data, guestQuery])
  const recentAppearanceRecordCount = (data?.recentGuestCredits ?? []).reduce(
    (total, guest) => total + guest.records.length,
    0,
  )

  const shownRecentGuestCredits = allRecentGuests || guestQuery
    ? recentGuestCredits
    : recentGuestCredits.slice(0, GUEST_PAGE_SIZE)

  if (!data && !loadError) {
    return (
      <main className="loading-screen" aria-live="polite">
        <span className="loading-mark" aria-hidden="true">H</span>
        <p>Setting the stage…</p>
      </main>
    )
  }

  if (loadError) {
    return (
      <main className="load-error" role="alert">
        <p className="eyebrow">A pause in the signal</p>
        <h1>We couldn’t load the field notes.</h1>
        <p>{loadError}</p>
        <button className="button button-light" type="button" onClick={() => {
          setData(null)
          setLoadError('')
          setReloadKey((key) => key + 1)
        }}>
          Try again
        </button>
      </main>
    )
  }

  return (
    <div className="site-shell">
      <header className="site-header">
        <a className="wordmark" href="#top" aria-label="The Halftime Blueprint, back to top">
          <span className="wordmark-stamp">H</span>
          <span>THE HALFTIME<br />BLUEPRINT</span>
        </a>
        <nav className="main-nav" aria-label="Main navigation">
          <a href="#song-picks">Song picks</a>
          <a href="#mixes">The mixes</a>
          <a href="#guest-watch">Guest watch</a>
          <a href="#method">Method</a>
        </nav>
        <a className="header-link" href="#song-picks">Explore the board <span aria-hidden="true">↓</span></a>
      </header>

      <main>
        <section className="hero" id="top" aria-labelledby="hero-title">
          <div className="hero-backdrop" aria-hidden="true">
            <img className="hero-photo" src={`${import.meta.env.BASE_URL}images/sofi-night.png`} alt="" />
            <div className="sunset-glow" />
          </div>
          <div className="hero-copy">
            <p className="eyebrow"><span className="live-dot" /> An independent prediction project</p>
            <h1 id="hero-title">The Halftime<br /><em>Blueprint</em></h1>
            <p className="hero-subtitle">Predicting HOV’s songs, mixes, and special guests.</p>
            <p className="hero-note">An independent project, unaffiliated with Jay-Z, the NFL, or any artist.</p>
            <div className="hero-actions">
              <a className="button button-gold" href="#song-picks">Explore the picks <span aria-hidden="true">↘</span></a>
              <a className="text-link" href="#method">How this works <span aria-hidden="true">→</span></a>
            </div>
          </div>
          <div className="hero-index" aria-hidden="true"><span>FIELD NOTES</span><strong>01—04</strong></div>
          <div className="hero-caption"><span>SOFI STADIUM · NIGHT</span><span>INDEPENDENT PROJECT</span></div>
        </section>

        <section className="intro-strip" aria-label="Project scope">
          <span className="intro-mark" aria-hidden="true">✳</span>
          <p>Independent predictions based on past performances. Songs and guests are unconfirmed.</p>
          <a href="#method">Read the limits <span aria-hidden="true">↗</span></a>
        </section>

        <section className="content-section song-section" id="song-picks" aria-labelledby="songs-heading">
          <div className="section-heading">
            <div>
              <p className="eyebrow section-kicker">01 / THE ROTATION</p>
              <h2 id="songs-heading">Working song picks<span className="heading-period">.</span></h2>
              <p className="section-deck">The first eight entries from the existing experimental frequency baseline.</p>
            </div>
            <div className="method-stamp">
              <span>THE WEIGHTING</span>
              <strong>60 <i>/</i> 40</strong>
              <small>recent / earlier shows</small>
            </div>
          </div>
          <div className="model-note">
            <span className="note-icon" aria-hidden="true">↗</span>
            <p>{data.meta.rankingMethod} Built before recent vocal/instrumental mix review; those mappings are not inputs to these scores.</p>
          </div>
          <SongRows songs={initialSongs} />
          <p className="list-footer static-footnote">Eight existing score entries shown · ranking points, not probabilities.</p>
          <details className="evidence-disclosure ranking-disclosure">
            <summary><span>Explore the evidence</span><span aria-hidden="true">＋</span></summary>
            <div className="evidence-disclosure-content">
              <p className="evidence-intro">The full searchable ranking is the same experimental baseline used for the eight working picks above.</p>
              <div className="list-toolbar">
                <div className="list-label"><span className="gold-rule" /> <span>Full song ranking</span></div>
                <SearchField id="song-search" label="Search the full song ranking" value={evidenceSongQuery} onChange={setEvidenceSongQuery} placeholder="Find a song" />
              </div>
              {songs.length > 0 ? <SongRows songs={songs} /> : <EmptyState>No ranked songs match “{evidenceSongQuery}”. Try another title.</EmptyState>}
              <p className="evidence-intro">This frequency score was created before the recent vocal/instrumental mix review; those reviewed mappings are not inputs to these points.</p>
            </div>
          </details>
        </section>

        <section className="mix-section" id="mixes" aria-labelledby="mixes-heading">
          <div className="content-section mix-inner">
            <div className="section-heading mix-heading">
              <div>
                <p className="eyebrow section-kicker">02 / THE ARRANGEMENT</p>
                <h2 id="mixes-heading">The mixes<span className="heading-period">.</span></h2>
                <p className="section-deck">Recorded combinations, with original labels and distinct-show counts.</p>
              </div>
              <div className="mix-count-note"><span>{combinations.length}</span><small>recorded<br />combinations</small></div>
            </div>
            <aside className="mix-caution">
              <span className="caution-symbol" aria-hidden="true">≋</span>
              <p>Slash-separated labels are candidate combinations, not proof both songs’ vocals were performed. Expand a row for the dated notes and source record.</p>
            </aside>
            <SegmentRows segments={combinations} />
            <details className="evidence-disclosure standalone-disclosure">
              <summary><span>Explore standalone segment evidence</span><span aria-hidden="true">＋</span></summary>
              <div className="evidence-disclosure-content">
                <p className="evidence-intro">Standalone labels remain available here and are not presented as combinations.</p>
                <div className="list-toolbar mix-toolbar">
                  <div className="list-label"><span className="gold-rule" /> <span>Standalone records</span></div>
                  <SearchField id="segment-search" label="Search standalone segment records" value={segmentQuery} onChange={(value) => setSegmentQuery(value)} placeholder="Search standalone titles" />
                </div>
                {standaloneSegments.length > 0 ? <SegmentRows segments={standaloneSegments} /> : <EmptyState>No standalone segment records match “{segmentQuery}”.</EmptyState>}
              </div>
            </details>
          </div>
        </section>

        <section className="content-section guest-section" id="guest-watch" aria-labelledby="guest-heading">
          <div className="section-heading guest-heading">
            <div>
              <p className="eyebrow section-kicker">03 / THE BACKSTAGE PASS</p>
              <h2 id="guest-heading">Guest watch<span className="heading-period">.</span></h2>
              <p className="section-deck">Six editorial names, one shared song each, and expandable source notes.</p>
            </div>
          </div>
          <div className="candidate-view">
            <div className="guest-view-heading">
              <div>
                <p className="eyebrow section-kicker">EDITORIAL SHORTLIST</p>
                <h3>Possible halftime guests</h3>
              </div>
            </div>
            <div className="list-toolbar guest-toolbar shortlist-toolbar">
              <div className="list-label"><span className="gold-rule" /> <span>Shared song · evidence note</span></div>
            </div>
            {shortlist.length > 0 ? (
              <div className="shortlist-list">
                {shortlist.map((entry) => {
                  const candidate = entry.evidence
                  const sharedSong = candidate.sharedSongs?.find(
                    (item) => normalizeSearch(item.song) === normalizeSearch(entry.song),
                  )

                  return (
                    <details className="shortlist-item" key={entry.name}>
                      <summary className="shortlist-summary">
                        <strong className="shortlist-name">{entry.name}</strong>
                        <span className="shortlist-song">{entry.song}</span>
                        <span className="shortlist-explanation">{entry.explanation}</span>
                        <span className="shortlist-toggle" aria-hidden="true">＋</span>
                      </summary>
                      <div className="shortlist-detail">
                        <div className="shortlist-evidence-block">
                          <h4>Shared-song evidence</h4>
                          {sharedSong ? (
                            <>
                              <p>{sharedSong.jointShowCount} of {sharedSong.jointShowData} collected joint setlists with song entries include this title. {sharedSong.recentSoloShowCount} 2026 Jay-Z solo-show title matches are song-only evidence, not guest credits.</p>
                              <div className="candidate-source-list">
                                {sharedSong.jointExamples.map((record, index) => (
                                  <SourceLink key={`joint-${index}-${record.sourceUrl}`} href={record.sourceUrl}>
                                    Joint setlist · {safeDate(record.date)}
                                  </SourceLink>
                                ))}
                                {sharedSong.recentSoloExamples.map((record, index) => (
                                  <SourceLink key={`solo-${index}-${record.sourceUrl}`} href={record.sourceUrl}>
                                    Jay-Z solo song record · {safeDate(record.date)}
                                  </SourceLink>
                                ))}
                              </div>
                            </>
                          ) : (
                            <p>The selected song appears with this guest in a dated 2026 performance record. The current joint-artist collections do not include a dedicated pairing for this person.</p>
                          )}
                        </div>
                        <div className="shortlist-evidence-block">
                          <h4>Dated recent guest credits</h4>
                          {candidate.recentGuestCredits.length > 0 ? (
                            <ul className="evidence-list">
                              {candidate.recentGuestCredits.map((record, index) => (
                                <SegmentRecord key={`${record.sourceUrl}-${record.segment}-${index}`} record={record} />
                              ))}
                            </ul>
                          ) : <p>No explicit {candidate.name} guest credit appears in the collected 2026 recent guest records.</p>}
                        </div>
                        <div className="shortlist-evidence-block shortlist-limits">
                          <h4>Important gaps</h4>
                          <ul>{candidate.importantGaps.filter((gap) => !gap.startsWith('No explicit ')).map((gap) => <li key={gap}>{gap}</li>)}</ul>
                        </div>
                      </div>
                    </details>
                  )
                })}
              </div>
            ) : <EmptyState>The editorial shortlist evidence is unavailable.</EmptyState>}
          </div>

          <details className="appearance-archive">
            <summary className="appearance-archive-summary">
              <span>
                <span className="eyebrow">EXPLORE THE EVIDENCE</span>
                <strong>Full 2026 appearance log</strong>
                <small>{recentAppearanceRecordCount} source records · underlying credits preserved</small>
              </span>
              <span className="archive-toggle" aria-hidden="true">＋</span>
            </summary>
            <div className="appearance-view">
            <div className="guest-view-heading">
              <div>
                <p className="eyebrow section-kicker">SOURCE ARCHIVE</p>
                <h3>Recent appearance log</h3>
                <p>Preserved 2026 documented guest credits in source-record order.</p>
              </div>
            </div>
            <p className="guest-disclaimer">Distinct-show counts describe the log only. Composite credits remain intact; no individual attendance is inferred.</p>
            <div className="list-toolbar guest-toolbar">
              <div className="list-label"><span className="gold-rule" /> <span>2026 documented guest credits</span></div>
              <SearchField id="guest-search" label="Search recent appearance credits" value={guestQuery} onChange={setGuestQuery} placeholder="Find a guest credit" />
            </div>
            {shownRecentGuestCredits.length > 0 ? (
              <div className="guest-grid">
                {shownRecentGuestCredits.map((guest) => (
                  <details className="guest-card" key={guest.name}>
                    <summary>
                      <span className="pass-notch" aria-hidden="true" />
                      <span className="guest-card-label">2026 SOURCE CREDIT</span>
                      <strong className="guest-name">{guest.name}</strong>
                      <span className="guest-show-count"><b>{guest.showCount}</b> {guest.showCount === 1 ? 'distinct show in log' : 'distinct shows in log'}</span>
                      {guest.compositeCredit && <span className="composite-tag">Composite credit · individual attendance not assigned</span>}
                      <span className="guest-expand">Log entries <span aria-hidden="true">＋</span></span>
                    </summary>
                    <div className="guest-evidence">
                      <p className="credit-label">Source credit{guest.sourceCredits.length > 1 ? 's' : ''}: {guest.sourceCredits.join(' · ')}</p>
                      <ul className="evidence-list">
                        {guest.records.map((record, index) => (
                          <SegmentRecord key={`${record.sourceUrl}-${record.segment}-${index}`} record={record} />
                        ))}
                      </ul>
                    </div>
                  </details>
                ))}
              </div>
            ) : <EmptyState>No recent guest credits match “{guestQuery}”.</EmptyState>}
            <div className="list-footer guest-list-footer">
              <span>Showing {shownRecentGuestCredits.length} of {recentGuestCredits.length} matching credits</span>
              {!guestQuery && recentGuestCredits.length > GUEST_PAGE_SIZE && (
                <button className="text-button" type="button" onClick={() => setAllRecentGuests((value) => !value)}>
                  {allRecentGuests ? 'Show fewer credits' : 'Show all documented credits'} <span aria-hidden="true">{allRecentGuests ? '↑' : '↓'}</span>
                </button>
              )}
            </div>
          </div>
          </details>

          <div className="tribute-note">
            <div>
              <p className="eyebrow">TRIBUTE POSSIBILITIES</p>
              <h3>Biggie-related material</h3>
              <p>Recent reviewed setlists include these titles. They are tribute possibilities, not live guest candidates.</p>
              {data.tributeMaterial?.length ? (
                <ul className="tribute-list">
                  {data.tributeMaterial.map((item) => (
                    <li key={item.segment}>
                      <strong>{item.segment}</strong><span>{item.documentedShows} documented {item.documentedShows === 1 ? 'show' : 'shows'}</span>
                      {item.records.map((record, index) => <SourceLink key={`${record.sourceUrl}-${index}`} href={record.sourceUrl}>{safeDate(record.date)} · setlist.fm record</SourceLink>)}
                    </li>
                  ))}
                </ul>
              ) : <p className="muted-note">No Biggie-related material is present in the current reviewed recent records.</p>}
            </div>
          </div>
        </section>

        <section className="method-section" id="method" aria-labelledby="method-heading">
          <div className="content-section method-inner">
            <p className="eyebrow section-kicker">04 / READ THE FINE PRINT</p>
            <div className="method-topline">
              <h2 id="method-heading">Method &<br /><em>limitations.</em></h2>
              <p className="method-lede">An experimental ranking based on documented performances and human review.</p>
            </div>
            <div className="method-columns">
              <article>
                <span className="method-number">01</span>
                <h3>What feeds the board</h3>
                <p>Song scores weight solo-show frequency 60% from ten 2026 shows and 40% from earlier documented shows. The score excludes chart history.</p>
              </article>
              <article>
                <span className="method-number">02</span>
                <h3>What’s missing</h3>
                <p>Community-maintained setlists can omit songs, credits, and notes. Recent shows provide context for the six editorial guest picks.</p>
              </article>
              <article>
                <span className="method-number">03</span>
                <h3>How mixes are handled</h3>
                <p>Mixes retain their source labels. Vocal roles, transitions, duration, and order require supporting notes. The October 23 SoFi record flags possible ordering errors.</p>
              </article>
              <article>
                <span className="method-number">04</span>
                <h3>Uncertainty stays visible</h3>
                <p>Points rank songs. Prediction accuracy remains unvalidated because earlier tests had sampling gaps and unresolved ties. The draft running order is editorial.</p>
              </article>
            </div>
            <div className="attribution">
              <span className="attribution-mark" aria-hidden="true">♫</span>
              <p><strong>Setlist data supplied by <a href="https://www.setlist.fm/" target="_blank" rel="noopener noreferrer">setlist.fm</a>.</strong> Individual credits link to their source records. See the <a href="https://www.setlist.fm/help/api-terms" target="_blank" rel="noopener noreferrer">API terms</a>.</p>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <a className="wordmark footer-wordmark" href="#top"><span className="wordmark-stamp">H</span><span>THE HALFTIME<br />BLUEPRINT</span></a>
        <p>Independent project · Evidence before assumptions</p>
        <small className="footer-image-credit">Hero image edited with ChatGPT.</small>
        <a href="#top">Back to top ↑</a>
      </footer>
    </div>
  )
}

export default App
