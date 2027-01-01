import React, { act } from 'react'
import { createRoot, Root } from 'react-dom/client'
import AddressInput from '@/sidebar/search/AddressInput'
import { AddressParseResult } from '@/pois/AddressParseResult'
import { setTranslation } from '@/translation/Translation'
import { QueryPoint, QueryPointType } from '@/stores/QueryStore'

const geocode = jest.fn()
jest.mock('@/api/Api', () => ({ getApi: () => ({ geocode }) }))
jest.mock('@/sidebar/times-solid-thin.svg', () => () => null)
jest.mock('@/sidebar/search/PopUp', () => ({ children }: { children: React.ReactNode }) => <div>{children}</div>)
jest.mock('@/map/MapComponent', () => ({ onCurrentLocationSelected: jest.fn() }))
jest.mock('@/map/map', () => ({
    getMap: () => ({ getView: () => ({ getCenter: () => [77.2, 28.6], getZoom: () => 12 }) }),
}))
jest.mock('react-responsive', () => ({ useMediaQuery: () => false }))
jest.mock('ol', () => ({ Map: class {} }))
jest.mock('ol/proj', () => ({
    toLonLat: (value: unknown) => value,
    transformExtent: (value: unknown) => value,
}))

const hit = (name: string, country: string, lat: number) => ({
    point: { lat, lng: 77.2 },
    osm_id: name + country,
    osm_type: 'N',
    name,
    country,
})
const delhi = hit('Khan Market', 'India', 28.6)
const lahore = hit('Khan Market', 'Pakistan', 31.5)
const gate = hit('India Gate', 'India', 28.61)

const point: QueryPoint = {
    id: 1,
    coordinate: { lat: 0, lng: 0 },
    queryText: '',
    isInitialized: false,
    color: '',
    type: QueryPointType.To,
}

describe('AddressInput keyboard selection', () => {
    let container: HTMLDivElement
    let root: Root
    const onLocationSelected = jest.fn()

    beforeAll(() => AddressParseResult.setPOITriggerPhrases(setTranslation('en')))

    beforeEach(() => {
        ;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
        jest.useFakeTimers()
        localStorage.clear()
        geocode.mockReset()
        onLocationSelected.mockReset()
        container = document.createElement('div')
        container.setAttribute('data-search-box', '')
        document.body.appendChild(container)
        root = createRoot(container)
        act(() =>
            root.render(
                <AddressInput
                    point={point}
                    points={[point]}
                    onCancel={() => undefined}
                    onLocationSelected={onLocationSelected}
                    onChange={() => undefined}
                    clearDragDrop={() => undefined}
                    moveStartIndex={-1}
                    dropPreviewIndex={-1}
                    index={0}
                    map={{} as any}
                />,
            ),
        )
    })

    afterEach(() => {
        act(() => root.unmount())
        container.remove()
        jest.useRealTimers()
    })

    const input = () => container.querySelector('input')!
    const press = (key: string) =>
        act(() => void input().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })))
    const type = (text: string) =>
        act(() => {
            input().focus()
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input(), text)
            input().dispatchEvent(new Event('input', { bubbles: true }))
        })
    const settle = () => act(async () => void (await jest.advanceTimersByTimeAsync(150)))

    it('selects the first visible suggestion on Enter without another lookup', async () => {
        geocode.mockResolvedValue({ hits: [delhi, lahore] })
        type('khan market')
        await settle()
        press('Enter')
        expect(onLocationSelected.mock.calls).toEqual([['Khan Market', 'India', delhi.point]])
        expect(geocode).toHaveBeenCalledTimes(1)
        expect(document.activeElement).not.toBe(input())
    })

    it('selects the highlighted suggestion on Enter', async () => {
        geocode.mockResolvedValue({ hits: [delhi, lahore] })
        type('khan market')
        await settle()
        press('ArrowDown')
        press('ArrowDown')
        press('Enter')
        expect(onLocationSelected.mock.calls).toEqual([['Khan Market', 'Pakistan', lahore.point]])
    })

    it.each(['Enter', 'Tab'])('waits for current suggestions when %s is pressed early', async key => {
        geocode.mockResolvedValueOnce({ hits: [gate] }).mockResolvedValueOnce({ hits: [delhi] })
        type('india gate')
        await settle()
        type('khan market')
        press(key)
        if (key === 'Tab') act(() => input().blur())
        expect(onLocationSelected).not.toHaveBeenCalled()
        await settle()
        expect(onLocationSelected.mock.calls).toEqual([['Khan Market', 'India', delhi.point]])
        expect(geocode).toHaveBeenCalledTimes(2)
    })

    it('forgets an early Enter when the text changes again', async () => {
        geocode.mockResolvedValue({ hits: [delhi] })
        type('khan')
        press('Enter')
        type('khan market')
        await settle()
        expect(onLocationSelected).not.toHaveBeenCalled()
    })

    it('searches again near the map when there are no suggestions, and says so if nothing matches', async () => {
        geocode.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ hits: [] })
        type('khan market')
        await settle()
        press('Enter')
        await settle()
        expect(geocode).toHaveBeenCalledTimes(2)
        expect(geocode.mock.calls[1]).toEqual([
            'khan market',
            'default',
            expect.objectContaining({ point: '28.6,77.2' }),
        ])
        expect(onLocationSelected).not.toHaveBeenCalled()
        expect(container.querySelector('[role="status"]')?.textContent).toContain('No matching places found')
    })
})
