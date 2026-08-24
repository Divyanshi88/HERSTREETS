import { STREET_IMAGE_DEMO_SCENES } from '@/observations/streetImageDemoData'

describe('fictional street image demo manifest', () => {
    it('contains three private, locally owned scenes with the five required feature kinds', () => {
        expect(STREET_IMAGE_DEMO_SCENES).toHaveLength(3)
        const required = ['lighting', 'sidewalk', 'road condition', 'visibility', 'crowding']
        STREET_IMAGE_DEMO_SCENES.forEach(scene => {
            expect(scene.features.map(feature => feature.kind)).toEqual(required)
            expect(scene.features.every(feature => feature.confidence >= 0 && feature.confidence <= 100)).toBe(true)
            expect(scene.image).not.toMatch(/^https?:/)
            expect(scene.provenance).toBe('HerStreet generated demo illustration')
            expect(scene.license).toContain('Owned fictional demo asset')
            expect(scene.privacyHandling).toContain('No people')
            expect(scene.privacyHandling).toContain('number plates')
        })
    })
})
