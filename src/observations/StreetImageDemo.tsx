import { useEffect, useRef, useState } from 'react'
import { STREET_IMAGE_DEMO_SCENES } from './streetImageDemoData'
import styles from './StreetImageDemo.module.css'

interface StreetImageDemoProps {
    open: boolean
    onClose: () => void
}

export default function StreetImageDemo({ open, onClose }: StreetImageDemoProps) {
    const [sceneIndex, setSceneIndex] = useState(0)
    const [showHelp, setShowHelp] = useState(false)
    const dialogRef = useRef<HTMLElement>(null)
    const closeRef = useRef<HTMLButtonElement>(null)
    const previousFocusRef = useRef<HTMLElement | null>(null)

    useEffect(() => {
        if (!open) return
        setSceneIndex(0)
        setShowHelp(false)
        previousFocusRef.current = document.activeElement as HTMLElement | null
        const previousBodyOverflow = document.body.style.overflow
        const previousHtmlOverflow = document.documentElement.style.overflow
        document.body.style.overflow = 'hidden'
        document.documentElement.style.overflow = 'hidden'
        closeRef.current?.focus()

        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault()
                onClose()
                return
            }
            if (event.key !== 'Tab') return
            const focusable = Array.from(
                dialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), [href], [tabindex="0"]') ??
                    [],
            )
            if (!focusable.length) return
            const first = focusable[0]
            const last = focusable[focusable.length - 1]
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault()
                last.focus()
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault()
                first.focus()
            }
        }
        document.addEventListener('keydown', onKeyDown)
        return () => {
            document.removeEventListener('keydown', onKeyDown)
            document.body.style.overflow = previousBodyOverflow
            document.documentElement.style.overflow = previousHtmlOverflow
            previousFocusRef.current?.focus()
        }
    }, [open, onClose])

    useEffect(() => {
        if (!open) return
        const dialog = dialogRef.current
        if (!dialog) return
        const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
        if (typeof dialog.scrollTo === 'function') {
            dialog.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' })
        } else {
            dialog.scrollTop = 0
        }
    }, [open, sceneIndex])

    if (!open) return null
    const scene = STREET_IMAGE_DEMO_SCENES[sceneIndex]

    return (
        <div className={styles.backdrop} onMouseDown={event => event.target === event.currentTarget && onClose()}>
            <section
                ref={dialogRef}
                className={styles.dialog}
                role="dialog"
                aria-modal="true"
                aria-labelledby="street-demo-title"
                aria-describedby="street-demo-description"
            >
                <header className={styles.header}>
                    <div>
                        <p className={styles.kicker}>✦ Transparent image insights</p>
                        <h2 id="street-demo-title">What can one street image describe?</h2>
                    </div>
                    <button
                        ref={closeRef}
                        className={styles.close}
                        type="button"
                        onClick={onClose}
                        aria-label="Close image demo"
                    >
                        ×
                    </button>
                </header>

                <div className={styles.fictionBanner}>FICTIONAL DEMO — no real people or live location</div>
                <p id="street-demo-description" className={styles.intro}>
                    This teaching demo describes visible details in one illustrated frame. It does not analyse a real
                    street.
                </p>
                <button
                    className={styles.readToggle}
                    type="button"
                    onClick={() => setShowHelp(value => !value)}
                    aria-expanded={showHelp}
                >
                    {showHelp ? 'Hide' : 'How to read this'}
                </button>
                {showHelp ? (
                    <p className={styles.help}>
                        Confidence shows how clearly a feature appears in this illustration—not how certain anyone
                        should feel about a place. Read the visible evidence and limitation together.
                    </p>
                ) : null}

                <div className={styles.sceneHeading} aria-live="polite" aria-atomic="true">
                    <span>
                        Scene {sceneIndex + 1} of {STREET_IMAGE_DEMO_SCENES.length}
                    </span>
                    <div>
                        <h3>{scene.title}</h3>
                        <p>{scene.context}</p>
                    </div>
                </div>
                <div className={styles.sceneLayout}>
                    <figure className={styles.figure}>
                        <img src={scene.image} alt={scene.alt} />
                        <figcaption>Illustrative demo frame—not camera footage.</figcaption>
                    </figure>
                    <div className={styles.features} aria-label="Visible feature analysis">
                        {scene.features.map(feature => (
                            <article className={styles.feature} key={feature.kind}>
                                <div className={styles.featureTitle}>
                                    <h4>{feature.kind}</h4>
                                    <span>{feature.confidence}% confidence</span>
                                </div>
                                <strong>{feature.status}</strong>
                                <p>
                                    <b>Visible:</b> {feature.visibleEvidence}
                                </p>
                                <p className={styles.limitation}>
                                    <b>Limit:</b> {feature.limitation}
                                </p>
                            </article>
                        ))}
                    </div>
                </div>

                <aside className={styles.cannotTell}>
                    <h3>What this cannot tell you</h3>
                    <p>
                        An image cannot determine whether a place or route is safe, predict future conditions, or
                        represent what lies outside one frame.
                    </p>
                </aside>
                <dl className={styles.metadata}>
                    <div>
                        <dt>Provenance</dt>
                        <dd>{scene.provenance}</dd>
                    </div>
                    <div>
                        <dt>Licence</dt>
                        <dd>{scene.license}</dd>
                    </div>
                    <div>
                        <dt>Privacy handling</dt>
                        <dd>{scene.privacyHandling}</dd>
                    </div>
                </dl>

                <footer className={styles.footer}>
                    <button type="button" onClick={() => setSceneIndex(value => value - 1)} disabled={sceneIndex === 0}>
                        ← Previous
                    </button>
                    <div className={styles.dots} aria-label={`Scene ${sceneIndex + 1} of 3`}>
                        {STREET_IMAGE_DEMO_SCENES.map((item, index) => (
                            <span key={item.id} className={index === sceneIndex ? styles.dotActive : styles.dot} />
                        ))}
                    </div>
                    <button
                        type="button"
                        onClick={() => setSceneIndex(value => value + 1)}
                        disabled={sceneIndex === STREET_IMAGE_DEMO_SCENES.length - 1}
                    >
                        Next →
                    </button>
                </footer>
            </section>
        </div>
    )
}
