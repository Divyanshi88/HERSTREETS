import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import RouteComparison from '@/sidebar/RouteComparison'
import Dispatcher from '@/stores/Dispatcher'
import { Path } from '@/api/graphhopper'
import { SetSelectedPath } from '@/actions/Actions'

const path = (distance: number, time: number, longitude: number) =>
    ({
        distance,
        time,
        ascend: 0,
        descend: 0,
        points: {
            type: 'LineString',
            coordinates: [
                [longitude, 28.6],
                [longitude + 0.001, 28.601],
            ],
        },
    }) as Path

describe('RouteComparison', () => {
    afterEach(() => Dispatcher.clear())

    it('renders every alternative, marks the selection and dispatches route changes', () => {
        const paths = [path(1200, 900000, 77.2), path(1400, 960000, 77.21)]
        const received: unknown[] = []
        Dispatcher.register({ receive: action => received.push(action) })
        const container = document.createElement('div')
        const root = createRoot(container)
        act(() => root.render(<RouteComparison paths={paths} selectedPath={paths[0]} reports={[]} profile="foot" />))

        expect(container.textContent).toContain('Compare walking routes')
        expect(container.querySelectorAll('button')).toHaveLength(2)
        expect(container.querySelectorAll('button')[0].getAttribute('aria-pressed')).toBe('true')
        expect(container.textContent).toContain('Not enough evidence')
        expect(container.textContent).not.toContain('/100')
        expect(container.textContent?.toLowerCase()).not.toMatch(/\bsafe(?:r)?\b|dangerous|recommended/)
        act(() => (container.querySelectorAll('button')[1] as HTMLButtonElement).click())
        expect(received[0]).toBeInstanceOf(SetSelectedPath)

        act(() => root.unmount())
    })
})
