import React, { useCallback, useEffect, useRef, useState } from 'react'
import { QueryPoint, QueryPointType, QueryStoreState, RequestState } from '@/stores/QueryStore'
import { RouteStoreState } from '@/stores/RouteStore'
import { ErrorStoreState } from '@/stores/ErrorStore'
import styles from './MobileSidebar.module.css'
import Search from '@/sidebar/search/Search'
import ErrorMessage from '@/sidebar/ErrorMessage'
import { useMediaQuery } from 'react-responsive'
import { MarkerComponent } from '@/map/Marker'
import RoutingProfiles from '@/sidebar/search/routingProfiles/RoutingProfiles'
import OpenInputsIcon from './unfold.svg'
import CloseInputsIcon from './unfold_less.svg'
import CustomModelBox from '@/sidebar/CustomModelBox'
import { Map } from 'ol'
import { Coordinate } from '@/utils'
import PlainButton from '@/PlainButton'
import { tr } from '@/translation/Translation'
import Chevron from '@/sidebar/search/routingProfiles/chevron.svg'
import { findIcon } from '@/sidebar/search/routingProfiles/profileIcons'
import { RoutingProfile } from '@/api/graphhopper'
import { profileLabel } from '@/sidebar/search/routingProfiles/RoutingProfiles'

type MobileSidebarProps = {
    query: QueryStoreState
    route: RouteStoreState
    error: ErrorStoreState
    encodedValues: object[]
    drawAreas: boolean
    map: Map
}

export default function ({ query, route, error, encodedValues, drawAreas, map }: MobileSidebarProps) {
    const [showCustomModelBox, setShowCustomModelBox] = useState(false)
    // the search starts folded so that the map is the first thing people see
    const [isSmallSearchView, setIsSmallSearchView] = useState(true)

    // the following ref, callback and effect minimize the search view if there is any interaction outside the search panel
    const searchContainerRef = useRef<HTMLDivElement>(null)
    const handleWindowClick = useCallback((event: Event) => {
        const clickInside = event.target instanceof Node && searchContainerRef.current?.contains(event.target)
        if (!clickInside) setIsSmallSearchView(true)
    }, [])
    useEffect(() => {
        window.addEventListener('mousedown', handleWindowClick)
        window.addEventListener('touchstart', handleWindowClick)
        return () => {
            window.removeEventListener('mousedown', handleWindowClick)
            window.removeEventListener('touchstart', handleWindowClick)
        }
    })

    // make room for a new route, unless somebody is still typing an address or a custom model
    const isEditing = useRef(false)
    isEditing.current = showCustomModelBox
    useEffect(() => {
        if (hasResult(route) && !isEditing.current && !document.body.dataset.addressSearchOpen)
            setIsSmallSearchView(true)
    }, [route.routingResult])

    // query results get only the selected path as result list. If we like having just one path on the small layout we can change
    // the store so that it will only fetch a single route on mobile
    return (
        <div className={styles.sidebar}>
            <div
                className={isSmallSearchView ? styles.folded : styles.background}
                data-search-folded={isSmallSearchView}
                ref={searchContainerRef}
            >
                {isSmallSearchView ? (
                    <SmallSearchView
                        selectedProfile={query.routingProfile}
                        points={query.queryPoints}
                        onClick={() => setIsSmallSearchView(false)}
                    />
                ) : (
                    <div className={styles.btnCloseContainer}>
                        <RoutingProfiles
                            routingProfiles={query.profiles}
                            selectedProfile={query.routingProfile}
                            memorizedProfilePerGroup={query.memorizedProfilePerGroup}
                            showCustomModelBox={showCustomModelBox}
                            toggleCustomModelBox={() => setShowCustomModelBox(!showCustomModelBox)}
                            customModelBoxEnabled={query.customModelEnabled}
                        />
                        {showCustomModelBox && (
                            <CustomModelBox
                                customModelEnabled={query.customModelEnabled}
                                encodedValues={encodedValues}
                                customModelStr={query.customModelStr}
                                queryOngoing={query.currentRequest.subRequests[0]?.state === RequestState.SENT}
                                drawAreas={drawAreas}
                            />
                        )}
                        <Search points={query.queryPoints} profile={query.routingProfile} map={map} />
                        <button
                            type="button"
                            className={styles.btnCloseInputs}
                            aria-label="Collapse route search and travel modes"
                            aria-expanded="true"
                            onClick={() => setIsSmallSearchView(true)}
                        >
                            <CloseInputsIcon />
                        </button>
                    </div>
                )}
                {!error.isDismissed && <ErrorMessage error={error} />}
            </div>
        </div>
    )
}

function hasResult(route: RouteStoreState) {
    return route.routingResult.paths.length > 0
}

export function SmallSearchView(props: { points: QueryPoint[]; selectedProfile: RoutingProfile; onClick: () => void }) {
    const from = props.points[0]
    const to = props.points[props.points.length - 1]
    const isSmallHeight = useMediaQuery({ query: '(max-height: 36rem)' })
    const iconElement = React.createElement(findIcon(props.selectedProfile.name))
    const isEmpty = props.points.every(point => !point.queryText)

    return (
        <button
            type="button"
            className={styles.btnOpenContainer}
            aria-label={
                isEmpty
                    ? 'Where are you going? Open route search'
                    : `${profileLabel(props.selectedProfile.name)} selected — edit route and modes`
            }
            aria-expanded="false"
            onClick={props.onClick}
        >
            <div className={styles.profile}>{iconElement}</div>
            <div className={styles.mapView}>
                {isEmpty ? (
                    <span className={styles.searchPrompt}>Where are you going?</span>
                ) : (
                    <>
                        {!isSmallHeight && (
                            <SmallQueryPoint
                                text={from.queryText || 'Choose a starting point'}
                                color={from.color}
                                position={from.type}
                            />
                        )}
                        {!isSmallHeight && <IntermediatePoint points={props.points} />}
                        <SmallQueryPoint
                            text={to.queryText || 'Choose a destination'}
                            color={to.color}
                            position={to.type}
                        />
                    </>
                )}
            </div>
            <div className={styles.btnOpenInputs}>
                <OpenInputsIcon />
            </div>
        </button>
    )
}

// call this queryText, so that QueryPoints can be passed in as props because they have a fitting shape
function SmallQueryPoint({ text, color, position }: { text: string; color: string; position: QueryPointType }) {
    // @ts-ignore
    return (
        <div className={styles.mapViewRow}>
            <div className={styles.markerContainer}>
                <MarkerComponent color={color} />
            </div>
            <span className={getClassName(position)}>{text}</span>
        </div>
    )
}

function getClassName(position: QueryPointType) {
    switch (position) {
        case QueryPointType.To:
            return styles.queryPointText + ' ' + styles.queryPointTextTo
        case QueryPointType.Via:
            return styles.queryPointText + ' ' + styles.queryPointTextVia
        default:
            return styles.queryPointText
    }
}

function IntermediatePoint({ points }: { points: QueryPoint[] }) {
    // for a total number of three points display intermediate via point
    if (points.length === 3)
        return <SmallQueryPoint text={points[1].queryText} color={points[1].color} position={QueryPointType.Via} />

    // for more than total of three points display the number of via points
    if (points.length > 3)
        return (
            <SmallQueryPoint text={points.length - 2 + ' via points'} color={'#76D0F7'} position={QueryPointType.Via} />
        )

    return <div /> // in case of no via points display nothing
}
