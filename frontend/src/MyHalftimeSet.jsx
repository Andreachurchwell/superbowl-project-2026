import { useId, useLayoutEffect, useRef, useState } from 'react'
import { browseCollection, durationSeconds, planningBudget, TIMING_OPTIONS, wholeNumber } from './halftimeSetModel.js'
import './MyHalftimeSet.css'

const PAGE_SIZE = 12
const TABS = [
  { id: 'start', label: 'Start here' },
  { id: 'chart', label: 'Charting songs' },
  { id: 'mix', label: 'Recorded mixes' },
  { id: 'song', label: 'All songs' },
]

function formatTime(seconds) {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}

function NumberField({ label, value, onChange, minimum = 1, accessibleLabel }) {
  const fieldId = useId()
  const errorId = fieldId + '-error'
  const invalid = wholeNumber(value, minimum) === null
  return (
    <label className="halftime-set-duration">
      <span>{label}</span>
      <input
        id={fieldId}
        type="text"
        inputMode="numeric"
        value={value}
        aria-label={accessibleLabel}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? errorId : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {invalid && (
        <span className="halftime-set-error" id={errorId}>
          {minimum ? 'Enter a positive whole number.' : 'Enter zero or a positive whole number.'}
        </span>
      )}
    </label>
  )
}

function TimingFields({ title, timing, onChange, selectRef, attempted = false }) {
  const fieldId = useId()
  const errorId = fieldId + '-error'
  const missing = attempted && !timing.preset
  return (
    <div className="halftime-set-timing">
      <label className="halftime-set-duration">
        <span>Timing option</span>
        <select
          id={fieldId}
          ref={selectRef}
          value={timing.preset}
          aria-label={'Timing option for ' + title}
          aria-invalid={missing || undefined}
          aria-describedby={missing ? errorId : undefined}
          onChange={(event) => onChange({ ...timing, preset: event.target.value })}
        >
          <option value="" disabled>Choose an estimate</option>
          {TIMING_OPTIONS.map(({ id, label, seconds }) => (
            <option key={id} value={id}>{seconds ? label + ' · ' + seconds + ' sec' : label}</option>
          ))}
        </select>
        {missing && <span className="halftime-set-error" id={errorId}>Choose a timing option.</span>}
      </label>
      {timing.preset === 'custom' && (
        <NumberField
          label="Custom duration (sec)"
          accessibleLabel={'Custom duration in seconds for ' + title}
          value={timing.custom}
          onChange={(custom) => onChange({ ...timing, custom })}
        />
      )}
    </div>
  )
}

export default function MyHalftimeSet({ collection, Record, sanitizeText }) {
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState('start')
  const [optionLimit, setOptionLimit] = useState(PAGE_SIZE)
  const [selected, setSelected] = useState([])
  const [pending, setPending] = useState(null)
  const [target, setTarget] = useState('13')
  const [transitions, setTransitions] = useState('60')
  const [announcement, setAnnouncement] = useState('')
  const clearButton = useRef(null)
  const optionList = useRef(null)
  const pendingSelect = useRef(null)
  const focusAfterUpdate = useRef(null)

  useLayoutEffect(() => {
    focusAfterUpdate.current?.()
    focusAfterUpdate.current = null
  })

  const selectedTitles = new Set(selected.map(({ title }) => title))
  const matches = browseCollection(collection, tab, query)
  const searching = Boolean(query.trim())
  const budget = planningBudget(selected.map(({ timing }) => timing), target, transitions)

  function changeTab(id) {
    setTab(id)
    setOptionLimit(PAGE_SIZE)
    setPending(null)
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

  function closeTiming() {
    focusAfterUpdate.current = () => pending.trigger.focus()
    setPending(null)
  }

  function add(event) {
    event.preventDefault()
    const { title, timing } = pending
    if (durationSeconds(timing) === null) {
      setPending({ ...pending, attempted: true })
      if (!timing.preset) pendingSelect.current?.focus()
      return
    }
    setSelected((current) => current.some((item) => item.title === title)
      ? current
      : [...current, { title, timing }])
    setAnnouncement('Added ' + title + '.')
    closeTiming()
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

  function remove(title) {
    setSelected((current) => current.filter((item) => item.title !== title))
    clearButton.current?.focus()
    setAnnouncement('Removed ' + title + '.')
  }

  return (
    <section className="content-section halftime-set" aria-labelledby="halftime-set-heading">
      <div className="section-heading">
        <div>
          <h2 id="halftime-set-heading">My Halftime Set</h2>
          <p className="section-deck">Build your version with snippets, hooks, and recorded mixes.</p>
        </div>
      </div>
      <p className="halftime-set-note">A planning tool. Segment times are estimates, and overlapping songs may appear in different mixes.</p>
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
          <div className="halftime-set-settings">
            <NumberField label="Show target (min)" value={target} onChange={setTarget} />
            <NumberField label="Transitions (sec)" value={transitions} onChange={setTransitions} minimum={0} />
          </div>
          <p className="halftime-set-duration-note">The initial 13-minute target is a planning assumption. Each mix uses one estimate for the whole segment.</p>
          <div className="halftime-set-budget" role="status">
            {budget ? (
              <>
                <p>Segments {formatTime(budget.segments)} + transitions {formatTime(budget.transitions)}</p>
                <p>Estimated total <strong>{formatTime(budget.total)}</strong></p>
                {budget.remaining < 0
                  ? <p className="halftime-set-warning">Over target by {formatTime(-budget.remaining)}.</p>
                  : <p>{formatTime(budget.remaining)} remaining.</p>}
              </>
            ) : <p>Estimate unavailable. Check the timing fields and use smaller values if needed.</p>}
          </div>
          {selected.length === 0 ? <p className="halftime-set-empty">Your set is empty. Choose a song or mix to start.</p> : (
            <ol className="halftime-set-order" aria-label="Selected segments">
              {selected.map(({ title, timing }, index) => (
                <li key={title}>
                  <strong className="halftime-set-song">{title}</strong>
                  <TimingFields
                    title={title}
                    timing={timing}
                    onChange={(updated) => setSelected((current) => current.map((item) =>
                      item.title === title ? { ...item, timing: updated } : item))}
                  />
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
                      onClick={() => remove(title)}
                    >Remove</button>
                  </div>
                </li>
              ))}
            </ol>
          )}
          <p className="sr-only" role="status">{announcement}</p>
        </section>

        <section className="halftime-set-panel" aria-labelledby="halftime-set-picker">
          <h3 id="halftime-set-picker">Browse songs and mixes</h3>
          <p className="halftime-set-duration-note">Choose a timing estimate when adding an item. Use a preset or enter your own duration. The options are planning estimates.</p>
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
                setPending(null)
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
              <p className="halftime-set-duration-note">A curated starting point—not a prediction ranking.</p>
            )}
            {matches.length ? (
              <>
                <ul ref={optionList} className="halftime-set-options" aria-label="Matching segments">
                  {matches.slice(0, optionLimit).map((item) => {
                    const { title } = item
                    const added = selectedTitles.has(title)
                    const choosing = pending?.title === title
                    return (
                      <li key={title}>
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
                            aria-disabled={added}
                            aria-expanded={choosing}
                            onClick={(event) => {
                              if (added) return
                              if (choosing) {
                                closeTiming()
                              } else {
                                focusAfterUpdate.current = () => pendingSelect.current?.focus()
                                setPending({ title, trigger: event.currentTarget, timing: { preset: '', custom: '' } })
                              }
                            }}
                          >{added ? 'Added' : 'Add'}</button>
                        </div>
                        {choosing && (
                          <form className="halftime-set-add-form" onSubmit={add}>
                            <TimingFields
                              title={title}
                              timing={pending.timing}
                              selectRef={pendingSelect}
                              attempted={pending.attempted}
                              onChange={(timing) => setPending({ ...pending, timing })}
                            />
                            <div className="halftime-set-actions">
                              <button className="halftime-set-control" type="submit">Add segment</button>
                              <button className="halftime-set-control" type="button" onClick={closeTiming}>Cancel</button>
                            </div>
                          </form>
                        )}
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

