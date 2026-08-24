import { PublicReport, ReportCategory } from './observationTypes'

export interface ClassificationSuggestion {
    categoryId: string
    categoryName: string
    valueId: string
    valueName: string
    reason: string
}

export interface DuplicateMatch {
    report: PublicReport
    distanceMetres: number
}

export interface ReportConfidence {
    score: number
    label: 'Limited' | 'Developing' | 'Strong'
    factors: string[]
}

const keywordAliases: Record<string, string[]> = {
    lighting_visibility: ['light', 'dark', 'lamp', 'visibility', 'shadow'],
    poorly_lit: ['dark', 'poor light', 'no light', 'unlit', 'lamp broken'],
    partially_lit: ['dim', 'partial light', 'some light'],
    well_lit: ['bright', 'well lit', 'good light'],
    street_activity: ['crowd', 'busy', 'quiet', 'isolated', 'people', 'shops'],
    isolated: ['isolated', 'alone', 'empty street', 'deserted'],
    quiet: ['quiet', 'few people'],
    busy: ['busy', 'crowded', 'many people'],
    transport_access: ['bus', 'taxi', 'auto', 'airport', 'transport', 'pickup'],
    walking_conditions: ['pavement', 'footpath', 'crossing', 'traffic', 'construction', 'wheelchair', 'stroller'],
    broken_missing_pavement: ['broken pavement', 'no pavement', 'broken footpath', 'pothole'],
    difficult_crossing: ['difficult crossing', 'unsafe crossing', 'cannot cross'],
    construction_obstruction: ['construction', 'blocked', 'obstruction', 'barrier'],
    essential_help_nearby: ['hospital', 'clinic', 'pharmacy', 'police', 'petrol'],
    public_community_places: ['park', 'toilet', 'water', 'seating', 'worship'],
}

function searchableTerms(slug: string, displayName: string): string[] {
    return [slug.replace(/_/g, ' '), displayName.toLowerCase(), ...(keywordAliases[slug] ?? [])]
}

export function suggestReportClassification(
    text: string,
    categories: ReportCategory[],
): ClassificationSuggestion | null {
    const normalized = text.trim().toLowerCase()
    if (normalized.length < 3) return null

    let best: { category: ReportCategory; valueId: string; valueName: string; score: number; term: string } | null =
        null

    for (const category of categories) {
        const categoryHits = searchableTerms(category.slug, category.displayName).filter(term =>
            normalized.includes(term),
        )
        for (const value of category.values) {
            const valueHits = searchableTerms(value.slug, value.displayName).filter(term => normalized.includes(term))
            const score = valueHits.length * 3 + categoryHits.length
            if (score > 0 && (!best || score > best.score)) {
                best = {
                    category,
                    valueId: value.id,
                    valueName: value.displayName,
                    score,
                    term: valueHits[0] ?? categoryHits[0],
                }
            }
        }
    }

    if (!best) return null
    const match = best as NonNullable<typeof best>
    return {
        categoryId: match.category.id,
        categoryName: match.category.displayName,
        valueId: match.valueId,
        valueName: match.valueName,
        reason: `Matched “${match.term}” in your note. Please confirm before submitting.`,
    }
}

function distanceMetres(latitudeA: number, longitudeA: number, latitudeB: number, longitudeB: number): number {
    const radians = (degrees: number) => (degrees * Math.PI) / 180
    const latitudeDelta = radians(latitudeB - latitudeA)
    const longitudeDelta = radians(longitudeB - longitudeA)
    const a =
        Math.sin(latitudeDelta / 2) ** 2 +
        Math.cos(radians(latitudeA)) * Math.cos(radians(latitudeB)) * Math.sin(longitudeDelta / 2) ** 2
    return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export function findDuplicateReports(
    reports: PublicReport[],
    valueId: string,
    latitude: number,
    longitude: number,
    maximumDistanceMetres = 250,
): DuplicateMatch[] {
    return reports
        .filter(report => report.valueId === valueId && report.source === 'community')
        .map(report => ({
            report,
            distanceMetres: Math.round(distanceMetres(latitude, longitude, report.latitude, report.longitude)),
        }))
        .filter(match => match.distanceMetres <= maximumDistanceMetres)
        .sort((a, b) => a.distanceMetres - b.distanceMetres || b.report.confirmationCount - a.report.confirmationCount)
        .slice(0, 3)
}

export function modelReportConfidence(report: PublicReport, now = new Date()): ReportConfidence {
    const observedAt = new Date(report.observedAt).getTime()
    const expiresAt = new Date(report.expiresAt).getTime()
    const nowTime = now.getTime()
    const lifetime = Math.max(1, expiresAt - observedAt)
    const freshness = Math.max(0, Math.min(1, (expiresAt - nowTime) / lifetime))
    const verificationBoost =
        report.verificationStatus === 'verified' || report.verificationStatus === 'community_confirmed' ? 0.14 : 0
    const responseSignal =
        Math.min(0.24, report.confirmationCount * 0.06) - Math.min(0.3, report.disagreementCount * 0.1)
    const score = Math.round(
        Math.max(
            0.05,
            Math.min(0.98, report.confidenceBase * 0.45 + freshness * 0.25 + verificationBoost + responseSignal),
        ) * 100,
    )
    const factors = [
        freshness > 0.66 ? 'Recently observed' : freshness > 0.25 ? 'Still within its active period' : 'Near expiry',
        report.confirmationCount > 0
            ? `${report.confirmationCount} community confirmation${report.confirmationCount === 1 ? '' : 's'}`
            : 'No community confirmations yet',
    ]
    if (report.disagreementCount > 0)
        factors.push(
            `${report.disagreementCount} report${report.disagreementCount === 1 ? '' : 's'} that conditions changed`,
        )
    if (verificationBoost) factors.push('Verification signal included')

    return { score, label: score >= 75 ? 'Strong' : score >= 50 ? 'Developing' : 'Limited', factors }
}

export function summarizeRecentConditions(reports: PublicReport[]): string {
    if (reports.length === 0) return 'No active community observations match this view yet.'

    const categoryCounts = new Map<string, number>()
    reports.forEach(report =>
        categoryCounts.set(report.categoryName, (categoryCounts.get(report.categoryName) ?? 0) + 1),
    )
    const leading = [...categoryCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 2)
    const confirmed = reports.filter(report => modelReportConfidence(report).score >= 75).length
    const categoryText = leading.map(([name, count]) => `${count} ${name.toLowerCase()}`).join(' and ')
    return `${reports.length} active observation${reports.length === 1 ? '' : 's'} in this view, led by ${categoryText}. ${confirmed} ${confirmed === 1 ? 'has' : 'have'} strong supporting signals.`
}
