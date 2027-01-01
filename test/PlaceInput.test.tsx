import React, { act } from 'react'
import { createRoot, Root } from 'react-dom/client'
import LandingPage from '@/landing/LandingPage'
import Dispatcher from '@/stores/Dispatcher'
import { SetQueryPoints } from '@/actions/Actions'

const geocode = jest.fn()
jest.mock('@/api/Api', () => ({ getApi: () => ({ geocode }) }))

const hit = (name: string, id: string, lat = 28.6) => ({
    point: { lat, lng: 77.2 },
    osm_id: id,
    osm_type: 'N',
    name,
    city: 'New Delhi',
    country: 'India',
})

describe('landing page place suggestions', () => {
    let container: HTMLDivElement
    let root: Root
    const onEnterMap = jest.fn()

    beforeEach(() => {
        jest.useFakeTimers()
        geocode.mockReset()
        onEnterMap.mockReset()
        container = document.createElement('div')
        document.body.appendChild(container)
        root = createRoot(container)
        act(() =>
            root.render(
                <LandingPage
                    onEnterMap={onEnterMap}
                    onShareObservation={() => undefined}
                    onTryDemo={() => undefined}
                    onOpenGuide={() => undefined}
                />,
            ),
        )
    })

    afterEach(() => {
        act(() => root.unmount())
        container.remove()
        Dispatcher.clear()
        jest.useRealTimers()
    })

    const input = (name: string) => container.querySelector<HTMLInputElement>(`input[name="${name}"]`)!
    const options = () => Array.from(container.querySelectorAll<HTMLElement>('[role="option"]'))
    const press = (name: string, key: string) =>
        act(() => void input(name).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })))
    const type = (name: string, text: string) =>
        act(() => {
            input(name).focus()
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input(name), text)
            input(name).dispatchEvent(new Event('input', { bubbles: true }))
        })
    const settle = () => act(async () => void (await jest.advanceTimersByTimeAsync(300)))

    it('waits for a pause in typing, then suggests places once', async () => {
        geocode.mockResolvedValue({ hits: [hit('India Gate', '1'), hit('India Gate', '2')] })
        type('starting-point', 'in')
        await settle()
        expect(geocode).not.toHaveBeenCalled()
        type('starting-point', 'indi')
        type('starting-point', 'india g')
        await settle()
        expect(geocode).toHaveBeenCalledTimes(1)
        expect(geocode.mock.calls[0][0]).toBe('india g')
        expect(options().map(option => option.textContent)).toEqual(['India GateNew Delhi, India'])
    })

    it('ignores a slow answer to an earlier query', async () => {
        let answerFirst: (value: unknown) => void = () => undefined
        geocode.mockReturnValueOnce(new Promise(resolve => (answerFirst = resolve)))
        geocode.mockResolvedValueOnce({ hits: [hit('Lodhi Garden', '2')] })
        type('starting-point', 'india')
        await settle()
        type('starting-point', 'lodhi')
        await settle()
        await act(async () => answerFirst({ hits: [hit('India Gate', '1')] }))
        expect(options().map(option => option.textContent)).toEqual(['Lodhi GardenNew Delhi, India'])
    })

    it('routes to the exact places chosen by keyboard and by click, without searching again', async () => {
        const received: unknown[] = []
        Dispatcher.register({ receive: action => received.push(action) })
        geocode.mockResolvedValueOnce({ hits: [hit('India Gate', '1', 28.61), hit('India Gate Circle', '2', 28.62)] })
        type('starting-point', 'india gate')
        await settle()
        press('starting-point', 'ArrowDown')
        press('starting-point', 'ArrowDown')
        expect(options()[1].getAttribute('aria-selected')).toBe('true')
        press('starting-point', 'Enter')
        expect(input('starting-point').value).toBe('India Gate Circle')
        expect(options()).toHaveLength(0)

        geocode.mockResolvedValueOnce({ hits: [hit('Lodhi Garden', '3', 28.59)] })
        type('destination', 'lodhi')
        await settle()
        act(() => options()[0].click())
        await act(
            async () =>
                void container
                    .querySelector('form')!
                    .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })),
        )

        expect(geocode).toHaveBeenCalledTimes(2)
        const points = (received.find(action => action instanceof SetQueryPoints) as SetQueryPoints).queryPoints
        expect(points.map(point => [point.queryText, point.coordinate.lat])).toEqual([
            ['India Gate Circle', 28.62],
            ['Lodhi Garden', 28.59],
        ])
        expect(onEnterMap).toHaveBeenCalledTimes(1)
    })

    it('chooses the first suggestion on Enter when none is highlighted', async () => {
        geocode.mockResolvedValue({ hits: [hit('Khan Market', '1'), hit('Khan Market Road', '2')] })
        type('destination', 'khan market')
        await settle()
        press('destination', 'Enter')
        expect(input('destination').value).toBe('Khan Market')
        expect(options()).toHaveLength(0)
        expect(geocode).toHaveBeenCalledTimes(1)
    })

    it('looks up typed text with the same nearby search as the suggestions', async () => {
        geocode.mockResolvedValue({ hits: [hit('India Gate', '1', 28.61)] })
        type('starting-point', 'india gate')
        await settle()
        press('starting-point', 'Enter')
        type('destination', 'khan market')
        await act(
            async () =>
                void container
                    .querySelector('form')!
                    .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })),
        )
        expect(geocode).toHaveBeenLastCalledWith(
            'khan market',
            'default',
            expect.objectContaining({ point: '28.61,77.2' }),
        )
        expect(onEnterMap).toHaveBeenCalledTimes(1)
    })

    it('says so when suggestions fail', async () => {
        geocode.mockRejectedValue(new Error('429'))
        type('starting-point', 'india')
        await settle()
        expect(container.querySelector('[role="status"]')?.textContent).toContain('Suggestions are unavailable')
    })
})
