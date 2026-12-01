import { useEffect, useMemo, useState } from 'react'
import MyHalftimeSet from './MyHalftimeSet.jsx'
import CommunityWishLists from './CommunityWishLists.jsx'
import { displayText } from './displayText.js'
import './App.css'

const DATA_URL = `${import.meta.env.BASE_URL}data/halftime-blueprint.json`
const WORDMARK_IMAGE_URL = `${import.meta.env.BASE_URL}images/hov-hands.png`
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
    alternatives: ['Otis'],
    explanation: 'Both songs appear in collected Jay-Z/Kanye joint setlists. The 2026 guest log has no explicit Kanye credit.',
  },
  {
    name: 'Pharrell Williams',
    song: "Frontin'",
    mix: 'Excuse Me Miss / La-La-La (Excuse Me Miss Again) / I Just Wanna Love U (Give It 2 Me)',
    explanation: 'Two possible alternatives, both documented at Stade de France on September 10, 2026.',
  },
  {
    name: 'Justin Timberlake',
    song: 'Holy Grail',
    explanation: 'Holy Grail is listed in all 14 collected Jay-Z/Justin Timberlake setlists with song entries; a 2026 setlist also has a guest credit.',
  },
]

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

function SegmentRecord({ record, showLabel = false }) {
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
      {showLabel && <p>Recorded label: {record.segment}</p>}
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

function SegmentRows({ mixes }) {
  return (
    <div className="segment-list">
      {mixes.map(({ title, records }) => (
        <details className="segment-entry" key={title}>
          <summary>
            <span className="segment-summary-main">
              <span className="segment-motif" aria-hidden="true">／</span>
              <span className="segment-title">{title}</span>
            </span>
            <span className="segment-meta" aria-hidden="true"><span>＋</span></span>
          </summary>
          <div className="segment-detail">
            {records.length ? (
              <ul className="evidence-list">{records.map((record, index) => <SegmentRecord key={record.sourceUrl + '-' + record.date + '-' + index} record={record} />)}</ul>
            ) : <p className="muted-note">No source record is attached.</p>}
          </div>
        </details>
      ))}
    </div>
  )
}

function ResearchTopic({ title, children, light = false }) {
  return (
    <details className="research-topic">
      <summary>
        <span>{title}</span>
        <span className="research-toggle" aria-hidden="true">＋</span>
      </summary>
      <div className={light ? 'research-body research-light' : 'research-body'}>{children}</div>
    </details>
  )
}

function BehindThePicks({ data }) {
  const [songQuery, setSongQuery] = useState('')
  const [mixQuery, setMixQuery] = useState('')
  const [guestQuery, setGuestQuery] = useState('')
  const [allGuestCredits, setAllGuestCredits] = useState(false)
  const songSearch = normalizeSearch(songQuery.trim())
  const mixSearch = normalizeSearch(mixQuery.trim())
  const songs = data.songs.filter(({ song }) => normalizeSearch(song).includes(songSearch))
  const mixes = data.builder?.filter((item) => item.kind === 'mix') ??
    data.segments.filter(({ segment }) => segment.includes(' / ')).map(({ segment, records }) => ({ title: segment, records }))
  const matchingMixes = mixes.filter(({ title }) => normalizeSearch(title).includes(mixSearch))
  const guestSearch = normalizeSearch(guestQuery.trim())
  const guestCredits = data.recentGuestCredits.filter((item) => [
    item.name,
    ...item.sourceCredits,
    ...item.records.map((record) => record.segment),
  ].map(normalizeSearch).join(' ').includes(guestSearch))
  const shownGuestCredits = allGuestCredits || guestSearch ? guestCredits : guestCredits.slice(0, GUEST_PAGE_SIZE)

  return (
    <section className="content-section research-section" aria-labelledby="behind-the-picks">
      <div className="section-heading">
        <h2 id="behind-the-picks" tabIndex={-1}>Behind the picks</h2>
      </div>
      <ResearchTopic title="Full song rankings">
        <SearchField id="song-search" label="Search the full song rankings" value={songQuery} onChange={setSongQuery} placeholder="Find a song" />
        {songs.length ? (
          <div className="research-catalog" tabIndex={0} role="region" aria-label="Ranked songs">
            <SongRows songs={songs} />
          </div>
        ) : <EmptyState>No ranked songs match “{songQuery}”.</EmptyState>}
      </ResearchTopic>
      <ResearchTopic title="Recorded mixes" light>
        <p className="research-note">Original labels from the collected setlists. Open a mix for performance notes and source links.</p>
        <SearchField id="mix-search" label="Search recorded mixes" value={mixQuery} onChange={setMixQuery} placeholder="Find a mix" />
        {matchingMixes.length ? (
          <div className="research-catalog" tabIndex={0} role="region" aria-label="Recorded mix list">
            <SegmentRows mixes={matchingMixes} />
          </div>
        ) : <EmptyState>No recorded mixes match “{mixQuery}”.</EmptyState>}
      </ResearchTopic>
      <ResearchTopic title="Historical guest appearances">
        <p className="research-note">Documented 2026 guest credits, including composite credits as listed in their original records.</p>
        <SearchField id="guest-search" label="Search the guest appearance log" value={guestQuery} onChange={setGuestQuery} placeholder="Find a guest credit" />
        {shownGuestCredits.length ? (
          <div className="guest-grid">
            {shownGuestCredits.map((guest) => (
              <details className="guest-card" key={guest.name}>
                <summary>
                  <span className="pass-notch" aria-hidden="true" />
                  <strong className="guest-name">{guest.name}</strong>
                  <span className="guest-show-count"><b>{guest.showCount}</b> {guest.showCount === 1 ? 'distinct show in log' : 'distinct shows in log'}</span>
                  {guest.compositeCredit && <span className="composite-tag">Composite credit</span>}
                  <span className="guest-expand">Log entries <span aria-hidden="true">＋</span></span>
                </summary>
                <div className="guest-evidence">
                  <p className="credit-label">Source credit{guest.sourceCredits.length > 1 ? 's' : ''}: {guest.sourceCredits.join(' · ')}</p>
                  <ul className="evidence-list">
                    {guest.records.map((record, index) => (
                      <SegmentRecord key={record.sourceUrl + '-' + record.segment + '-' + index} record={record} showLabel />
                    ))}
                  </ul>
                </div>
              </details>
            ))}
          </div>
        ) : <EmptyState>No guest credits match “{guestQuery}”.</EmptyState>}
        <div className="list-footer">
          <span>Showing {shownGuestCredits.length} of {guestCredits.length} matching credits</span>
          {!guestSearch && guestCredits.length > GUEST_PAGE_SIZE && (
            <button className="text-button" type="button" onClick={() => setAllGuestCredits((value) => !value)}>
              {allGuestCredits ? 'Show fewer credits' : 'Show all documented credits'}
            </button>
          )}
        </div>
      </ResearchTopic>
      <ResearchTopic title="Method and limitations" light>
        <div className="method-columns">
          <article>
            <h3>Song scores</h3>
            <p>{data.meta.rankingMethod} Chart history and the later vocal and instrumental review are outside the score.</p>
          </article>
          <article>
            <h3>Guest evidence</h3>
            <p>Setlists can omit songs, credits, and notes. The six guest picks are editorial. Collected joint-show history covers four pairings, and composite credits leave individual attendance uncertain.</p>
          </article>
          <article>
            <h3>Mix evidence</h3>
            <p>A combined label leaves the songs’ vocal roles open unless the notes spell them out. The October 23 SoFi record flags possible ordering errors.</p>
          </article>
          <article>
            <h3>Accuracy</h3>
            <p>Earlier tests had sampling gaps and unresolved ties, so prediction accuracy remains unvalidated.</p>
          </article>
        </div>
        <p className="research-note">Individual credits link to their source records. <a className="source-link" href="https://www.setlist.fm/help/api-terms" target="_blank" rel="noopener noreferrer">setlist.fm API terms</a></p>
      </ResearchTopic>
    </section>
  )
}

function App() {
  const [data, setData] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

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

  const initialSongs = data?.songs.slice(0, 8) ?? []
  const shortlist = useMemo(() => GUEST_SHORTLIST.map((entry) => ({
      ...entry,
      evidence: (data?.possibleGuests ?? []).find(
        (candidate) => normalizeSearch(candidate.name) === normalizeSearch(entry.name),
      ),
    })), [data])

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
          <img className="wordmark-image" src={WORDMARK_IMAGE_URL} alt="" width="48" height="48" />
          <span>THE HALFTIME<br />BLUEPRINT</span>
        </a>
        <nav className="main-nav" aria-label="Main navigation">
          <a href="#song-picks">Current picks</a>
          <a href="#halftime-set-heading">My Halftime Set</a>
          <a href="#guest-watch">Guests</a>
        </nav>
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
              <a className="text-link research-link" href="#behind-the-picks">Behind the picks <span aria-hidden="true">→</span></a>
            </div>
          </div>
          <div className="hero-caption"><span>SOFI STADIUM · NIGHT</span><span>INDEPENDENT PROJECT</span></div>
        </section>

        <section className="content-section homepage-intro" aria-labelledby="homepage-intro-heading">
          <div className="homepage-intro-copy">
            <h2 id="homepage-intro-heading">Our prediction. Your dream halftime show.</h2>
            <p>The Halftime Blueprint uses experimental weighted rankings of Jay-Z’s documented performances to explore what he might perform. Now it’s your turn: choose your songs, mixes, and guest appearances, arrange your set, and submit your wish list.</p>
          </div>
          <a className="button button-gold" href="#halftime-set-heading">Build your wish list</a>
        </section>

        <section className="intro-strip" aria-label="Project scope">
          <span className="intro-mark" aria-hidden="true">✳</span>
          <p>Songs and guests are unconfirmed. Setlist data supplied by <a href="https://www.setlist.fm/" target="_blank" rel="noopener noreferrer">setlist.fm</a>.</p>
        </section>

        <section className="content-section song-section" id="song-picks" aria-labelledby="songs-heading">
          <div className="section-heading">
            <div>
              <h2 id="songs-heading">Our current picks</h2>
              <p className="section-deck">Eight picks from the existing experimental ranking.</p>
            </div>
          </div>
          <SongRows songs={initialSongs} />
        </section>

        <MyHalftimeSet collection={data.builder ?? []} Record={SegmentRecord} sanitizeText={displayText} />
        <CommunityWishLists displayText={displayText} />

        <section className="content-section guest-section" id="guest-watch" aria-labelledby="guest-heading">
          <div className="section-heading">
            <h2 id="guest-heading">Possible halftime guests</h2>
          </div>
          <div className="shortlist-list">
            {shortlist.map((entry) => {
              const candidate = entry.evidence
              const songs = [entry.song, ...(entry.alternatives ?? [])]
              const sharedSongs = entry.mix ? [] : songs.map((song) => candidate?.sharedSongs?.find(
                (item) => normalizeSearch(item.song) === normalizeSearch(song),
              )).filter(Boolean)
              const options = [...songs, entry.mix].filter(Boolean).map(normalizeSearch)
              const credits = (candidate?.recentGuestCredits ?? []).filter((record) =>
                options.includes(normalizeSearch(record.segment)) && (!entry.mix ||
                  (record.date === '2026-09-10' && record.venue === 'Stade de France')),
              )

              return (
                <details className="shortlist-item" key={entry.name}>
                  <summary className="shortlist-summary">
                    <strong className="shortlist-name">{entry.name}</strong>
                    <span className="shortlist-song">
                      {entry.song}{[...(entry.alternatives ?? []), entry.mix].filter(Boolean).map((title) => (
                        <span className="shortlist-alternative" key={title}>or {title}</span>
                      ))}
                    </span>
                    <span className="shortlist-explanation">{entry.explanation}</span>
                    <span className="shortlist-toggle" aria-hidden="true">＋</span>
                  </summary>
                  <div className="shortlist-detail">
                    {sharedSongs.map((sharedSong) => (
                      <div className="shortlist-evidence-block" key={sharedSong.song}>
                        <h3>{sharedSongs.length > 1 ? sharedSong.song : 'Shared-song records'}</h3>
                        <p>{sharedSong.jointShowCount} of {sharedSong.jointShowData} collected joint setlists with song entries include this title. The {sharedSong.recentSoloShowCount} solo-show matches document song appearances only.</p>
                        <div className="candidate-source-list">
                          {sharedSong.jointExamples.map((record, index) => (
                            <SourceLink key={'joint-' + index + '-' + record.sourceUrl} href={record.sourceUrl}>
                              Joint setlist · {safeDate(record.date)}
                            </SourceLink>
                          ))}
                          {sharedSong.recentSoloExamples.map((record, index) => (
                            <SourceLink key={'solo-' + index + '-' + record.sourceUrl} href={record.sourceUrl}>
                              Jay-Z solo song record · {safeDate(record.date)}
                            </SourceLink>
                          ))}
                        </div>
                      </div>
                    ))}
                    {credits.length ? (
                      <div className="shortlist-evidence-block">
                        <h3>{entry.mix ? 'Documented alternatives' : 'Guest credits for this song'}</h3>
                        <ul className="evidence-list">
                          {credits.map((record, index) => (
                            <SegmentRecord key={record.sourceUrl + '-' + record.segment + '-' + index} record={record} showLabel />
                          ))}
                        </ul>
                        {entry.mix && <p>The mix is one recorded segment. The guest credit leaves the individual vocal roles open.</p>}
                      </div>
                    ) : sharedSongs.length === 0 && (
                      <div className="shortlist-evidence-block">
                        <p>No matching source record is attached to this pick.</p>
                      </div>
                    )}
                  </div>
                </details>
              )
            })}
          </div>

          <div className="tribute-note">
            <div>
              <h3>Biggie tribute possibilities</h3>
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

        <BehindThePicks data={data} />
      </main>

      <footer className="site-footer">
        <a className="wordmark footer-wordmark" href="#top">
          <img className="wordmark-image" src={WORDMARK_IMAGE_URL} alt="" width="36" height="36" />
          <span>THE HALFTIME<br />BLUEPRINT</span>
        </a>
        <p>Independent project · Evidence before assumptions</p>
        <small className="footer-image-credit">Hero image edited with ChatGPT.</small>
        <a href="#top">Back to top ↑</a>
      </footer>
    </div>
  )
}

export default App
