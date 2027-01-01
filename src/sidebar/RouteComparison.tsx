import { Path } from '@/api/graphhopper'
import { PublicReport } from '@/observations/observationTypes'
import { scoreRouteFromCommunityReports } from '@/observations/phaseTwoIntelligence'
import { SetSelectedPath } from '@/actions/Actions'
import Dispatcher from '@/stores/Dispatcher'
import { metersToText, milliSecondsToText } from '@/Converters'
import { ApiImpl } from '@/api/Api'
import { useContext } from 'react'
import { SettingsContext } from '@/contexts/SettingsContext'
import styles from './RouteComparison.module.css'

export default function RouteComparison({
    paths,
    selectedPath,
    reports,
    profile,
}: {
    paths: Path[]
    selectedPath: Path
    reports: PublicReport[]
    profile: string
}) {
    const settings = useContext(SettingsContext)
    if (paths.length < 2) return null
    const mode = ApiImpl.isFootLike(profile) ? 'walking' : profile.replace(/_/g, ' ')
    return (
        <section className={styles.comparison} aria-labelledby="route-comparison-title">
            <header>
                <div>
                    <span>FIELD NOTE · ROUTE OPTIONS</span>
                    <h2 id="route-comparison-title">Compare {mode} routes</h2>
                </div>
                <small>{paths.length} alternatives</small>
            </header>
            <div className={styles.cards} role="list" aria-label={`${paths.length} ${mode} route alternatives`}>
                {paths.map((path, index) => {
                    const score = scoreRouteFromCommunityReports(path.points.coordinates, reports)
                    const selected = path === selectedPath
                    return (
                        <button
                            key={`${path.distance}-${path.time}`}
                            type="button"
                            role="listitem"
                            aria-pressed={selected}
                            aria-label={`Route ${index + 1}, ${milliSecondsToText(path.time)}, ${metersToText(path.distance, settings.showDistanceInMiles)}, ${score.label}, ${score.nearbyCount} nearby observations${selected ? ', selected' : ''}`}
                            className={`${styles.card} ${selected ? styles.selected : ''}`}
                            onClick={() => Dispatcher.dispatch(new SetSelectedPath(path))}
                        >
                            <span className={styles.routeNumber}>
                                Route {index + 1}
                                {selected && <b>Selected</b>}
                            </span>
                            <strong>{milliSecondsToText(path.time)}</strong>
                            <span>{metersToText(path.distance, settings.showDistanceInMiles)}</span>
                            <span className={styles.evidence}>
                                {score.label}
                                {score.score === null ? '' : ` · ${score.score}/100`}
                            </span>
                            <small>
                                {score.nearbyCount} nearby observation{score.nearbyCount === 1 ? '' : 's'}
                            </small>
                        </button>
                    )
                })}
            </div>
            <p>Community evidence describes current observations—not a safety assessment.</p>
        </section>
    )
}
