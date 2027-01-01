import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import MobileSidebar, { SmallSearchView } from '@/sidebar/MobileSidebar'
import { QueryPointType } from '@/stores/QueryStore'

jest.mock('@/sidebar/unfold.svg', () => () => <span aria-hidden="true">open</span>)
jest.mock('@/sidebar/unfold_less.svg', () => () => <span aria-hidden="true">close</span>)
jest.mock('@/sidebar/search/routingProfiles/chevron.svg', () => () => <span />)
jest.mock('@/sidebar/search/Search', () => () => <div data-testid="search" />)
jest.mock('@/sidebar/CustomModelBox', () => () => null)
jest.mock('@/sidebar/ErrorMessage', () => () => null)
jest.mock('@/map/Marker', () => ({ MarkerComponent: () => <span aria-hidden="true">marker</span> }))
jest.mock('react-responsive', () => ({ useMediaQuery: () => false }))
jest.mock('@/translation/Translation', () => ({ tr: (key: string) => key }))
jest.mock('@/sidebar/search/routingProfiles/profileIcons', () => ({
    findIcon: () => () => <span aria-hidden="true">mode</span>,
}))
jest.mock('@/sidebar/search/routingProfiles/RoutingProfiles', () => ({
    __esModule: true,
    default: () => null,
    profileLabel: (name: string) => (name === 'car' ? 'Car' : 'Walking'),
}))

describe('collapsed mobile route search', () => {
    it('is a named semantic button that announces the active mode', () => {
        const onClick = jest.fn()
        const container = document.createElement('div')
        const root = createRoot(container)
        const points = [
            { id: 1, queryText: 'Market', color: '#111', type: QueryPointType.From },
            { id: 2, queryText: 'Station', color: '#222', type: QueryPointType.To },
        ] as any
        act(() => root.render(<SmallSearchView points={points} selectedProfile={{ name: 'car' }} onClick={onClick} />))

        const control = container.querySelector('button') as HTMLButtonElement
        expect(control).not.toBeNull()
        expect(control.getAttribute('aria-label')).toBe('Car selected — edit route and modes')
        expect(control.getAttribute('aria-expanded')).toBe('false')
        act(() => control.click())
        expect(onClick).toHaveBeenCalledTimes(1)
        act(() => root.unmount())
    })
})

describe('folding the route search on a phone', () => {
    const points = [
        { id: 1, queryText: '', color: '#111', type: QueryPointType.From },
        { id: 2, queryText: '', color: '#222', type: QueryPointType.To },
    ]
    const query = { queryPoints: points, routingProfile: { name: 'foot' }, profiles: [] } as any
    const error = { isDismissed: true } as any
    const noRoute = { routingResult: { paths: [] } } as any
    const withRoute = { routingResult: { paths: [{}] } } as any

    let container: HTMLDivElement
    let root: ReturnType<typeof createRoot>
    const show = (route: any) =>
        act(() =>
            root.render(
                <MobileSidebar
                    query={query}
                    route={route}
                    error={error}
                    encodedValues={[]}
                    drawAreas={false}
                    map={{} as any}
                />,
            ),
        )
    const isOpen = () => container.querySelector('[data-testid="search"]') !== null
    const open = () => act(() => (container.querySelector('[aria-expanded="false"]') as HTMLButtonElement).click())

    beforeEach(() => {
        container = document.body.appendChild(document.createElement('div'))
        root = createRoot(container)
    })
    afterEach(() => {
        act(() => root.unmount())
        container.remove()
        delete document.body.dataset.addressSearchOpen
    })

    it('starts as one line that invites a search', () => {
        show(noRoute)
        expect(isOpen()).toBe(false)
        expect(container.textContent).toContain('Where are you going?')
    })

    it('opens on tap and folds again when the map is touched', () => {
        show(noRoute)
        open()
        expect(isOpen()).toBe(true)
        act(() => void document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })))
        expect(isOpen()).toBe(false)
    })

    it('folds when a route arrives, but not while an address is being typed', () => {
        show(noRoute)
        open()
        document.body.dataset.addressSearchOpen = 'true'
        show({ ...withRoute, routingResult: { paths: [{}] } })
        expect(isOpen()).toBe(true)
        delete document.body.dataset.addressSearchOpen
        show({ ...withRoute, routingResult: { paths: [{}] } })
        expect(isOpen()).toBe(false)
    })
})
