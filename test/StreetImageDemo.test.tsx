import React from 'react'
import { act } from 'react-dom/test-utils'
import { createRoot, Root } from 'react-dom/client'
import StreetImageDemo from '@/observations/StreetImageDemo'

describe('StreetImageDemo', () => {
    let container: HTMLDivElement
    let root: Root
    beforeEach(() => {
        container = document.createElement('div')
        document.body.appendChild(container)
        root = createRoot(container)
    })
    afterEach(() => {
        act(() => root.unmount())
        container.remove()
    })

    it('shows persistent disclosures and navigates all fictional scenes', () => {
        act(() => root.render(<StreetImageDemo open onClose={() => undefined} />))
        expect(container.textContent).toContain('FICTIONAL DEMO — no real people or live location')
        expect(container.textContent).toContain('Scene 1 of 3')
        const dialog = container.querySelector<HTMLElement>('[role="dialog"]')
        if (dialog) dialog.scrollTop = 520
        const next = Array.from(container.querySelectorAll('button')).find(button =>
            button.textContent?.includes('Next'),
        )
        act(() => next?.click())
        expect(dialog?.scrollTop).toBe(0)
        expect(container.textContent).toContain('Scene 2 of 3')
        expect(container.querySelector('[aria-live="polite"]')?.textContent).toContain('Scene 2 of 3')
        expect(container.textContent).toContain('What this cannot tell you')
        expect(container.querySelectorAll('article')).toHaveLength(5)
    })

    it('closes with Escape, traps focus, and restores the trigger', () => {
        const trigger = document.createElement('button')
        document.body.appendChild(trigger)
        trigger.focus()
        const onClose = jest.fn()
        act(() => root.render(<StreetImageDemo open onClose={onClose} />))
        const buttons = Array.from(container.querySelectorAll('button'))
        buttons[buttons.length - 1].focus()
        act(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true })))
        expect(document.activeElement).toBe(buttons[0])
        act(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
        expect(onClose).toHaveBeenCalled()
        act(() => root.render(<StreetImageDemo open={false} onClose={onClose} />))
        expect(document.activeElement).toBe(trigger)
        trigger.remove()
    })
})
