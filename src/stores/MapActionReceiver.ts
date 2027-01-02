import { Action, ActionReceiver } from '@/stores/Dispatcher'
import { Map } from 'ol'
import { fromLonLat } from 'ol/proj'
import {
    InfoReceived,
    PathDetailsRangeSelected,
    RouteRequestSuccess,
    SetBBox,
    SetSelectedPath,
    MoveMapToPoint,
} from '@/actions/Actions'
import RouteStore from '@/stores/RouteStore'
import { Bbox } from '@/api/graphhopper'

export default class MapActionReceiver implements ActionReceiver {
    readonly map: Map
    private readonly routeStore: RouteStore
    private readonly isSmallScreenQuery: () => boolean

    constructor(map: Map, routeStore: RouteStore, isSmallScreenQuery: () => boolean) {
        this.map = map
        this.routeStore = routeStore
        this.isSmallScreenQuery = isSmallScreenQuery
    }

    receive(action: Action) {
        // todo: port old ViewportStore.test.ts or otherwise test this
        const isSmallScreen = this.isSmallScreenQuery()
        if (action instanceof SetBBox) {
            // we estimate the map size to be equal to the window size. we don't know better at this point, because
            // the map has not been rendered for the first time yet
            fitBounds(this.map, action.bbox, isSmallScreen, [window.innerWidth, window.innerHeight])
        } else if (action instanceof MoveMapToPoint) {
            let zoom = this.map.getView().getZoom()
            if (zoom == undefined || zoom < 8) zoom = 8
            this.map.getView().animate({
                zoom: zoom,
                center: fromLonLat([action.coordinate.lng, action.coordinate.lat]),
                duration: 400,
            })
        } else if (action instanceof RouteRequestSuccess) {
            // this assumes that always the first path is selected as result. One could use the
            // state of the routeStore as well, but then we would have to make sure that the route
            // store digests this action first, which our Dispatcher can't at the moment.
            const bbox = action.result.paths[0].bbox!
            // minLon, minLat, maxLon, maxLat
            const widerBBox = [bbox[0], bbox[1], bbox[2], bbox[3]] as Bbox
            action.request.points.forEach(p => {
                widerBBox[0] = Math.min(p[0], widerBBox[0])
                widerBBox[1] = Math.min(p[1], widerBBox[1])
                widerBBox[2] = Math.max(p[0], widerBBox[2])
                widerBBox[3] = Math.max(p[1], widerBBox[3])
            })
            if (widerBBox[2] - widerBBox[0] < 0.001) {
                widerBBox[0] -= 0.0005
                widerBBox[2] += 0.0005
            }
            if (widerBBox[3] - widerBBox[1] < 0.001) {
                widerBBox[1] -= 0.0005
                widerBBox[3] += 0.0005
            }
            // on a phone the results open below the map after this and shrink it, so keep the route in view
            if (action.zoom) fitBounds(this.map, widerBBox, isSmallScreen, undefined, isSmallScreen)
        } else if (action instanceof SetSelectedPath) {
            // Forcing to change bounds is ugly if zoomed in and for alternatives. See #437
            // fitBounds(this.map, action.path.bbox!, isSmallScreen)
        } else if (action instanceof PathDetailsRangeSelected) {
            // we either use the bbox from the path detail selection or go back to the route bbox when the path details
            // were deselected
            const bbox = action.bbox ? action.bbox : this.routeStore.state.selectedPath.bbox
            if (bbox) fitBounds(this.map, bbox, isSmallScreen)
            // if neither has a bbox just fall through to unchanged state
        } else if (action instanceof InfoReceived) {
            if (JSON.stringify(action.result.bbox) === '[-180,-90,180,90]') {
                // we play it safe in terms of initial page loading time and do nothing...
            } else {
                fitBounds(this.map, action.result.bbox, isSmallScreen)
            }
        }
    }
}

let stopWaitingForSize: (() => void) | undefined

/** With keepInView the area is fitted again whenever the map changes size, until somebody moves the map. */
function fitBounds(map: Map, bbox: Bbox, isSmallScreen: boolean, mapSize?: number[], keepInView = false) {
    stopWaitingForSize?.()
    stopWaitingForSize = undefined

    const sw = fromLonLat([bbox[0], bbox[1]])
    const ne = fromLonLat([bbox[2], bbox[3]])
    const fit = (size: number[]) =>
        map.getView().fit([sw[0], sw[1], ne[0], ne[1]], {
            size,
            // on a phone this keeps a route clear of the folded search, the map buttons and the observations line
            padding: isSmallScreen ? [165, 72, 96, 16] : [100, 100, 200, 500],
        })

    // The map has no size while the landing page covers it, and fitting to nothing leaves it blank. Fit once shown.
    const size = mapSize ? mapSize : map.getSize()
    const isShown = hasArea(size)
    if (isShown) fit(size)
    if (isShown && !keepInView) return

    let fitted = isShown ? getPosition(map) : undefined
    const onSizeChange = () => {
        const newSize = map.getSize()
        if (!hasArea(newSize)) return
        const wasMoved = fitted !== undefined && isElsewhere(fitted, getPosition(map))
        if (!wasMoved) fit(newSize)
        if (wasMoved || !keepInView) map.un('change:size', onSizeChange)
        else fitted = getPosition(map)
    }
    map.on('change:size', onSizeChange)
    stopWaitingForSize = () => map.un('change:size', onSizeChange)
}

function hasArea(size: number[] | undefined): size is number[] {
    return !!size && size[0] > 0 && size[1] > 0
}

interface MapPosition {
    center: number[]
    resolution: number
}

function getPosition(map: Map): MapPosition {
    return { center: map.getView().getCenter()!, resolution: map.getView().getResolution()! }
}

function isElsewhere(a: MapPosition, b: MapPosition) {
    // less than a pixel is rounding, not somebody moving the map
    const pixels = Math.hypot(a.center[0] - b.center[0], a.center[1] - b.center[1]) / a.resolution
    return pixels > 1 || Math.abs(a.resolution / b.resolution - 1) > 0.001
}
