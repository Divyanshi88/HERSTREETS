import { View } from 'ol'
import { createMap } from '@/map/map'

jest.mock('@/map/Map.module.css', () => ({}))
jest.mock('ol', () => ({
    Map: jest.fn(() => ({ once: jest.fn(), on: jest.fn() })),
    View: jest.fn(),
}))
jest.mock('ol/proj', () => ({ fromLonLat: (lonLat: number[]) => lonLat }))
jest.mock('ol/control', () => ({ defaults: jest.fn() }))
jest.mock('ol/interaction', () => ({
    defaults: () => ({ extend: jest.fn() }),
    MouseWheelZoom: jest.fn(),
}))

test('the map opens on Delhi at city level, not on the whole world', () => {
    createMap()

    const { center, zoom } = (View as unknown as jest.Mock).mock.calls[0][0]
    const [lng, lat] = center
    expect(lng).toBeGreaterThan(76.8)
    expect(lng).toBeLessThan(77.4)
    expect(lat).toBeGreaterThan(28.4)
    expect(lat).toBeLessThan(28.9)
    expect(zoom).toBeGreaterThanOrEqual(10)
})
