import {
    analyzeReportTrends,
    detectSuspiciousReportSignals,
    scoreRouteFromCommunityReports,
} from '@/observations/phaseTwoIntelligence'
import { PublicReport } from '@/observations/observationTypes'

const report = (overrides: Partial<PublicReport> = {}): PublicReport => ({
    source: 'community',
    id: 'one',
    categoryId: 'c',
    categorySlug: 'lighting_visibility',
    categoryName: 'Lighting',
    valueId: 'v',
    observationSlug: 'well_lit',
    observationName: 'Well lit',
    latitude: 28.6,
    longitude: 77.2,
    publicLocationLabel: null,
    comment: null,
    observedAt: '2026-08-24T06:00:00Z',
    createdAt: '2026-08-24T06:00:00Z',
    timeOfDay: 'morning',
    verificationStatus: 'community_confirmed',
    confirmationCount: 2,
    disagreementCount: 0,
    confidenceBase: 0.7,
    expiresAt: '2026-08-25T06:00:00Z',
    ...overrides,
})

describe('Phase 2 explainable intelligence', () => {
    it('flags review signals without making a moderation decision', () => {
        const reports = [
            { id: 'one', comment: 'CALL ME ON 9876543210 NOW' },
            { id: 'two', comment: 'CALL ME ON 9876543210 NOW' },
        ]
        const signals = detectSuspiciousReportSignals(reports[0], reports)
        expect(signals.map(signal => signal.code)).toEqual(
            expect.arrayContaining(['duplicate_text', 'personal_information', 'excessive_caps']),
        )
        expect(signals.every(signal => !signal.detail.toLowerCase().includes('reject'))).toBe(true)
    })

    it('compares the latest day with the previous day', () => {
        const trends = analyzeReportTrends(
            [
                report(),
                report({ id: 'two', observedAt: '2026-08-24T05:00:00Z' }),
                report({ id: 'old', observedAt: '2026-08-22T07:00:00Z' }),
            ],
            new Date('2026-08-24T08:00:00Z'),
        )
        expect(trends).toMatchObject({ direction: 'rising', recentCount: 2, previousCount: 0 })
    })

    it('scores nearby evidence and keeps the explanation non-guaranteeing', () => {
        const result = scoreRouteFromCommunityReports(
            [
                [77.2, 28.6],
                [77.201, 28.601],
            ],
            [report(), report({ id: 'concern', observationSlug: 'poorly_lit', latitude: 28.6005 })],
        )
        expect(result.nearbyCount).toBe(2)
        expect(result.explanation).toContain('supporting')
        expect(result.explanation.toLowerCase()).not.toContain('safe')
    })

    it('gives no score to a route without nearby evidence', () => {
        const far = report({ latitude: 29 })
        for (const reports of [[], [far]]) {
            expect(scoreRouteFromCommunityReports([[77.2, 28.6]], reports)).toMatchObject({
                score: null,
                label: 'Not enough evidence',
                nearbyCount: 0,
            })
        }
        expect(scoreRouteFromCommunityReports([], [report()]).score).toBeNull()
    })

    it('measures distance to the route line, not only to its stored points', () => {
        // A straight street of roughly 2 km, stored as just its two ends.
        const street = [
            [77.19, 28.6],
            [77.21, 28.6],
        ]
        const metresNorth = (metres: number) => 28.6 + metres / 111195
        const nearbyCount = (latitude: number, longitude = 77.2) =>
            scoreRouteFromCommunityReports(street, [report({ latitude, longitude })]).nearbyCount
        expect(nearbyCount(28.6)).toBe(1)
        expect(nearbyCount(metresNorth(240))).toBe(1)
        expect(nearbyCount(metresNorth(260))).toBe(0)
        // About 490 m beyond the end of the street.
        expect(nearbyCount(28.6, 77.215)).toBe(0)
    })
})
