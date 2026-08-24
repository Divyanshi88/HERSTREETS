import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import DetailSelector from '@/pathDetails/elevationWidget/DetailSelector'

describe('DetailSelector', () => {
    it('provides a 44px desktop interaction target', () => {
        const container = document.createElement('div')
        const root = createRoot(container)
        act(() =>
            root.render(
                <DetailSelector details={[]} selectedKey={null} onSelect={() => {}} elevationLabel="Elevation" />,
            ),
        )

        const select = container.querySelector('select') as HTMLSelectElement
        expect(select.style.height).toBe('44px')
        expect(select.style.minHeight).toBe('44px')
        act(() => root.unmount())
    })
})
