import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { SmallSearchView } from '@/sidebar/MobileSidebar'
import { QueryPointType } from '@/stores/QueryStore'

jest.mock('@/sidebar/unfold.svg', () => () => <span aria-hidden="true">open</span>)
jest.mock('@/sidebar/unfold_less.svg', () => () => <span aria-hidden="true">close</span>)
jest.mock('@/sidebar/search/routingProfiles/chevron.svg', () => () => <span />)
jest.mock('@/sidebar/search/Search', () => () => null)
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
