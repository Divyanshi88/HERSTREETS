import MapActionReceiver from '@/stores/MapActionReceiver'
import { PathDetailsRangeSelected, RouteRequestSuccess } from '@/actions/Actions'

jest.mock('ol/proj', () => ({ fromLonLat: (coordinate: number[]) => coordinate }))

function createMap(initialSize: number[]) {
    let size = initialSize
    let listeners: (() => void)[] = []
    const view = { center: [0, 0], resolution: 1 }
    const fit = jest.fn((extent: number[]) => {
        view.center = [(extent[0] + extent[2]) / 2, (extent[1] + extent[3]) / 2]
    })
    const map = {
        getSize: () => size,
        getView: () => ({ fit, getCenter: () => view.center, getResolution: () => view.resolution }),
        on: (_type: string, listener: () => void) => listeners.push(listener),
        un: (_type: string, listener: () => void) => (listeners = listeners.filter(other => other !== listener)),
    }
    const resize = (newSize: number[]) => {
        size = newSize
        listeners.forEach(listener => listener())
    }
    return { map: map as any, fit, view, resize }
}

function routeFound(zoom = true) {
    const path = { bbox: [1, 1, 2, 2] }
    return new RouteRequestSuccess(
        {
            points: [
                [1, 1],
                [2, 2],
            ],
        } as any,
        zoom,
        { paths: [path] } as any,
    )
}

it('waits for a hidden map to be shown, then zooms once to the latest area', () => {
    const { map, fit, resize } = createMap([0, 0])
    const receiver = new MapActionReceiver(map, {} as any, () => false)
    receiver.receive(new PathDetailsRangeSelected([1, 1, 2, 2]))
    receiver.receive(new PathDetailsRangeSelected([3, 3, 4, 4]))
    expect(fit).not.toHaveBeenCalled()

    resize([800, 600])
    resize([800, 500])
    expect(fit).toHaveBeenCalledTimes(1)
    expect(fit.mock.calls[0][0]).toEqual([3, 3, 4, 4])
})

describe('a new route on a phone', () => {
    it('stays in view while the results open below the map', () => {
        const { map, fit, resize } = createMap([375, 780])
        const receiver = new MapActionReceiver(map, {} as any, () => true)
        receiver.receive(routeFound())
        resize([375, 600])
        // the alternatives arrive later and make the results taller
        receiver.receive(routeFound(false))
        resize([375, 440])
        expect(fit.mock.calls.map(call => (call as any)[1].size)).toEqual([
            [375, 780],
            [375, 600],
            [375, 440],
        ])
    })

    it('leaves the map alone once somebody has moved it', () => {
        const { map, fit, view, resize } = createMap([375, 780])
        new MapActionReceiver(map, {} as any, () => true).receive(routeFound())
        view.center = [40, 40]
        resize([375, 440])
        view.center = [1.5, 1.5]
        resize([375, 600])
        expect(fit).toHaveBeenCalledTimes(1)
    })
})

it('zooms to a new route once on a large screen', () => {
    const { map, fit, resize } = createMap([1440, 900])
    new MapActionReceiver(map, {} as any, () => false).receive(routeFound())
    resize([1200, 900])
    expect(fit).toHaveBeenCalledTimes(1)
})
