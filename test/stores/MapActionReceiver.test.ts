import MapActionReceiver from '@/stores/MapActionReceiver'
import { PathDetailsRangeSelected } from '@/actions/Actions'

jest.mock('ol/proj', () => ({ fromLonLat: (coordinate: number[]) => coordinate }))

it('waits for a hidden map to be shown, then zooms once to the latest area', () => {
    const fit = jest.fn()
    let size = [0, 0]
    let listeners: (() => void)[] = []
    const map = {
        getSize: () => size,
        getView: () => ({ fit }),
        once: (_type: string, listener: () => void) => listeners.push(listener),
        un: (_type: string, listener: () => void) => (listeners = listeners.filter(other => other !== listener)),
    }
    const receiver = new MapActionReceiver(map as any, {} as any, () => false)
    receiver.receive(new PathDetailsRangeSelected([1, 1, 2, 2]))
    receiver.receive(new PathDetailsRangeSelected([3, 3, 4, 4]))
    expect(fit).not.toHaveBeenCalled()

    size = [800, 600]
    const shown = listeners
    listeners = []
    shown.forEach(listener => listener())
    expect(fit).toHaveBeenCalledTimes(1)
    expect(fit.mock.calls[0][0]).toEqual([3, 3, 4, 4])
})
