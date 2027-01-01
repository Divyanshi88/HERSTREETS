import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { Map } from 'ol'

const submitReport = jest.fn().mockResolvedValue('id')
jest.mock('@/observations/observationService', () => ({
    listReportOptions: () =>
        Promise.resolve([
            {
                id: 'c',
                slug: 'lighting',
                displayName: 'Lighting',
                values: [{ id: 'v', categoryId: 'c', slug: 'well_lit', displayName: 'Well lit', defaultTtlHours: 24 }],
            },
        ]),
    listPublicReports: () => Promise.resolve([]),
    respondToReport: jest.fn(),
    submitReport: (input: unknown) => submitReport(input),
}))
jest.mock('@/lib/supabase', () => ({
    supabase: {
        auth: {
            getSession: () => Promise.resolve({ data: { session: {} } }),
            onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
        },
    },
}))

// OpenLayers ships untranspiled modules that Jest does not load here.
jest.mock('ol/proj', () => ({ toLonLat: (coordinate: number[]) => coordinate.map(value => value / 1000) }))
jest.mock('@/translation/Translation', () => ({ tr: (key: string) => key }))
jest.mock('ol/control/Control', () => ({
    __esModule: true,
    default: class {
        constructor(public options: { element: HTMLElement }) {}
    },
}))

import ObservationDialog from '@/observations/ObservationDialog'
import ObservationSpotPicker from '@/map/ObservationSpotPicker'
import { ContextMenuContent } from '@/map/ContextMenuContent'

const button = (container: Element, text: string) =>
    Array.from(container.querySelectorAll('button')).find(item => item.textContent?.includes(text))

it('reports the spot under the pin, then cleans up its map control', () => {
    const controls: { options: { element: HTMLElement } }[] = []
    const map = {
        addControl: (control: (typeof controls)[0]) => controls.push(control),
        removeControl: (control: (typeof controls)[0]) => controls.splice(controls.indexOf(control), 1),
        getView: () => ({ getCenter: () => [77200, 28600] }),
    } as unknown as Map
    const onPick = jest.fn()
    const root = createRoot(document.createElement('div'))
    act(() => root.render(<ObservationSpotPicker map={map} onPick={onPick} onCancel={() => undefined} />))
    act(() => button(controls[0].options.element, 'Use this spot')!.click())
    expect(onPick.mock.calls[0][0].lat).toBeCloseTo(28.6, 6)
    expect(onPick.mock.calls[0][0].lng).toBeCloseTo(77.2, 6)
    act(() => root.unmount())
    expect(controls).toHaveLength(0)
})

it('offers observations in the map menu only when reporting is available', () => {
    const container = document.createElement('div')
    const root = createRoot(container)
    const onAdd = jest.fn()
    const coordinate = { lat: 28.6, lng: 77.2 }
    const render = (onAddObservation?: typeof onAdd) =>
        act(() =>
            root.render(
                <ContextMenuContent
                    coordinate={coordinate}
                    queryPoints={[]}
                    route={{} as any}
                    onSelect={() => undefined}
                    onAddObservation={onAddObservation}
                />,
            ),
        )
    render()
    expect(button(container, 'Add observation here')).toBeUndefined()
    render(onAdd)
    act(() => button(container, 'Add observation here')!.click())
    expect(onAdd).toHaveBeenCalledWith(coordinate)
    act(() => root.unmount())
})

it('submits the chosen map spot and starts fresh the next time it opens', async () => {
    const container = document.createElement('div')
    document.body.appendChild(container) // a detached form cannot be submitted
    const root = createRoot(container)
    const render = (open: boolean, initialLocation: { lat: number; lng: number } | null) =>
        act(async () =>
            root.render(<ObservationDialog open={open} initialLocation={initialLocation} onClose={() => undefined} />),
        )
    await render(true, { lat: 28.6, lng: 77.2 })
    expect(container.textContent).toContain('Map spot added')
    act(() => container.querySelector<HTMLInputElement>('input[type="radio"]')!.click())
    await act(async () => {
        const select = container.querySelector('select')!
        select.value = 'v'
        select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await act(async () => button(container, 'Submit report')!.click())
    expect(submitReport).toHaveBeenCalledWith(expect.objectContaining({ latitude: 28.6, longitude: 77.2 }))
    expect(container.textContent).toContain('Your report has been received')

    await render(false, null)
    await render(true, null)
    expect(container.textContent).not.toContain('Your report has been received')
    expect(container.textContent).not.toContain('Map spot added')
    act(() => root.unmount())
    container.remove()
})
