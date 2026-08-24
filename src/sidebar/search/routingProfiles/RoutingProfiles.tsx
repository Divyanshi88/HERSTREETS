import React, { useEffect, useId, useMemo, useState } from 'react'
import styles from './RoutingProfiles.module.css'
import Dispatcher from '@/stores/Dispatcher'
import { SetVehicleProfile, SetVehicleProfileGroup } from '@/actions/Actions'
import { RoutingProfile } from '@/api/graphhopper'
import PlainButton from '@/PlainButton'
import { tr } from '@/translation/Translation'
import CustomModelBoxSVG from '@/sidebar/open_custom_model.svg'
import { icons } from '@/sidebar/search/routingProfiles/profileIcons'
import * as config from 'config'
import { ProfileGroupMap } from '@/utils'

export default function RoutingProfiles({
    routingProfiles,
    selectedProfile,
    memorizedProfilePerGroup,
    showCustomModelBox,
    toggleCustomModelBox,
    customModelBoxEnabled,
}: {
    routingProfiles: RoutingProfile[]
    selectedProfile: RoutingProfile
    memorizedProfilePerGroup: Record<string, string>
    showCustomModelBox: boolean
    toggleCustomModelBox: () => void
    customModelBoxEnabled: boolean
}) {
    const disclosureId = `routing-modes-${useId().replace(/:/g, '')}`
    const profileToGroup = ProfileGroupMap.create(config.profile_group_mapping)
    const visibleProfiles = useMemo(
        () =>
            routingProfiles.filter(
                profile => !profileToGroup[profile.name] || profile.name === profileToGroup[profile.name],
            ),
        [routingProfiles],
    )
    const walkingProfile = visibleProfiles.find(profile => profile.name === 'foot')
    const isWalkingSelected = selectedProfile.name === 'foot' || profileToGroup[selectedProfile.name] === 'foot'
    const [moreOpen, setMoreOpen] = useState(!isWalkingSelected)
    const customProfiles: Record<string, string[]> = {}
    routingProfiles.forEach(profile => {
        const key = (Object.keys(icons).find(icon => profile.name.startsWith(icon + '_')) || '') + '_'
        if (!icons[profile.name]) customProfiles[key] = [...(customProfiles[key] || []), profile.name]
    })

    useEffect(() => {
        setMoreOpen(!isWalkingSelected)
    }, [isWalkingSelected])
    const selectProfile = (profile: RoutingProfile) => {
        const groupName = profileToGroup[profile.name]
        Dispatcher.dispatch(groupName ? new SetVehicleProfileGroup(groupName) : new SetVehicleProfile(profile))
    }

    return (
        <section className={styles.profilesParent} aria-label="Travel mode">
            {walkingProfile && (
                <PlainButton
                    title="Walking"
                    aria-pressed={isWalkingSelected}
                    onClick={() => selectProfile(walkingProfile)}
                    className={`${styles.walkingButton} ${isWalkingSelected ? styles.selectedProfile : ''}`}
                >
                    {getIcon('foot', customProfiles)}
                    <span>
                        <strong>Walking</strong>
                        <small>HerStreet’s starting point</small>
                    </span>
                </PlainButton>
            )}
            <PlainButton
                className={styles.moreModesToggle}
                aria-expanded={moreOpen}
                aria-controls={disclosureId}
                onClick={() => setMoreOpen(value => !value)}
            >
                <span>
                    {isWalkingSelected ? 'More modes' : `More modes · ${profileLabel(selectedProfile.name)} selected`}
                </span>
                <span aria-hidden="true">{moreOpen ? '−' : '+'}</span>
            </PlainButton>
            <div id={disclosureId} className={styles.moreModes} hidden={!moreOpen}>
                <ul className={styles.profiles}>
                    {visibleProfiles
                        .filter(profile => profile !== walkingProfile)
                        .map(profile => {
                            const groupName = profileToGroup[profile.name]
                            const selected =
                                profile.name === selectedProfile.name ||
                                profile.name === profileToGroup[selectedProfile.name]
                            const activeName = groupName
                                ? memorizedProfilePerGroup[groupName] || profile.name
                                : profile.name
                            return (
                                <li key={profile.name}>
                                    <PlainButton
                                        title={tr(activeName)}
                                        aria-pressed={selected}
                                        onClick={() => selectProfile(profile)}
                                        className={`${styles.profileBtn} ${selected ? styles.selectedProfile : ''}`}
                                    >
                                        {customModelBoxEnabled && profile.name === selectedProfile.name && (
                                            <CustomModelBoxSVG className={styles.asIndicator} />
                                        )}
                                        {getIcon(icons[activeName] ? activeName : profile.name, customProfiles)}
                                        <span>{profileLabel(activeName)}</span>
                                    </PlainButton>
                                </li>
                            )
                        })}
                </ul>
                <PlainButton
                    title={tr('open_custom_model_box')}
                    className={`${styles.customModelButton} ${showCustomModelBox ? styles.enabledCMBox : ''}`}
                    aria-expanded={showCustomModelBox}
                    onClick={toggleCustomModelBox}
                >
                    <CustomModelBoxSVG />
                    <span>{customModelBoxEnabled ? 'Advanced routing active' : 'Advanced routing'}</span>
                </PlainButton>
            </div>
        </section>
    )
}

export function profileLabel(profileName: string) {
    const labels: Record<string, string> = {
        foot: 'Walking',
        car: 'Car',
        bike: 'Bike',
        mtb: 'Mountain bike',
        racingbike: 'Racing bike',
        motorcycle: 'Motorcycle',
        scooter: 'Scooter',
        truck: 'Truck',
        cargobike: 'Cargo bike',
    }
    return labels[profileName] || profileName.replace(/_/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase())
}

function getIcon(profileName: string, customProfiles: Record<string, string[]>) {
    const Icon = icons[profileName]
    if (Icon) return React.createElement(Icon)
    for (const [key, value] of Object.entries(customProfiles)) {
        const index = value.findIndex(profile => profile === profileName) + 1
        if (index > 0) {
            const BaseIcon = icons[key.slice(0, -1)] || icons.question_mark
            return (
                <span className={styles.iconContainer}>
                    {React.createElement(BaseIcon)}
                    <b className={styles.batchNumber}>{index}</b>
                </span>
            )
        }
    }
    return React.createElement(icons.question_mark)
}
