import { useId, useState } from 'react'

const VIDEO_URL = 'https://www.youtube.com/watch?v=TXfSdWOE1Fo'
const EMBED_URL = 'https://www.youtube-nocookie.com/embed/TXfSdWOE1Fo'

export default function HalftimePlayer() {
  const [open, setOpen] = useState(true)
  const headingId = useId()
  const playerId = useId()

  return (
    <section className="halftime-player" aria-labelledby={headingId}>
      <h3 id={headingId}>Listen while you build</h3>
      <p>The embedded player connects to YouTube.</p>
      <div className="halftime-player-actions">
        <button
          className="halftime-set-control"
          type="button"
          aria-expanded={open}
          aria-controls={playerId}
          onClick={() => setOpen((current) => !current)}
        >
          {open ? 'Close player' : 'Show player'}
        </button>
        <a href={VIDEO_URL} target="_blank" rel="noopener noreferrer">Open on YouTube</a>
      </div>
      <div id={playerId} hidden={!open}>
        {open && (
          <iframe
            className="halftime-player-frame"
            src={EMBED_URL}
            title="Listen while you build — YouTube video player"
            allow="encrypted-media; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        )}
      </div>
    </section>
  )
}
