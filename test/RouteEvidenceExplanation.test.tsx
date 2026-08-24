import React from 'react'
import { act } from 'react-dom/test-utils'
import { createRoot } from 'react-dom/client'
import { Path } from '@/api/graphhopper'
import RouteEvidenceExplanation from '@/sidebar/RouteEvidenceExplanation'
import { PublicReport } from '@/observations/observationTypes'

const path = (coordinates: number[][]) => ({ points: { coordinates }, time: 600000 }) as Path
const report = {
    source: 'demo',
    id: 'one',
    categoryId: 'c',
    categorySlug: 'lighting',
    categoryName: 'Lighting',
    valueId: 'v',
    observationSlug: 'well-lit',
    observationName: 'Well-lit stretch',
    latitude: 28.6,
    longitude: 77.2,
    publicLocationLabel: null,
    comment: null,
    observedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    timeOfDay: 'evening',
    verificationStatus: 'demo',
    confirmationCount: 2,
    disagreementCount: 0,
    confidenceBase: 0.8,
    expiresAt: new Date(Date.now() + 86400000).toISOString(),
} as PublicReport

it('keeps the route explanation compact until the user expands it', () => {
    const container = document.createElement('div')
    const root = createRoot(container)
    const selected = path([[77.2, 28.6]])
    const paths = [selected, path([[77.3, 28.7]])]
    act(() =>
        root.render(
            <RouteEvidenceExplanation selectedPath={selected} paths={paths} reports={[report]} source="demo" />,
        ),
    )
    const toggle = container.querySelector('button')
    expect(toggle?.getAttribute('aria-expanded')).toBe('false')
    expect(container.textContent).toContain('Selected route 1 · 10 min')
    expect(container.querySelector('section')?.getAttribute('aria-label')).toContain('Selected route 1')
    expect(toggle?.getAttribute('aria-controls')).toMatch(/^route-evidence-/)
    expect(container.textContent).not.toContain('Nearby observations include')
    act(() => toggle?.click())
    expect(toggle?.getAttribute('aria-expanded')).toBe('true')
    expect(container.textContent).toContain('Nearby observations include Well-lit stretch')
    expect(container.textContent).toContain('not a safety assessment')

    act(() =>
        root.render(<RouteEvidenceExplanation selectedPath={selected} paths={paths} reports={[]} source="community" />),
    )
    expect(container.textContent).toContain('Evidence explanation · approved public observations')
    expect(container.textContent).not.toContain('Evidence explanation · demo observations')
    act(() => root.unmount())
})
