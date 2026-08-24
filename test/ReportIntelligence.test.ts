import {
    findDuplicateReports,
    modelReportConfidence,
    suggestReportClassification,
    summarizeRecentConditions,
} from '@/observations/reportIntelligence'
import { PublicReport, ReportCategory } from '@/observations/observationTypes'

const categories: ReportCategory[] = [
    {
        id: 'lighting',
        slug: 'lighting_visibility',
        displayName: 'Lighting and visibility',
        values: [
            { id: 'poor', categoryId: 'lighting', slug: 'poorly_lit', displayName: 'Poorly lit', defaultTtlHours: 12 },
        ],
    },
]

const makeReport = (overrides: Partial<PublicReport> = {}): PublicReport => ({
    source: 'community',
    id: 'report-1',
    categoryId: 'lighting',
    categorySlug: 'lighting_visibility',
    categoryName: 'Lighting and visibility',
    valueId: 'poor',
    observationSlug: 'poorly_lit',
    observationName: 'Poorly lit',
    latitude: 28.6,
    longitude: 77.2,
    publicLocationLabel: null,
    comment: null,
    observedAt: '2026-08-24T08:00:00Z',
    createdAt: '2026-08-24T08:00:00Z',
    timeOfDay: 'night',
    verificationStatus: 'unverified',
    confirmationCount: 0,
    disagreementCount: 0,
    confidenceBase: 0.5,
    expiresAt: '2026-08-24T20:00:00Z',
    ...overrides,
})

describe('Phase 1 report intelligence', () => {
    it('suggests a classification while leaving the decision to the user', () => {
        expect(suggestReportClassification('The road is dark and the lamp is broken', categories)).toMatchObject({
            categoryId: 'lighting',
            valueId: 'poor',
        })
    })

    it('finds only nearby public observations with the same value', () => {
        const matches = findDuplicateReports(
            [makeReport(), makeReport({ id: 'far', latitude: 29 }), makeReport({ id: 'other', valueId: 'other' })],
            'poor',
            28.6005,
            77.2005,
        )
        expect(matches.map(match => match.report.id)).toEqual(['report-1'])
        expect(matches[0].distanceMetres).toBeLessThan(100)
    })

    it('explains a stronger confidence score when community signals support it', () => {
        const confidence = modelReportConfidence(
            makeReport({ confirmationCount: 4, verificationStatus: 'community_confirmed' }),
            new Date('2026-08-24T09:00:00Z'),
        )
        expect(confidence.label).toBe('Strong')
        expect(confidence.factors.join(' ')).toContain('4 community confirmations')
    })

    it('summarizes active conditions without claiming safety', () => {
        const summary = summarizeRecentConditions([makeReport(), makeReport({ id: 'report-2' })])
        expect(summary).toContain('2 active observations')
        expect(summary.toLowerCase()).not.toContain('safe')
    })
})
