import { Position } from 'geojson'
import { PublicReport } from './observationTypes'
import { modelReportConfidence } from './reportIntelligence'

export interface SuspiciousSignal {
    code: 'duplicate_text' | 'personal_information' | 'excessive_caps'
    label: string
    detail: string
    severity: 'review' | 'high'
}

export interface TrendAnalysis {
    direction: 'rising' | 'steady' | 'falling'
    recentCount: number
    previousCount: number
    summary: string
}

export interface CommunityRouteScore {
    /** Null when no observation is near the route: missing evidence is not a low score. */
    score: number | null
    label: 'Not enough evidence' | 'Limited evidence' | 'Mixed evidence' | 'More supporting evidence'
    nearbyCount: number
    positiveCount: number
    concernCount: number
    explanation: string
}

interface ModerationSignalReport {
    id: string
    comment: string | null
}

function normalizeNote(note: string | null): string {
    return (note ?? '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
}

export function detectSuspiciousReportSignals(
    report: ModerationSignalReport,
    reports: ModerationSignalReport[],
): SuspiciousSignal[] {
    const signals: SuspiciousSignal[] = []
    const note = report.comment?.trim() ?? ''
    const normalized = normalizeNote(note)

    if (
        normalized.length >= 12 &&
        reports.some(candidate => candidate.id !== report.id && normalizeNote(candidate.comment) === normalized)
    ) {
        signals.push({
            code: 'duplicate_text',
            label: 'Repeated note',
            detail: 'The same public note appears on another item in this loaded queue.',
            severity: 'review',
        })
    }
    if (/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/i.test(note) || /(?:\+?\d[\s-]?){8,}/.test(note)) {
        signals.push({
            code: 'personal_information',
            label: 'Possible personal information',
            detail: 'The note may contain an email address or phone number. Review before publication.',
            severity: 'high',
        })
    }
    const letters = note.replace(/[^a-z]/gi, '')
    if (letters.length >= 10 && letters === letters.toUpperCase()) {
        signals.push({
            code: 'excessive_caps',
            label: 'Unusual text pattern',
            detail: 'Most of the note uses capital letters. This is only a review prompt, not proof of abuse.',
            severity: 'review',
        })
    }
    return signals
}

export function analyzeReportTrends(reports: PublicReport[], now = new Date()): TrendAnalysis {
    const nowTime = now.getTime()
    const day = 24 * 60 * 60 * 1000
    const recentCount = reports.filter(report => {
        const observed = new Date(report.observedAt).getTime()
        return observed > nowTime - day && observed <= nowTime
    }).length
    const previousCount = reports.filter(report => {
        const observed = new Date(report.observedAt).getTime()
        return observed > nowTime - day * 2 && observed <= nowTime - day
    }).length
    const change = recentCount - previousCount
    const direction = Math.abs(change) <= 1 ? 'steady' : change > 0 ? 'rising' : 'falling'
    const summary =
        direction === 'steady'
            ? `Activity is steady: ${recentCount} observation${recentCount === 1 ? '' : 's'} in the latest 24 hours.`
            : `${recentCount} observation${recentCount === 1 ? '' : 's'} in the latest 24 hours, ${
                  direction === 'rising' ? 'up' : 'down'
              } from ${previousCount} in the previous day.`
    return { direction, recentCount, previousCount, summary }
}

const positiveObservations = new Set([
    'well_lit',
    'clear_visibility',
    'busy',
    'moderately_active',
    'shops_facilities_open',
    'good_pavement',
    'walkable_transport_connection',
    'bus_availability',
    'taxi_auto_availability',
    'hospital_clinic',
    'pharmacy',
    'police_emergency_facility',
    'well-lit',
    'shop-lighting',
    'active-street',
    'steady-footfall',
    'shops-open',
    'wide-pavement',
    'step-free',
    'kerb-ramp',
    'bus-stop-nearby',
    'metro-nearby',
    'auto-stand',
])

const concernObservations = new Set([
    'poorly_lit',
    'obstructed_visibility',
    'isolated',
    'broken_missing_pavement',
    'difficult_crossing',
    'heavy_traffic',
    'construction_obstruction',
    'dim-lighting',
    'quiet-stretch',
    'blocked-pavement',
    'uneven-pavement',
    'construction',
    'waterlogging',
])

const METRES_PER_DEGREE = (6371000 * Math.PI) / 180

/** Shortest distance from a report to the route line, including the stretches between its stored points. */
function distanceToRouteMetres(coordinates: Position[], report: PublicReport): number {
    // Project onto a flat plane centred on the report, which is accurate at the few hundred metres we care about.
    const metresPerLongitude = METRES_PER_DEGREE * Math.cos((report.latitude * Math.PI) / 180)
    const project = (point: Position): [number, number] => {
        const longitudeDelta = ((((point[0] - report.longitude + 180) % 360) + 360) % 360) - 180
        return [longitudeDelta * metresPerLongitude, (point[1] - report.latitude) * METRES_PER_DEGREE]
    }

    let [startX, startY] = project(coordinates[0])
    let closest = Math.hypot(startX, startY)
    for (let index = 1; index < coordinates.length; index++) {
        const [endX, endY] = project(coordinates[index])
        const deltaX = endX - startX
        const deltaY = endY - startY
        const lengthSquared = deltaX * deltaX + deltaY * deltaY
        const along = lengthSquared ? Math.max(0, Math.min(1, -(startX * deltaX + startY * deltaY) / lengthSquared)) : 0
        closest = Math.min(closest, Math.hypot(startX + along * deltaX, startY + along * deltaY))
        startX = endX
        startY = endY
    }
    return closest
}

export function findReportsNearRoute(
    coordinates: Position[],
    reports: PublicReport[],
    maximumDistanceMetres = 250,
): PublicReport[] {
    if (coordinates.length === 0) return []
    return reports.filter(report => distanceToRouteMetres(coordinates, report) <= maximumDistanceMetres)
}

export function scoreRouteFromCommunityReports(
    coordinates: Position[],
    reports: PublicReport[],
    maximumDistanceMetres = 250,
): CommunityRouteScore {
    if (coordinates.length === 0) {
        return {
            score: null,
            label: 'Not enough evidence',
            nearbyCount: 0,
            positiveCount: 0,
            concernCount: 0,
            explanation: 'Choose a route to compare it with active community observations.',
        }
    }

    const nearby = findReportsNearRoute(coordinates, reports, maximumDistanceMetres)
    if (nearby.length === 0) {
        return {
            score: null,
            label: 'Not enough evidence',
            nearbyCount: 0,
            positiveCount: 0,
            concernCount: 0,
            explanation: 'No active community observations are close enough to assess this route yet.',
        }
    }

    const positive = nearby.filter(report => positiveObservations.has(report.observationSlug))
    const concerns = nearby.filter(report => concernObservations.has(report.observationSlug))
    const evidence = nearby.reduce((total, report) => total + modelReportConfidence(report).score / 100, 0)
    const weightedPositive = positive.reduce((total, report) => total + modelReportConfidence(report).score / 100, 0)
    const weightedConcerns = concerns.reduce((total, report) => total + modelReportConfidence(report).score / 100, 0)
    const score = Math.round(
        Math.max(10, Math.min(95, 50 + weightedPositive * 10 - weightedConcerns * 12 + Math.min(12, evidence * 2))),
    )
    const label = nearby.length < 2 ? 'Limited evidence' : score >= 68 ? 'More supporting evidence' : 'Mixed evidence'
    const explanation = `${nearby.length} active observation${nearby.length === 1 ? '' : 's'} near this route: ${positive.length} supporting and ${concerns.length} concern signal${concerns.length === 1 ? '' : 's'}.`

    return {
        score,
        label,
        nearbyCount: nearby.length,
        positiveCount: positive.length,
        concernCount: concerns.length,
        explanation,
    }
}
