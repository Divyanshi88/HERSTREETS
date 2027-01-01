import { useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { Map } from 'ol'
import Control from 'ol/control/Control'
import { toLonLat } from 'ol/proj'
import { Coordinate } from '@/utils'
import styles from './ObservationSpotPicker.module.css'

/** Lets people move the map under a fixed pin to choose where they noticed something. */
export default function ObservationSpotPicker({
    map,
    onPick,
    onCancel,
}: {
    map: Map
    onPick: (coordinate: Coordinate) => void
    onCancel: () => void
}) {
    // An OpenLayers control stays aligned with the map viewport, whose middle is the view centre.
    const element = useMemo(() => {
        const container = document.createElement('div')
        container.className = styles.picker
        return container
    }, [])

    useEffect(() => {
        const control = new Control({ element })
        map.addControl(control)
        return () => {
            map.removeControl(control)
        }
    }, [element, map])

    useEffect(() => {
        const onKeyDown = (event: globalThis.KeyboardEvent) => {
            if (event.key === 'Escape') onCancel()
        }
        document.addEventListener('keydown', onKeyDown)
        return () => document.removeEventListener('keydown', onKeyDown)
    }, [onCancel])

    const pick = () => {
        const center = map.getView().getCenter()
        if (!center) return
        const [lng, lat] = toLonLat(center)
        onPick({ lat, lng })
    }

    return createPortal(
        <>
            <svg className={styles.pin} viewBox="0 0 32 42" aria-hidden="true">
                <path
                    d="M16 41C16 41 30 25 30 15A14 14 0 0 0 2 15C2 25 16 41 16 41Z"
                    fill="#ef547c"
                    stroke="#fffaf7"
                    strokeWidth="2"
                />
                <circle cx="16" cy="15" r="5" fill="#fffaf7" />
            </svg>
            <section className={styles.bar} aria-label="Choose where you noticed this">
                <p role="status">Move the map so the pin marks the spot.</p>
                <div>
                    <button type="button" onClick={onCancel}>
                        Cancel
                    </button>
                    <button type="button" className={styles.confirm} onClick={pick} autoFocus>
                        Use this spot
                    </button>
                </div>
            </section>
        </>,
        element,
    )
}
