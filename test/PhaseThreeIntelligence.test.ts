import { explainRouteEvidence } from '@/observations/phaseThreeIntelligence'
import { PublicReport } from '@/observations/observationTypes'

const report = (overrides: Partial<PublicReport> = {}): PublicReport => ({
    source: 'demo',
    id: 'report-1',
    categoryId: 'lighting',
    categorySlug: 'lighting',
    categoryName: 'Lighting',
    valueId: 'well-lit',
    observationSlug: 'well-lit',
    observationName: 'Well-lit stretch',
    latitude: 28.6,
    longitude: 77.2,
    publicLocationLabel: 'Approximate area',
    comment: 'RAW PRIVATE NOTE 77.2000 28.6000',
    observedAt: '2026-08-24T06:00:00Z',
    createdAt: '2026-08-24T06:00:00Z',
    timeOfDay: 'evening',
    verificationStatus: 'demo',
    confirmationCount: 3,
    disagreementCount: 0,
    confidenceBase: 0.8,
    expiresAt: '2026-08-25T06:00:00Z',
    ...overrides,
})

const route = (id: string, offset = 0) => ({ id, coordinates: [[77.2 + offset, 28.6 + offset]] })

describe('Phase 3 evidence explanations', () => {
    it('compares a selected route with alternatives using grounded aggregates', () => {
        const result = explainRouteEvidence(
            'selected',
            [route('selected'), route('other', 0.02)],
            [report(), report({ id: 'report-2', observationSlug: 'dim-lighting', latitude: 28.62, longitude: 77.22 })],
            'demo',
            new Date('2026-08-24T08:00:00Z'),
        )
        expect(result.summary).toContain('selected route scores')
        expect(result.summary).toContain('points higher')
        expect(result.reasons.join(' ')).toContain('Well-lit stretch')
        expect(result.evidenceCount).toBe(1)
        expect(result.provenance).toBe('demo observations')
    })

    it('plainly handles one route, zero evidence, and score ties', () => {
        expect(explainRouteEvidence('one', [route('one')], [report()], 'demo').summary).toContain('Only one route')
        expect(explainRouteEvidence('one', [route('one')], [], 'community').summary).toContain('no alternatives')
        expect(explainRouteEvidence('one', [route('one'), route('two')], [], 'community').evidenceCount).toBe(0)
        const tied = explainRouteEvidence('one', [route('one'), route('two')], [report()], 'demo')
        expect(tied.summary).toContain('same community-evidence score')
    })

    it('does not rank a route against alternatives that have no evidence', () => {
        const concern = report({ observationSlug: 'dim-lighting', observationName: 'Dim lighting' })
        const routes = [route('known'), route('unknown', 0.02)]
        const known = explainRouteEvidence('known', routes, [concern], 'demo')
        expect(known.summary).toContain('cannot be compared')
        expect(known.summary).not.toContain('points')
        expect(explainRouteEvidence('unknown', routes, [concern], 'demo').summary).not.toContain('points')
    })

    it('is deterministic, reports live provenance, and never leaks comments or coordinates', () => {
        const reports = [report({ source: 'community' })]
        const first = explainRouteEvidence(
            'one',
            [route('one')],
            reports,
            'community',
            new Date('2026-08-24T08:00:00Z'),
        )
        const second = explainRouteEvidence(
            'one',
            [route('one')],
            reports,
            'community',
            new Date('2026-08-24T08:00:00Z'),
        )
        expect(first).toEqual(second)
        expect(first.provenance).toBe('approved public observations')
        const text = JSON.stringify(first)
        expect(text).not.toContain('RAW PRIVATE NOTE')
        expect(text).not.toContain('77.2')
        expect(text).not.toContain('28.6')
        expect(text.toLowerCase()).not.toMatch(/\b(safe|safer|unsafe|dangerous|crime-free)\b/)
    })

    it('keeps empty live evidence explicitly labelled as approved public observations', () => {
        const result = explainRouteEvidence('one', [route('one')], [], 'community')
        expect(result.provenance).toBe('approved public observations')
        expect(result.provenance).not.toContain('demo')
    })
})
