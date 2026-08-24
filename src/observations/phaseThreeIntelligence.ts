import { Position } from 'geojson'
import { PublicReport } from './observationTypes'
import { scoreRouteFromCommunityReports } from './phaseTwoIntelligence'

export const FORBIDDEN_ROUTE_LANGUAGE = ['safe', 'safer', 'unsafe', 'dangerous', 'crime-free'] as const

export interface ComparableRoute {
    id: string
    coordinates: Position[]
}

export interface EvidenceExplanation {
    title: string
    summary: string
    reasons: string[]
    evidenceCount: number
    provenance: 'demo observations' | 'approved public observations'
    limitation: string
}

function distanceMetres(point: Position, report: PublicReport): number {
    const radians = (degrees: number) => (degrees * Math.PI) / 180
    const latitudeDelta = radians(report.latitude - point[1])
    const longitudeDelta = radians(report.longitude - point[0])
    const h =
        Math.sin(latitudeDelta / 2) ** 2 +
        Math.cos(radians(point[1])) * Math.cos(radians(report.latitude)) * Math.sin(longitudeDelta / 2) ** 2
    return 6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
}

function reportsNearRoute(route: ComparableRoute, reports: PublicReport[], maximumDistanceMetres = 250) {
    const interval = Math.max(1, Math.floor(route.coordinates.length / 150))
    const samples = route.coordinates.filter((_, index) => index % interval === 0)
    return reports.filter(report => samples.some(point => distanceMetres(point, report) <= maximumDistanceMetres))
}

function sentenceList(values: string[]): string {
    if (values.length < 2) return values[0] ?? ''
    return `${values.slice(0, -1).join(', ')} and ${values[values.length - 1]}`
}

export function explainRouteEvidence(
    selectedRouteId: string,
    routes: ComparableRoute[],
    reports: PublicReport[],
    source: 'demo' | 'community',
    now = new Date(),
): EvidenceExplanation {
    const selected = routes.find(route => route.id === selectedRouteId)
    const provenance = source === 'demo' ? 'demo observations' : 'approved public observations'
    const limitation =
        'This explains current public evidence near the routes. It is not a safety assessment and cannot predict what you will experience.'

    if (!selected) {
        return {
            title: 'Evidence explanation unavailable',
            summary: 'Choose a route to see how its nearby public observations compare.',
            reasons: ['No route is selected.'],
            evidenceCount: 0,
            provenance,
            limitation,
        }
    }

    const selectedReports = reportsNearRoute(selected, reports)
    const selectedScore = scoreRouteFromCommunityReports(selected.coordinates, reports)
    const alternatives = routes
        .filter(route => route.id !== selected.id)
        .map(route => ({
            route,
            reports: reportsNearRoute(route, reports),
            score: scoreRouteFromCommunityReports(route.coordinates, reports),
        }))
    const categories = Array.from(new Set(selectedReports.map(report => report.observationName))).sort()
    const confirmations = selectedReports.reduce((sum, report) => sum + report.confirmationCount, 0)
    const freshCount = selectedReports.filter(
        report => now.getTime() - new Date(report.observedAt).getTime() <= 24 * 60 * 60 * 1000,
    ).length

    if (selectedReports.length === 0) {
        return {
            title: 'Very little evidence near this route',
            summary: alternatives.length
                ? 'No current observations are close enough to this route for a grounded comparison.'
                : 'No current observations are close enough to this route, and there are no alternatives to compare.',
            reasons: ['A missing observation does not mean a condition is absent.'],
            evidenceCount: 0,
            provenance,
            limitation,
        }
    }

    const reasons: string[] = []
    if (categories.length) reasons.push(`Nearby observations include ${sentenceList(categories.slice(0, 3))}.`)
    reasons.push(
        `${selectedScore.positiveCount} supporting and ${selectedScore.concernCount} concern observation${
            selectedScore.concernCount === 1 ? '' : 's'
        } are near this route.`,
    )
    if (freshCount > 0)
        reasons.push(
            `${freshCount} of ${selectedReports.length} nearby observations were added in the latest 24 hours.`,
        )
    if (confirmations > 0)
        reasons.push(
            `People added ${confirmations} confirmation${confirmations === 1 ? '' : 's'} across this evidence.`,
        )

    let summary: string
    if (!alternatives.length) {
        summary = 'Only one route is available, so there is no route-to-route comparison.'
    } else {
        const bestAlternative = alternatives.reduce((best, current) =>
            current.score.score > best.score.score ? current : best,
        )
        const difference = selectedScore.score - bestAlternative.score.score
        summary =
            difference === 0
                ? 'The selected route and the strongest alternative have the same community-evidence score.'
                : difference > 0
                  ? `The selected route scores ${difference} points higher than the strongest alternative using current public observations.`
                  : `The strongest alternative scores ${Math.abs(difference)} points higher using current public observations.`
    }

    return {
        title: 'Why this route?',
        summary,
        reasons: reasons.slice(0, 4),
        evidenceCount: selectedReports.length,
        provenance,
        limitation,
    }
}
