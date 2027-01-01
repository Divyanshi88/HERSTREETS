import { Feature, Map as OlMap, Overlay } from 'ol'
import Control from 'ol/control/Control'
import { boundingExtent } from 'ol/extent'
import Point from 'ol/geom/Point'
import VectorLayer from 'ol/layer/Vector'
import { fromLonLat } from 'ol/proj'
import Cluster from 'ol/source/Cluster'
import VectorSource from 'ol/source/Vector'
import { Circle as CircleStyle, Fill, Stroke, Style, Text } from 'ol/style'
import { Fragment, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useMediaQuery } from 'react-responsive'
import { getMyReportResponse, listPublicReports, respondToReport } from '@/observations/observationService'
import { PublicReport, ReportResponse } from '@/observations/observationTypes'
import { modelReportConfidence, summarizeRecentConditions } from '@/observations/reportIntelligence'
import { analyzeReportTrends } from '@/observations/phaseTwoIntelligence'
import { focusPublicReports } from './PublicReportsFocus'
import { filterPublicReports, getPublicReportCategoryOptions, PublicReportTimeFilter } from './PublicReportsFilters'
import styles from './PublicReportsLayer.module.css'
import { getDemoObservations } from '@/demo/demoObservations'

interface PublicReportsLayerProps {
    map: OlMap
    enabled: boolean
    refreshKey: number
    demoMode?: boolean
    hideFilters?: boolean
    onExitDemo?: () => void
    onReportsChange?: (reports: PublicReport[]) => void
}

const markerStyle = new Style({
    image: new CircleStyle({
        radius: 10,
        fill: new Fill({ color: '#ef547c' }),
        stroke: new Stroke({ color: '#fffaf7', width: 3 }),
    }),
    zIndex: 8,
})

const demoMarkerStyle = new Style({
    image: new CircleStyle({
        radius: 11,
        fill: new Fill({ color: '#fffaf7' }),
        stroke: new Stroke({ color: '#7b3f72', width: 4 }),
    }),
    zIndex: 9,
})

const clusterStyles = new Map<number, Style>()

function getClusterStyle(size: number): Style {
    const bucket = size > 99 ? 100 : size
    const cached = clusterStyles.get(bucket)
    if (cached) return cached
    const style = new Style({
        image: new CircleStyle({
            radius: size > 99 ? 18 : size > 9 ? 16 : 14,
            fill: new Fill({ color: '#7b3f72' }),
            stroke: new Stroke({ color: '#fffaf7', width: 3 }),
        }),
        text: new Text({
            text: size > 99 ? '99+' : String(size),
            fill: new Fill({ color: '#fffaf7' }),
            font: '700 12px Inter, sans-serif',
        }),
        zIndex: 10,
    })
    clusterStyles.set(bucket, style)
    return style
}

function formatObservedAt(value: string): string {
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? 'Recently observed' : `Observed ${date.toLocaleString()}`
}

export default function PublicReportsLayer({
    map,
    enabled,
    refreshKey,
    demoMode = false,
    hideFilters = false,
    onExitDemo,
    onReportsChange,
}: PublicReportsLayerProps) {
    const [reports, setReports] = useState<PublicReport[]>([])
    const [selected, setSelected] = useState<PublicReport | null>(null)
    const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading')
    const [filtersOpen, setFiltersOpen] = useState(false)
    // On a phone the card would cover the map, so it stays one line until it is opened.
    const isSmallScreen = useMediaQuery({ query: '(max-width: 56rem)' })
    const [cardOpen, setCardOpen] = useState(false)
    const showDetails = !isSmallScreen || cardOpen
    const [categorySlug, setCategorySlug] = useState('')
    const [timeOfDay, setTimeOfDay] = useState<PublicReportTimeFilter>('')
    const [myResponse, setMyResponse] = useState<ReportResponse | null>(null)
    const [responseState, setResponseState] = useState<'idle' | 'saving'>('idle')
    const [responseMessage, setResponseMessage] = useState('')
    const popupElement = useMemo(() => document.createElement('div'), [])
    const controlElement = useMemo(() => {
        const element = document.createElement('div')
        element.className = `${styles.observationControl} ol-unselectable ol-control`
        return element
    }, [])
    const observationControl = useMemo(() => new Control({ element: controlElement }), [controlElement])
    const popupOverlay = useMemo(
        () =>
            new Overlay({
                element: popupElement,
                positioning: 'bottom-center',
                autoPan: false,
            }),
        [popupElement],
    )
    const pointSource = useMemo(() => new VectorSource(), [])
    const clusterSource = useMemo(
        () => new Cluster({ distance: 44, minDistance: 12, source: pointSource }),
        [pointSource],
    )
    const layer = useMemo(
        () =>
            new VectorLayer({
                source: clusterSource,
                style: feature => {
                    const members = feature.get('features') as Feature[] | undefined
                    if (!members || members.length !== 1) return getClusterStyle(members?.length ?? 0)
                    return (members[0].get('publicReport') as PublicReport | undefined)?.source === 'demo'
                        ? demoMarkerStyle
                        : markerStyle
                },
                zIndex: 7,
                properties: { name: 'HerStreet public observations' },
            }),
        [clusterSource],
    )
    const filteredReports = useMemo(
        () => filterPublicReports(reports, { categorySlug, timeOfDay }),
        [categorySlug, reports, timeOfDay],
    )
    const categoryOptions = useMemo(() => getPublicReportCategoryOptions(reports), [reports])
    const activeFilterCount = Number(Boolean(categorySlug)) + Number(Boolean(timeOfDay))
    const conditionsSummary = useMemo(() => summarizeRecentConditions(filteredReports), [filteredReports])
    const trendAnalysis = useMemo(() => analyzeReportTrends(filteredReports), [filteredReports])
    const selectedConfidence = useMemo(() => (selected ? modelReportConfidence(selected) : null), [selected])
    const [hasFocusedDemo, setHasFocusedDemo] = useState(false)

    useEffect(() => {
        if (!enabled) return
        map.addLayer(layer)
        map.addOverlay(popupOverlay)
        map.addControl(observationControl)
        return () => {
            map.removeControl(observationControl)
            map.removeOverlay(popupOverlay)
            map.removeLayer(layer)
        }
    }, [enabled, layer, map, observationControl, popupOverlay])

    useEffect(() => {
        controlElement.style.display = hideFilters ? 'none' : ''
    }, [controlElement, hideFilters])

    useEffect(() => {
        if (!enabled) return
        let active = true
        setLoadState('loading')

        const reportPromise = demoMode ? Promise.resolve(getDemoObservations()) : listPublicReports()
        reportPromise
            .then(publicReports => {
                if (!active) return
                setReports(publicReports)
                onReportsChange?.(publicReports)
                setLoadState('ready')
                setSelected(current =>
                    current ? (publicReports.find(report => report.id === current.id) ?? null) : null,
                )
            })
            .catch(loadError => {
                if (!active) return
                setReports([])
                onReportsChange?.([])
                setLoadState('error')
                console.error(loadError instanceof Error ? loadError.message : 'Unable to load public observations.')
            })

        return () => {
            active = false
        }
    }, [demoMode, enabled, onReportsChange, refreshKey])

    useEffect(() => {
        if (!demoMode) setHasFocusedDemo(false)
    }, [demoMode])

    useEffect(() => {
        pointSource.clear()
        pointSource.addFeatures(
            filteredReports.map(report => {
                const feature = new Feature({
                    geometry: new Point(fromLonLat([report.longitude, report.latitude])),
                })
                feature.setId(report.id)
                feature.set('publicReport', report)
                return feature
            }),
        )
    }, [filteredReports, pointSource])

    useEffect(() => {
        if (!demoMode || hasFocusedDemo || loadState !== 'ready' || filteredReports.length === 0) return
        const frame = window.requestAnimationFrame(() => {
            if (focusPublicReports(map, pointSource)) setHasFocusedDemo(true)
        })
        return () => window.cancelAnimationFrame(frame)
    }, [demoMode, filteredReports.length, hasFocusedDemo, loadState, map, pointSource])

    useEffect(() => {
        if (selected && !filteredReports.some(report => report.id === selected.id)) setSelected(null)
    }, [filteredReports, selected])

    useEffect(() => {
        if (!enabled) return
        const onMapClick = (event: { pixel: number[] }) => {
            const cluster = map.forEachFeatureAtPixel(event.pixel, candidate =>
                candidate.get('features') ? candidate : undefined,
            )
            const members = cluster?.get('features') as Feature[] | undefined
            if (!members?.length) {
                setSelected(null)
            } else if (members.length === 1) {
                setSelected((members[0].get('publicReport') as PublicReport | undefined) ?? null)
            } else {
                setSelected(null)
                map.getView().fit(
                    boundingExtent(members.map(member => (member.getGeometry() as Point).getCoordinates())),
                    { padding: [112, 72, 112, 72], maxZoom: 17, duration: 450 },
                )
            }
        }
        map.on('singleclick', onMapClick)
        return () => map.un('singleclick', onMapClick)
    }, [enabled, map])

    useEffect(() => {
        popupOverlay.setPosition(selected ? fromLonLat([selected.longitude, selected.latitude]) : undefined)
    }, [popupOverlay, selected])

    useEffect(() => {
        let active = true
        setMyResponse(null)
        setResponseMessage('')
        if (!selected || selected.source === 'demo') return

        getMyReportResponse(selected.id)
            .then(response => active && setMyResponse(response))
            .catch(() => active && setResponseMessage('Your previous response could not be loaded.'))

        return () => {
            active = false
        }
    }, [selected?.id])

    const countLabel = activeFilterCount
        ? `${filteredReports.length} of ${reports.length} ${demoMode ? 'demo' : 'community'} observations`
        : `${reports.length} ${demoMode ? 'demo' : 'community'} ${reports.length === 1 ? 'observation' : 'observations'}`
    const isFocusDisabled = loadState !== 'ready' || filteredReports.length === 0
    const clearFilters = () => {
        setCategorySlug('')
        setTimeOfDay('')
    }
    const saveResponse = async (response: ReportResponse) => {
        if (!selected || responseState === 'saving') return
        setResponseState('saving')
        setResponseMessage('')
        try {
            const result = await respondToReport(selected.id, response)
            const updated = {
                ...selected,
                confirmationCount: result.confirmationCount,
                disagreementCount: result.disagreementCount,
            }
            setMyResponse(result.currentResponse)
            setSelected(updated)
            setReports(current => current.map(report => (report.id === updated.id ? updated : report)))
            setResponseMessage(
                response === 'confirmed' ? 'Thanks for confirming.' : 'Thanks. We marked this as changed.',
            )
        } catch (responseError) {
            setResponseMessage(responseError instanceof Error ? responseError.message : 'Unable to save your response.')
        } finally {
            setResponseState('idle')
        }
    }

    const summary = (
        <>
            <span className={styles.motif} aria-hidden="true">
                ✿
            </span>
            <span className={styles.countLabel} aria-live="polite">
                {loadState === 'loading'
                    ? `Finding ${demoMode ? 'demo' : 'community'} observations…`
                    : loadState === 'error'
                      ? 'Observations unavailable'
                      : reports.length === 0
                        ? 'No observations nearby yet'
                        : activeFilterCount && filteredReports.length === 0
                          ? 'No observations match'
                          : countLabel}
            </span>
        </>
    )

    return (
        <Fragment>
            {createPortal(
                <section
                    className={`${styles.filterCard} ${demoMode ? styles.demoCard : ''}`}
                    aria-label={`${demoMode ? 'Demo' : 'Community'} observation filters`}
                >
                    {demoMode ? (
                        <div className={styles.demoBanner}>
                            <span>
                                <strong>Demo data</strong> · fictional, not live reports
                            </span>
                            <button type="button" onClick={onExitDemo}>
                                Exit demo
                            </button>
                        </div>
                    ) : null}
                    {isSmallScreen ? (
                        <button
                            className={styles.summaryRow}
                            type="button"
                            aria-expanded={cardOpen}
                            onClick={() => setCardOpen(open => !open)}
                        >
                            {summary}
                            <span className={styles.cardChevron} aria-hidden="true">
                                {cardOpen ? '−' : '+'}
                            </span>
                        </button>
                    ) : (
                        <div className={styles.summaryRow}>{summary}</div>
                    )}
                    {showDetails ? (
                        <>
                            <button
                                className={styles.filterToggle}
                                type="button"
                                aria-expanded={filtersOpen}
                                aria-controls="community-observation-filter-fields"
                                onClick={() => setFiltersOpen(open => !open)}
                            >
                                <span>Filters{activeFilterCount ? ` · ${activeFilterCount} active` : ''}</span>
                                <span aria-hidden="true">{filtersOpen ? '−' : '+'}</span>
                            </button>
                            {filtersOpen ? (
                                <div className={styles.filterFields} id="community-observation-filter-fields">
                                    <label>
                                        <span>Category</span>
                                        <select
                                            value={categorySlug}
                                            onChange={event => setCategorySlug(event.target.value)}
                                        >
                                            <option value="">All categories</option>
                                            {categoryOptions.map(option => (
                                                <option value={option.slug} key={option.slug}>
                                                    {option.name}
                                                </option>
                                            ))}
                                        </select>
                                    </label>
                                    <label>
                                        <span>Time</span>
                                        <select
                                            value={timeOfDay}
                                            onChange={event =>
                                                setTimeOfDay(event.target.value as PublicReportTimeFilter)
                                            }
                                        >
                                            <option value="">Any time</option>
                                            <option value="morning">Morning</option>
                                            <option value="afternoon">Afternoon</option>
                                            <option value="evening">Evening</option>
                                            <option value="night">Night</option>
                                        </select>
                                    </label>
                                    <div className={styles.conditionsSummary} role="status">
                                        <strong>Recent conditions</strong>
                                        <p>{conditionsSummary}</p>
                                        <p className={styles.trendLine}>
                                            <span aria-hidden="true">
                                                {trendAnalysis.direction === 'rising'
                                                    ? '↗'
                                                    : trendAnalysis.direction === 'falling'
                                                      ? '↘'
                                                      : '→'}
                                            </span>{' '}
                                            {trendAnalysis.summary}
                                        </p>
                                        <small>Generated from active, approved public observations in this view.</small>
                                    </div>
                                </div>
                            ) : null}
                            <div className={`${styles.footerRow} ${activeFilterCount ? '' : styles.footerRowSingle}`}>
                                {activeFilterCount ? (
                                    <button className={styles.clearButton} type="button" onClick={clearFilters}>
                                        Clear filters
                                    </button>
                                ) : null}
                                <button
                                    className={styles.focusButton}
                                    type="button"
                                    onClick={() => focusPublicReports(map, pointSource)}
                                    disabled={isFocusDisabled}
                                    aria-label={
                                        isFocusDisabled
                                            ? 'No matching observations to show on the map'
                                            : `Show ${countLabel} on the map`
                                    }
                                >
                                    Show on map <span aria-hidden="true">↗</span>
                                </button>
                            </div>
                        </>
                    ) : null}
                </section>,
                controlElement,
            )}
            {createPortal(
                selected ? (
                    <article className={styles.popup} aria-label="Public observation details">
                        <button
                            className={styles.close}
                            type="button"
                            onClick={() => setSelected(null)}
                            aria-label="Close"
                        >
                            ×
                        </button>
                        <p className={styles.kicker}>{selected.categoryName}</p>
                        <h3>{selected.observationName}</h3>
                        {selected.source === 'demo' ? (
                            <p className={styles.demoNotice}>Demo data — fictional, not a live report</p>
                        ) : null}
                        {selected.publicLocationLabel ? (
                            <p className={styles.location}>{selected.publicLocationLabel}</p>
                        ) : null}
                        {selected.comment ? <p className={styles.comment}>{selected.comment}</p> : null}
                        <p className={styles.meta}>
                            {formatObservedAt(selected.observedAt)} · {selected.confirmationCount} confirmations ·{' '}
                            {selected.disagreementCount} changed
                        </p>
                        {selectedConfidence ? (
                            <details className={styles.confidenceCard}>
                                <summary>
                                    Evidence confidence: {selectedConfidence.label} · {selectedConfidence.score}/100
                                </summary>
                                <ul>
                                    {selectedConfidence.factors.map(factor => (
                                        <li key={factor}>{factor}</li>
                                    ))}
                                </ul>
                                <p>This score explains supporting evidence; it does not measure personal safety.</p>
                            </details>
                        ) : null}
                        {selected.source === 'community' ? (
                            <div className={styles.responseActions} aria-label="Respond to this observation">
                                <button
                                    className={myResponse === 'confirmed' ? styles.responseActive : undefined}
                                    type="button"
                                    onClick={() => saveResponse('confirmed')}
                                    disabled={responseState === 'saving'}
                                    aria-pressed={myResponse === 'confirmed'}
                                >
                                    I also observed this
                                </button>
                                <button
                                    className={myResponse === 'changed' ? styles.responseActive : undefined}
                                    type="button"
                                    onClick={() => saveResponse('changed')}
                                    disabled={responseState === 'saving'}
                                    aria-pressed={myResponse === 'changed'}
                                >
                                    Conditions changed
                                </button>
                            </div>
                        ) : null}
                        {responseMessage ? (
                            <p className={styles.responseMessage} role="status">
                                {responseMessage}
                            </p>
                        ) : null}
                        <p className={styles.privacy}>Approximate public location—not a safety guarantee.</p>
                    </article>
                ) : null,
                popupElement,
            )}
        </Fragment>
    )
}
