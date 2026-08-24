import { DEMO_OBSERVATION_COUNT, getDemoObservations } from '@/demo/demoObservations'

describe('demo observations', () => {
    it('creates stable, explicitly fictional reports without community identities', () => {
        const now = new Date('2026-08-22T12:00:00.000Z')
        const reports = getDemoObservations(now)

        expect(reports).toHaveLength(DEMO_OBSERVATION_COUNT)
        expect(reports.every(report => report.source === 'demo')).toBe(true)
        expect(reports.every(report => report.id.startsWith('demo-observation-'))).toBe(true)
        expect(new Set(reports.map(report => report.id))).toHaveProperty('size', DEMO_OBSERVATION_COUNT)
        expect(new Set(reports.map(report => `${report.latitude},${report.longitude}`))).toHaveProperty(
            'size',
            DEMO_OBSERVATION_COUNT,
        )
        expect(new Set(reports.map(report => report.categorySlug))).toEqual(
            new Set(['lighting', 'activity', 'accessibility', 'transport', 'obstacles']),
        )
        expect(
            reports.reduce<Record<string, number>>((counts, report) => {
                counts[report.categorySlug] = (counts[report.categorySlug] ?? 0) + 1
                return counts
            }, {}),
        ).toEqual({ lighting: 20, activity: 20, accessibility: 20, transport: 20, obstacles: 20 })
        expect(reports.every(report => new Date(report.observedAt) < now)).toBe(true)
    })
})
