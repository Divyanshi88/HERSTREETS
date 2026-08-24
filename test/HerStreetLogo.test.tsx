import React from 'react'
import { act } from 'react-dom/test-utils'
import { createRoot } from 'react-dom/client'
import HerStreetLogo from '@/brand/HerStreetLogo'

describe('HerStreetLogo', () => {
    it('exposes a clear home label and keeps the mark decorative', () => {
        const container = document.createElement('div')
        const root = createRoot(container)

        act(() => root.render(<HerStreetLogo />))

        expect(container.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe('HerStreet home')
        expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
        expect(container.textContent).toBe('HERSTREET')
        root.unmount()
    })

    it('can be hidden when used as supporting decoration', () => {
        const container = document.createElement('div')
        const root = createRoot(container)

        act(() => root.render(<HerStreetLogo decorative compact />))

        expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true')
        expect(container.querySelector('[role="img"]')).toBeNull()
        root.unmount()
    })
})
