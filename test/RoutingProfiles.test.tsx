import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import RoutingProfiles from '@/sidebar/search/routingProfiles/RoutingProfiles'
import Dispatcher from '@/stores/Dispatcher'
import { SetVehicleProfile } from '@/actions/Actions'

jest.mock('@/sidebar/open_custom_model.svg', () => () => <span aria-hidden="true">advanced</span>)
jest.mock('@/translation/Translation', () => ({ tr: (key: string) => key }))
jest.mock('@/sidebar/search/routingProfiles/profileIcons', () => ({
    icons: new Proxy({}, { get: () => () => <span aria-hidden="true">icon</span> }),
}))

describe('walking-first routing profiles', () => {
    const renderProfiles = (selected = 'foot') => {
        const container = document.createElement('div')
        document.body.appendChild(container)
        const root = createRoot(container)
        const render = (profile: string) =>
            act(() =>
                root.render(
                    <RoutingProfiles
                        routingProfiles={[{ name: 'car' }, { name: 'foot' }, { name: 'bike' }]}
                        selectedProfile={{ name: profile }}
                        memorizedProfilePerGroup={{}}
                        showCustomModelBox={false}
                        toggleCustomModelBox={() => {}}
                        customModelBoxEnabled={false}
                    />,
                ),
            )
        render(selected)
        return { container, root, render }
    }

    afterEach(() => Dispatcher.clear())

    it('keeps walking visible and secondary modes collapsed', () => {
        const { container, root } = renderProfiles()
        expect(container.querySelector('[title="Walking"]')).not.toBeNull()
        expect(container.textContent).toContain('More modes')
        expect(container.querySelector('[aria-controls]')?.getAttribute('aria-expanded')).toBe('false')
        act(() => root.unmount())
        container.remove()
    })

    it('opens the disclosure when a secondary mode is selected', () => {
        const { container, root } = renderProfiles('car')
        expect(container.textContent).toContain('Car selected')
        expect(container.querySelector('[aria-controls]')?.getAttribute('aria-expanded')).toBe('true')
        act(() => root.unmount())
        container.remove()
    })

    it('collapses More modes when async initialization resolves to walking', () => {
        const { container, root, render } = renderProfiles('')
        expect(container.querySelector('[aria-controls]')?.getAttribute('aria-expanded')).toBe('true')
        render('foot')
        expect(container.querySelector('[aria-controls]')?.getAttribute('aria-expanded')).toBe('false')
        act(() => root.unmount())
        container.remove()
    })

    it('dispatches the chosen secondary profile', () => {
        const received: unknown[] = []
        Dispatcher.register({ receive: action => received.push(action) })
        const { container, root } = renderProfiles()
        const disclosure = container.querySelector('[aria-controls]') as HTMLButtonElement
        act(() => disclosure.click())
        const car = container.querySelector('[title="car"]') as HTMLButtonElement
        act(() => car.click())
        expect(received[0]).toBeInstanceOf(SetVehicleProfile)
        expect((received[0] as SetVehicleProfile).profile.name).toBe('car')
        act(() => root.unmount())
        container.remove()
    })
})
