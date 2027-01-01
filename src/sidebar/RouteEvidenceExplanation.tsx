import { Path } from '@/api/graphhopper'
import { PublicReport } from '@/observations/observationTypes'
import { explainRouteEvidence } from '@/observations/phaseThreeIntelligence'
import { scoreRouteFromCommunityReports } from '@/observations/phaseTwoIntelligence'
import { useId, useMemo, useState } from 'react'
import { milliSecondsToText } from '@/Converters'
import styles from './RoutingResult.module.css'

export default function RouteEvidenceExplanation({
    selectedPath,
    paths,
    reports,
    source,
}: {
    selectedPath: Path
    paths: Path[]
    reports: PublicReport[]
    source: 'demo' | 'community'
}) {
    const [open, setOpen] = useState(false)
    const detailsId = `route-evidence-${useId().replace(/:/g, '')}`
    const score = useMemo(
        () => scoreRouteFromCommunityReports(selectedPath.points.coordinates, reports),
        [reports, selectedPath.points.coordinates],
    )
    const explanation = useMemo(() => {
        const comparable = paths.map((path, index) => ({ id: `route-${index}`, coordinates: path.points.coordinates }))
        return explainRouteEvidence(`route-${Math.max(0, paths.indexOf(selectedPath))}`, comparable, reports, source)
    }, [paths, reports, selectedPath, source])

    if (!selectedPath.points.coordinates.length) return null
    const selectedRouteNumber = Math.max(0, paths.indexOf(selectedPath)) + 1
    const selectedRouteLabel = `Selected route ${selectedRouteNumber} · ${milliSecondsToText(selectedPath.time)}`
    return (
        <section className={styles.communityScore} aria-label={`Community evidence for ${selectedRouteLabel}`}>
            <div className={styles.communityScoreHeader}>
                <div>
                    <span>Community route evidence</span>
                    <b className={styles.selectedRouteCue}>{selectedRouteLabel}</b>
                    <strong>
                        {score.label}
                        {score.score === null ? '' : ` · ${score.score}/100`}
                    </strong>
                </div>
                <em>{explanation.evidenceCount} nearby</em>
            </div>
            <p>{explanation.summary}</p>
            <button
                type="button"
                className={styles.explanationToggle}
                aria-expanded={open}
                aria-controls={detailsId}
                aria-label={`${open ? 'Hide explanation for' : 'Why'} ${selectedRouteLabel}`}
                onClick={() => setOpen(value => !value)}
            >
                {open ? 'Hide explanation' : 'Why this route?'} <span aria-hidden="true">{open ? '↑' : '↓'}</span>
            </button>
            {open ? (
                <div id={detailsId} className={styles.evidenceDetails}>
                    <p className={styles.evidenceLabel}>Evidence explanation · {explanation.provenance}</p>
                    <ul>
                        {explanation.reasons.map(reason => (
                            <li key={reason}>{reason}</li>
                        ))}
                    </ul>
                    <small>{explanation.limitation}</small>
                </div>
            ) : (
                <small>Evidence explanation from current public observations—not a safety assessment.</small>
            )}
        </section>
    )
}
