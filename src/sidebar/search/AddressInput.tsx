import { JSX, ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { QueryPoint, QueryPointType } from '@/stores/QueryStore'
import { Bbox, GeocodingHit, ReverseGeocodingHit } from '@/api/graphhopper'
import Autocomplete, {
    AutocompleteItem,
    GeocodingItem,
    POIQueryItem,
    RecentLocationItem,
} from '@/sidebar/search/AddressInputAutocomplete'
import { getRecentLocations } from '@/sidebar/search/RecentLocations'
import ArrowBack from './arrow_back.svg'
import Cross from '@/sidebar/times-solid-thin.svg'
import CurrentLocationIcon from './current-location.svg'
import styles from './AddressInput.module.css'
import Api, { getApi } from '@/api/Api'
import { tr } from '@/translation/Translation'
import { coordinateToText, hitToItem, textToCoordinate } from '@/Converters'
import { useMediaQuery } from 'react-responsive'
import PopUp from '@/sidebar/search/PopUp'
import PlainButton from '@/PlainButton'
import { onCurrentLocationSelected } from '@/map/MapComponent'
import { toLonLat, transformExtent } from 'ol/proj'
import { Map } from 'ol'
import { AddressParseResult } from '@/pois/AddressParseResult'
import { getMap } from '@/map/map'
import { calcDist, Coordinate, getBBoxFromCoord } from '@/utils'

export interface AddressInputProps {
    point: QueryPoint
    points: QueryPoint[]
    onCancel: () => void
    onLocationSelected: (mainText: string, secondText: string | undefined, coord: Coordinate | undefined) => void
    onChange: (value: string) => void
    clearDragDrop: () => void
    moveStartIndex: number
    dropPreviewIndex: number
    index: number
    map: Map
}

type SearchState = 'idle' | 'loading' | 'results' | 'empty' | 'error'

export default function AddressInput(props: AddressInputProps) {
    const [origText, setOrigText] = useState(props.point.queryText)
    // controlled component pattern with initial value set from props
    const [text, setText] = useState(props.point.queryText)
    useEffect(() => setText(props.point.queryText), [props.point.queryText])

    // keep track of focus and toggle fullscreen display on small screens
    const [hasFocus, setHasFocus] = useState(false)
    const isSmallScreen = useMediaQuery({ query: '(max-width: 44rem)' })

    useEffect(() => {
        if (!hasFocus || !isSmallScreen) return
        document.body.dataset.addressSearchOpen = 'true'
        return () => {
            delete document.body.dataset.addressSearchOpen
        }
    }, [hasFocus, isSmallScreen])
    const prevPoint = props.index > 0 ? props.points[props.index - 1] : undefined
    const excludeCoord = prevPoint?.isInitialized ? prevPoint.coordinate : undefined

    // container for geocoding results which gets set by the geocoder class and set to empty if the underlying query
    // point gets changed from outside also gets filled with an item to select the current location as input if input
    // has focus and geocoding results are empty
    const [autocompleteItems, setAutocompleteItems] = useState<AutocompleteItem[]>([])
    const [searchState, setSearchState] = useState<SearchState>('idle')
    const [geocoder] = useState(
        new Geocoder(
            getApi(),
            (query, provider, hits) => {
                const items: AutocompleteItem[] = []
                const parseResult = AddressParseResult.parse(query, true)
                if (parseResult.hasPOIs()) items.push(new POIQueryItem(parseResult))

                hits.forEach(hit => {
                    const obj = hitToItem(hit)
                    items.push(
                        new GeocodingItem(
                            obj.mainText,
                            obj.secondText,
                            hit.point,
                            hit.extent ? hit.extent : getBBoxFromCoord(hit.point),
                        ),
                    )
                })

                setOrigText(query)
                setAutocompleteItems(items)
                setSearchState(items.length > 0 ? 'results' : 'empty')
            },
            () => setSearchState('loading'),
            () => {
                setAutocompleteItems([])
                setSearchState('error')
            },
        ),
    )

    // true if Enter or Tab was pressed before the suggestions for the current text arrived
    const selectFirstOnArrival = useRef(false)

    const [poiSearch] = useState(new ReverseGeocoder(getApi(), props.point, AddressParseResult.handleGeocodingResponse))

    // if item is selected we need to clear the autocompletion list
    useEffect(() => {
        if (props.point.isInitialized) {
            selectFirstOnArrival.current = false
            geocoder.cancel()
            setAutocompleteItems([])
            setSearchState('idle')
        }
    }, [props.point])

    useEffect(() => {
        if (!hasFocus) return
        if (isInitialFocus.current) {
            isInitialFocus.current = false
            return
        }
        if (text === '') {
            setAutocompleteItems(buildRecentItems(undefined, 5, excludeCoord))
            setSearchState('idle')
        }
    }, [hasFocus, excludeCoord])

    // highlighted result of geocoding results. Keep track which index is highlighted and change things on ArrowUp and Down
    // on Enter select highlighted result or the 0th if nothing is highlighted
    const [highlightedResult, setHighlightedResult] = useState<number>(-1)
    useEffect(() => setHighlightedResult(-1), [autocompleteItems])

    // for positioning of the autocomplete we need:
    const searchInputContainer = useRef<HTMLInputElement>(null)

    // to focus the input after clear button we need:
    const searchInput = useRef<HTMLInputElement>(null)

    const onKeypress = useCallback(
        (event: React.KeyboardEvent<HTMLInputElement>) => {
            if (event.key === 'Escape') {
                selectFirstOnArrival.current = false
                setText(origText)
                searchInput.current!.blur()
                return
            }

            switch (event.key) {
                case 'ArrowUp':
                case 'ArrowDown':
                    setHighlightedResult(i => {
                        if (i < 0) setText(origText)
                        const delta = event.key === 'ArrowUp' ? -1 : 1
                        const nextIndex = calculateHighlightedIndex(autocompleteItems.length, i, delta)
                        if (autocompleteItems.length > 0) {
                            if (nextIndex < 0) {
                                setText(origText)
                            } else if (nextIndex >= 0) {
                                const item = autocompleteItems[nextIndex]
                                if (item instanceof GeocodingItem || item instanceof RecentLocationItem)
                                    setText(item.mainText)
                                else setText(origText)
                            }
                        }
                        return nextIndex
                    })

                    event.preventDefault() // stop propagating event to input to avoid that cursor is moved to start when ArrowUp
                    break
                case 'Enter':
                case 'Tab':
                    // try to parse input as coordinate. Otherwise use the highlighted suggestion or the first one
                    const coordinate = textToCoordinate(text)
                    if (coordinate) {
                        props.onLocationSelected(text, undefined, coordinate)
                    } else if (highlightedResult >= 0) {
                        selectItem(autocompleteItems[highlightedResult])
                    } else if (searchState === 'loading') {
                        // the visible items still belong to an earlier text => wait for the matching ones
                        selectFirstOnArrival.current = true
                        if (event.key === 'Enter') return
                    } else if (autocompleteItems.length > 0) {
                        selectItem(autocompleteItems[0])
                    } else if (event.key === 'Enter' && !props.point.isInitialized && text.length >= 2) {
                        // nothing to choose from, e.g. after an error or when returning to the input => search again
                        selectFirstOnArrival.current = true
                        geocoder.request(text, biasCoord, getMap().getView().getZoom())
                        return
                    }
                    if (event.key === 'Enter') focusNextOrBlur()
                    break
            }
        },
        [autocompleteItems, highlightedResult, text, searchState, props.point],
    )

    const selectItem = (item: AutocompleteItem) => {
        selectFirstOnArrival.current = false
        if (item instanceof POIQueryItem) {
            handlePoiSearch(poiSearch, item.result, props.map)
            props.onLocationSelected(item.result.text(item.result.poi), undefined, undefined)
        } else if (item instanceof GeocodingItem || item instanceof RecentLocationItem) {
            props.onLocationSelected(item.mainText, item.secondText, item.point)
        }
    }

    useEffect(() => {
        if (searchState === 'loading' || !selectFirstOnArrival.current) return
        selectFirstOnArrival.current = false
        if (searchState !== 'results') return
        selectItem(autocompleteItems[0])
        // after Tab the focus has already moved on
        if (document.activeElement === searchInput.current) focusNextOrBlur()
    }, [searchState, autocompleteItems])

    const focusNextOrBlur = () => {
        const next = document
            .querySelector<HTMLElement>('[data-search-box]')!
            .querySelectorAll<HTMLInputElement>('input[type="text"]')[props.index + 1]
        if (next) next.focus()
        else searchInput.current!.blur()
    }

    // the "fullscreen" css is only defined for smallscreen
    const containerClass = hasFocus ? styles.fullscreen : ''
    const type = props.point.type

    // get the bias point for the geocoder
    const lonlat = toLonLat(getMap().getView().getCenter()!)
    const biasCoord = { lng: lonlat[0], lat: lonlat[1] }

    // do not focus on mobile as we would hide the map with the "input"-view
    const focusFirstInput = props.index == 0 && !isSmallScreen
    const isInitialFocus = useRef(focusFirstInput)

    return (
        <div className={containerClass}>
            <div
                ref={searchInputContainer}
                className={[
                    styles.inputContainer,
                    // show line (border) where input would be moved if dropped
                    props.dropPreviewIndex == props.index
                        ? props.dropPreviewIndex < props.moveStartIndex
                            ? styles.topBorder
                            : styles.bottomBorder
                        : {},
                ].join(' ')}
            >
                <PlainButton
                    className={styles.btnClose}
                    onMouseDown={
                        e => e.preventDefault() // prevents that input->onBlur is called when just "mouse down" event (lose focus only for onClick)
                    }
                    onClick={() => searchInput.current!.blur()}
                >
                    <ArrowBack />
                </PlainButton>
                <input
                    style={props.moveStartIndex == props.index ? { borderWidth: '2px', margin: '-1px' } : {}}
                    className={styles.input}
                    type="text"
                    autoFocus={focusFirstInput}
                    ref={searchInput}
                    autoComplete="off"
                    onChange={e => {
                        const query = e.target.value
                        selectFirstOnArrival.current = false
                        setText(query)
                        if (query === '') {
                            geocoder.cancel()
                            setAutocompleteItems(buildRecentItems(undefined, 5, excludeCoord))
                            setSearchState('idle')
                        } else {
                            const coordinate = textToCoordinate(query)
                            if (coordinate) {
                                geocoder.cancel()
                                setAutocompleteItems([])
                                setSearchState('idle')
                            } else {
                                if (query.length < 2) {
                                    setAutocompleteItems(buildRecentItems(query, 5, excludeCoord))
                                    setSearchState('idle')
                                }
                                geocoder.request(query, biasCoord, getMap().getView().getZoom())
                            }
                        }
                        props.onChange(query)
                    }}
                    onKeyDown={onKeypress}
                    onFocus={() => {
                        setHasFocus(true)
                        props.clearDragDrop()
                    }}
                    onBlur={() => {
                        setHasFocus(false)
                        setAutocompleteItems([])
                        if (selectFirstOnArrival.current) return // keep the search that Tab is waiting for
                        geocoder.cancel()
                        setSearchState('idle')
                    }}
                    value={text}
                    placeholder={tr(
                        type == QueryPointType.From ? 'from_hint' : type == QueryPointType.To ? 'to_hint' : 'via_hint',
                    )}
                />

                <PlainButton
                    tabIndex={-1}
                    style={text.length == 0 ? { display: 'none' } : {}}
                    className={styles.btnInputClear}
                    onMouseDown={
                        e => e.preventDefault() // prevents that input->onBlur is called when clicking the button (would hide this button and prevent onClick)
                    }
                    onClick={e => {
                        selectFirstOnArrival.current = false
                        geocoder.cancel()
                        setText('')
                        props.onChange('')
                        setAutocompleteItems(buildRecentItems(undefined, 5, excludeCoord))
                        setSearchState('idle')
                        // if we clear the text without focus then explicitly request it to improve usability:
                        searchInput.current!.focus()
                    }}
                >
                    <Cross />
                </PlainButton>

                <PlainButton
                    tabIndex={-1}
                    style={text.length == 0 && hasFocus ? {} : { display: 'none' }}
                    className={styles.btnCurrentLocation}
                    onMouseDown={
                        e => e.preventDefault() // prevents that input->onBlur is called when clicking the button (would hide this button and prevent onClick)
                    }
                    onClick={() => {
                        onCurrentLocationSelected((text, coord) => props.onLocationSelected(text, undefined, coord))
                        // but when clicked => we want to lose the focus e.g. to close mobile-input view
                        searchInput.current!.blur()
                    }}
                >
                    <CurrentLocationIcon />
                </PlainButton>

                {hasFocus && autocompleteItems.length > 0 && (
                    <ResponsiveAutocomplete
                        inputRef={searchInputContainer.current!}
                        index={props.index}
                        isSmallScreen={isSmallScreen}
                    >
                        <Autocomplete
                            items={autocompleteItems}
                            highlightedItem={autocompleteItems[highlightedResult]}
                            onSelect={item => {
                                selectFirstOnArrival.current = false
                                if (item instanceof GeocodingItem) {
                                    setText(item.toText())
                                    props.onLocationSelected(item.mainText, item.secondText, item.point)
                                } else if (item instanceof RecentLocationItem) {
                                    setText(item.toText())
                                    props.onLocationSelected(item.mainText, item.secondText, item.point)
                                } else if (item instanceof POIQueryItem) {
                                    handlePoiSearch(poiSearch, item.result, props.map)
                                    setText(item.result.text(item.result.poi))
                                }
                                focusNextOrBlur()
                            }}
                        />
                    </ResponsiveAutocomplete>
                )}
                {hasFocus && (searchState === 'loading' || searchState === 'empty' || searchState === 'error') && (
                    <SearchFeedback
                        state={searchState}
                        onRetry={() => geocoder.request(text, biasCoord, getMap().getView().getZoom())}
                    />
                )}
            </div>
        </div>
    )
}

export function SearchFeedback({ state, onRetry }: { state: SearchState; onRetry: () => void }) {
    const message =
        state === 'loading'
            ? 'Searching…'
            : state === 'empty'
              ? 'No matching places found. Try adding the locality or city.'
              : 'Search could not connect. Your connection or privacy protection may be blocking map services.'

    return (
        <div className={styles.searchFeedback} role="status" aria-live="polite">
            <p>{message}</p>
            {state === 'error' ? (
                <button
                    type="button"
                    className={styles.retryButton}
                    onMouseDown={event => event.preventDefault()}
                    onClick={onRetry}
                >
                    Try again
                </button>
            ) : null}
        </div>
    )
}

function buildRecentItems(filter?: string, limit?: number, excludeCoord?: Coordinate): RecentLocationItem[] {
    let recents = getRecentLocations(0)
    if (excludeCoord) recents = recents.filter(e => calcDist({ lat: e.lat, lng: e.lng }, excludeCoord) > 0)
    if (filter) {
        const lower = filter.toLowerCase()
        recents = recents.filter(
            e =>
                e.mainText.toLowerCase().startsWith(lower) ||
                e.secondText
                    .toLowerCase()
                    .split(/[\s,]+/)
                    .some(word => word.startsWith(lower)),
        )
    }
    if (limit) recents = recents.slice(0, limit)
    return recents.map(e => new RecentLocationItem(e.mainText, e.secondText, { lat: e.lat, lng: e.lng }))
}

function handlePoiSearch(poiSearch: ReverseGeocoder, result: AddressParseResult, map: Map) {
    if (!result.hasPOIs()) return

    const origExtent = map.getView().calculateExtent(map.getSize())
    const extent = transformExtent(origExtent, 'EPSG:3857', 'EPSG:4326')
    poiSearch.request(result, extent as Bbox)
}

function ResponsiveAutocomplete({
    inputRef,
    children,
    index,
    isSmallScreen,
}: {
    inputRef: HTMLElement
    children: ReactNode
    isSmallScreen: boolean
    index: number
}): JSX.Element {
    return (
        <>
            {isSmallScreen ? (
                <div className={styles.smallList}>{children}</div>
            ) : (
                <PopUp inputElement={inputRef} keepClearAtBottom={index > 5 ? 270 : 0}>
                    {children}
                </PopUp>
            )}
        </>
    )
}

function calculateHighlightedIndex(length: number, currentIndex: number, incrementBy: number) {
    const nextIndex = currentIndex + incrementBy
    if (nextIndex >= length) return -1
    if (nextIndex < -1) return length - 1
    return nextIndex
}

/**
 * This could definitely be achieved with an effect. But after trying for a while I saved some money and wrote it the
 * Way I know. If we hire an 10+ react developer, this should be changed.
 */
export class Geocoder {
    private requestId = 0
    private readonly timeout = new Timout(100)
    private readonly api: Api
    private readonly onSuccess: (query: string, provider: string, hits: GeocodingHit[]) => void
    private readonly onStart: () => void
    private readonly onError: () => void

    constructor(
        api: Api,
        onSuccess: (query: string, provider: string, hits: GeocodingHit[]) => void,
        onStart: () => void = () => undefined,
        onError: () => void = () => undefined,
    ) {
        this.api = api
        this.onSuccess = onSuccess
        this.onStart = onStart
        this.onError = onError
    }

    request(query: string, bias: Coordinate | undefined, zoom = 11) {
        this.requestAsync(query, bias, zoom).then(() => {})
    }

    cancel() {
        // invalidates last request if there is one
        this.getNextId()
    }

    async requestAsync(query: string, bias: Coordinate | undefined, zoom: number | undefined) {
        zoom = Math.round(zoom ?? 11)
        const provider = 'default'
        const currentId = this.getNextId()
        this.timeout.cancel()
        if (!query || query.length < 2) return
        this.onStart()

        await this.timeout.wait()
        try {
            const options: Record<string, string> = bias
                ? { point: coordinateToText(bias), location_bias_scale: '0.5', zoom: '' + (zoom + 1) }
                : {}
            const result = await this.api.geocode(query, provider, options)
            const hits = Geocoder.filterDuplicates(result.hits)
            if (currentId === this.requestId) this.onSuccess(query, provider, hits)
        } catch (reason) {
            if (currentId === this.requestId) this.onError()
        }
    }

    private getNextId() {
        this.requestId++
        return this.requestId
    }

    static filterDuplicates(hits: GeocodingHit[]) {
        const set: Set<string> = new Set()
        return hits.filter(hit => {
            if (!set.has(hit.osm_id)) {
                set.add(hit.osm_id)
                return true
            }
            return false
        })
    }
}

export class ReverseGeocoder {
    private requestId = 0
    private readonly timeout = new Timout(200)
    private readonly api: Api
    private readonly onSuccess: (
        hits: ReverseGeocodingHit[],
        parseResult: AddressParseResult,
        queryPoint: QueryPoint,
    ) => void
    private readonly queryPoint: QueryPoint

    constructor(
        api: Api,
        queryPoint: QueryPoint,
        onSuccess: (hits: ReverseGeocodingHit[], parseResult: AddressParseResult, queryPoint: QueryPoint) => void,
    ) {
        this.api = api
        this.onSuccess = onSuccess
        this.queryPoint = queryPoint
    }

    cancel() {
        // invalidates last request if there is one
        this.getNextId()
    }

    request(query: AddressParseResult, bbox: Bbox) {
        this.requestAsync(query, bbox).then(() => {})
    }

    async requestAsync(parseResult: AddressParseResult, bbox: Bbox) {
        const currentId = this.getNextId()
        this.timeout.cancel()
        await this.timeout.wait()
        try {
            let hits: ReverseGeocodingHit[] = []
            if (parseResult.location) {
                let options: Record<string, string> = {
                    point: coordinateToText({ lat: (bbox[1] + bbox[3]) / 2, lng: (bbox[0] + bbox[2]) / 2 }),
                    location_bias_scale: '0.5',
                    zoom: '9',
                }
                const fwdSearch = await this.api.geocode(parseResult.location, 'default', options)
                if (fwdSearch.hits.length > 0) {
                    const bbox = fwdSearch.hits[0].extent
                        ? fwdSearch.hits[0].extent
                        : getBBoxFromCoord(fwdSearch.hits[0].point, 0.01)
                    if (bbox) hits = await this.api.reverseGeocode(parseResult.query, bbox)
                }
            } else {
                hits = await this.api.reverseGeocode(parseResult.query, bbox)
            }
            if (currentId === this.requestId) this.onSuccess(hits, parseResult, this.queryPoint)
        } catch (reason) {
            // A failed POI lookup should not create an unhandled promise rejection.
            return
        }
    }

    private getNextId() {
        this.requestId++
        return this.requestId
    }
}

class Timout {
    private readonly delay: number
    private handle: number = 0

    constructor(delay: number) {
        this.delay = delay
    }

    wait() {
        return new Promise(resolve => {
            this.handle = window.setTimeout(resolve, this.delay)
        })
    }

    cancel() {
        clearTimeout(this.handle)
    }
}
