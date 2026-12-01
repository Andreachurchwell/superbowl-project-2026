import { useLayoutEffect, useRef, useState } from 'react'
import { addWishListItem, browseCollection, MAX_WISH_LIST_ITEMS } from './halftimeSetModel.js'
import { catalogId } from './wishListCatalog.js'
import HalftimePlayer from './HalftimePlayer.jsx'
import WishListForm from './WishListForm.jsx'
import './MyHalftimeSet.css'

const PAGE_SIZE = 12
const TABS = [
  { id: 'start', label: 'Start here' },
  { id: 'chart', label: 'Charting songs' },
  { id: 'mix', label: 'Recorded mixes' },
  { id: 'song', label: 'All songs' },
]

export default function MyHalftimeSet({ collection, Record, sanitizeText }) {
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState('start')
  const [optionLimit, setOptionLimit] = useState(PAGE_SIZE)
  const [selected, setSelected] = useState([])
  const [announcement, setAnnouncement] = useState('')
  const clearButton = useRef(null)
  const optionList = useRef(null)
  const focusAfterUpdate = useRef(null)

  useLayoutEffect(() => {
    focusAfterUpdate.current?.()
    focusAfterUpdate.current = null
  })

  const selectedIds = new Set(selected.map(({ id }) => id))
  const atLimit = selected.length >= MAX_WISH_LIST_ITEMS
  const matches = browseCollection(collection, tab, query)
  const searching = Boolean(query.trim())

  function changeTab(id) {
    setTab(id)
    setOptionLimit(PAGE_SIZE)
  }

  function handleTabKeys(event, index) {
    const key = event.key
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) return
    event.preventDefault()
    const next = key === 'Home' ? 0 : key === 'End' ? TABS.length - 1
      : (index + (key === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length
    changeTab(TABS[next].id)
    event.currentTarget.parentElement.children[next].focus()
  }

  function move(index, offset, button) {
    const nextIndex = index + offset
    if (nextIndex < 0 || nextIndex >= selected.length) return
    const next = [...selected]
    const [item] = next.splice(index, 1)
    next.splice(nextIndex, 0, item)
    focusAfterUpdate.current = () => button.focus()
    setSelected(next)
    setAnnouncement('Moved ' + item.title + ' to position ' + (nextIndex + 1) + '.')
  }

  function remove(id, title) {
    setSelected((current) => current.filter((item) => item.id !== id))
    clearButton.current?.focus()
    setAnnouncement('Removed ' + title + '.')
  }

  return (
    <section className="content-section halftime-set" aria-labelledby="halftime-set-heading">
      <div className="section-heading">
        <div>
          <h2 id="halftime-set-heading" tabIndex={-1}>My Halftime Set</h2>
          <p className="section-deck">Pick songs or mixes, arrange them, and submit your wish list.</p>
        </div>
      </div>
      <p className="halftime-set-note">Songs may appear in more than one recorded mix.</p>
      <HalftimePlayer />
      <div className="halftime-set-panels">
        <section className="halftime-set-panel" aria-labelledby="halftime-set-draft">
          <div className="halftime-set-panel-head">
            <h3 id="halftime-set-draft">Set order</h3>
            <button
              ref={clearButton}
              className="halftime-set-control"
              type="button"
              aria-disabled={selected.length === 0}
              onClick={() => {
                if (!selected.length) return
                setSelected([])
                setAnnouncement('Set cleared.')
              }}
            >
              Clear set
            </button>
          </div>
          <p className="halftime-set-help">Choose 1 to {MAX_WISH_LIST_ITEMS} songs or mixes. {selected.length} selected.</p>
          {selected.length === 0 ? <p className="halftime-set-empty">Add at least one song or mix before submitting.</p> : (
            <ol className="halftime-set-order" aria-label="Selected songs or mixes">
              {selected.map(({ title, id }, index) => (
                <li key={id}>
                  <strong className="halftime-set-song">{title}</strong>
                  <div className="halftime-set-actions">
                    <button
                      type="button"
                      className="halftime-set-control"
                      aria-label={'Move up ' + title}
                      aria-disabled={index === 0}
                      onClick={(event) => move(index, -1, event.currentTarget)}
                    >↑</button>
                    <button
                      type="button"
                      className="halftime-set-control"
                      aria-label={'Move down ' + title}
                      aria-disabled={index === selected.length - 1}
                      onClick={(event) => move(index, 1, event.currentTarget)}
                    >↓</button>
                    <button
                      type="button"
                      className="halftime-set-control"
                      aria-label={'Remove ' + title}
                      onClick={() => remove(id, title)}
                    >Remove</button>
                  </div>
                </li>
              ))}
            </ol>
          )}
          <p className="sr-only" role="status">{announcement}</p>
          <WishListForm selected={selected} sanitizeText={sanitizeText} />
        </section>

        <section className="halftime-set-panel" aria-labelledby="halftime-set-picker">
          <h3 id="halftime-set-picker">Browse songs and mixes</h3>
          <label className="halftime-set-search">
            Search all songs and mixes
            <input
              id="halftime-set-search"
              type="search"
              placeholder="Find a song or mix"
              value={query}
              onChange={(event) => {
                setQuery(sanitizeText(event.target.value))
                setOptionLimit(PAGE_SIZE)
              }}
            />
          </label>
          <div className="halftime-set-tabs" role="tablist" aria-label="Browse categories">
            {TABS.map(({ id, label }, index) => (
              <button
                key={id}
                id={'halftime-set-tab-' + id}
                role="tab"
                type="button"
                className="halftime-set-control"
                aria-selected={tab === id}
                aria-controls="halftime-set-results"
                tabIndex={tab === id ? 0 : -1}
                onClick={() => changeTab(id)}
                onKeyDown={(event) => handleTabKeys(event, index)}
              >{label}</button>
            ))}
          </div>
          <div
            id="halftime-set-results"
            role={searching ? 'region' : 'tabpanel'}
            aria-label={searching ? 'Search results' : undefined}
            aria-labelledby={searching ? undefined : 'halftime-set-tab-' + tab}
          >
            {!searching && tab === 'start' && (
              <p className="halftime-set-help">A curated starting point—not a prediction ranking.</p>
            )}
            {matches.length ? (
              <>
                <ul ref={optionList} className="halftime-set-options" aria-label="Matching songs or mixes">
                  {matches.slice(0, optionLimit).map((item) => {
                    const { title } = item
                    const id = catalogId(item)
                    const added = selectedIds.has(id)
                    return (
                      <li key={id}>
                        <div className="halftime-set-option-head">
                          <div>
                            <strong className="halftime-set-song">{title}</strong>
                            <span className="halftime-set-kind">
                              {item.kind === 'mix' ? 'Recorded mix' : item.chartPeak ? 'Song · Hot 100 No. ' + item.chartPeak : 'Song'}
                            </span>
                          </div>
                          <button
                            className="halftime-set-control halftime-set-add"
                            type="button"
                            aria-label={(added ? 'Added ' : 'Add ') + title}
                            aria-disabled={added || atLimit}
                            onClick={() => {
                              if (added || atLimit) return
                              setSelected((current) => addWishListItem(current, item))
                              setAnnouncement('Added ' + title + '.')
                            }}
                          >{added ? 'Added' : 'Add'}</button>
                        </div>
                        <details className="halftime-set-evidence">
                          <summary aria-label={'Source notes for ' + title}>Source notes</summary>
                          {item.chartTitle && <p>Hot 100 listing: {item.chartTitle} · {item.chartCredit}</p>}
                          {item.records.length ? (
                            <ul className="evidence-list">
                              {item.records.map((record, index) => (
                                <Record showLabel={record.segment !== title} key={record.sourceUrl + '-' + index} record={record} />
                              ))}
                            </ul>
                          ) : <p>No source notes are attached to this item.</p>}
                        </details>
                      </li>
                    )
                  })}
                </ul>
                <div className="halftime-set-more">
                  <p>Showing {Math.min(optionLimit, matches.length)} of {matches.length}</p>
                  <button
                    className="halftime-set-control"
                    type="button"
                    hidden={matches.length <= PAGE_SIZE}
                    aria-disabled={optionLimit >= matches.length}
                    onClick={() => {
                      if (optionLimit >= matches.length) return
                      focusAfterUpdate.current = () => optionList.current?.children[optionLimit]?.querySelector('button')?.focus()
                      setOptionLimit((limit) => limit + PAGE_SIZE)
                    }}
                  >Show more</button>
                </div>
              </>
            ) : <p className="halftime-set-empty" role="status">
              {searching ? 'No songs or mixes match your search.' : 'No items are available in this category.'}
            </p>}
          </div>
        </section>
      </div>
    </section>
  )
}

