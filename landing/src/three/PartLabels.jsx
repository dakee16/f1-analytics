import { LABELS } from './Car'

/** DOM overlay for the exploded-view labels. Positions are written every frame by the 3D scene. */
export default function PartLabels() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[2] overflow-hidden">
      {LABELS.map((l) => (
        <div key={l.id} id={'lbl-' + l.id} className="part-label absolute left-0 top-0" style={{ opacity: 0 }}>
          <span className="part-dot" />
          <div>
            <div className="part-title">{l.title}</div>
            <div className="part-sub">→ {l.sub}</div>
          </div>
        </div>
      ))}
    </div>
  )
}
