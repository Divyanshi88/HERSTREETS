import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import PublicReportsLayer from '@/layers/PublicReportsLayer'
;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true

let mockSmallScreen = true
jest.mock('react-responsive', () => ({ useMediaQuery: () => mockSmallScreen }))
jest.mock('@/observations/observationService', () => ({ listPublicReports: () => Promise.resolve([]) }))
jest.mock('@/layers/PublicReportsFocus', () => ({ focusPublicReports: () => true }))
jest.mock('ol', () => ({
    Feature: jest.fn(() => ({ setId: jest.fn(), set: jest.fn() })),
    Overlay: jest.fn(() => ({ setPosition: jest.fn() })),
}))
jest.mock('ol/control/Control', () => jest.fn(options => options))
jest.mock('ol/extent', () => ({ boundingExtent: jest.fn() }))
jest.mock('ol/geom/Point', () => jest.fn())
jest.mock('ol/layer/Vector', () => jest.fn())
jest.mock('ol/proj', () => ({ fromLonLat: (lonLat: number[]) => lonLat }))
jest.mock('ol/source/Cluster', () => jest.fn())
jest.mock('ol/source/Vector', () => jest.fn(() => ({ clear: jest.fn(), addFeatures: jest.fn() })))
jest.mock('ol/style', () => ({
    Circle: jest.fn(),
    Fill: jest.fn(),
    Stroke: jest.fn(),
    Style: jest.fn(),
    Text: jest.fn(),
}))

describe('the observations card on the map', () => {
    const controls = document.createElement('div')
    const map = {
        addLayer: jest.fn(),
        removeLayer: jest.fn(),
        addOverlay: jest.fn(),
        removeOverlay: jest.fn(),
        addControl: (control: { element: HTMLElement }) => controls.appendChild(control.element),
        removeControl: (control: { element: HTMLElement }) => control.element.remove(),
        on: jest.fn(),
        un: jest.fn(),
    } as any
    let root: ReturnType<typeof createRoot>
    const show = (smallScreen: boolean, demoMode = false) => {
        mockSmallScreen = smallScreen
        root = createRoot(document.createElement('div'))
        return act(async () => root.render(<PublicReportsLayer map={map} enabled refreshKey={0} demoMode={demoMode} />))
    }
    afterEach(() => act(() => root.unmount()))

    it('is one line on a phone until it is tapped', async () => {
        await show(true)
        expect(controls.textContent).toContain('No observations nearby yet')
        expect(controls.textContent).not.toContain('Filters')

        act(() => (controls.querySelector('[aria-expanded="false"]') as HTMLButtonElement).click())
        expect(controls.textContent).toContain('Filters')
        expect(controls.textContent).toContain('Show on map')
    })

    it('always says that demo data is fictional', async () => {
        await show(true, true)
        expect(controls.textContent).toContain('fictional, not live reports')
    })

    it('stays open on a large screen', async () => {
        await show(false)
        expect(controls.textContent).toContain('Filters')
    })
})
