import shopfrontImage from './assets/street-demo-shopfront.jpg'
import junctionImage from './assets/street-demo-junction.jpg'
import rainImage from './assets/street-demo-rain.jpg'

export type StreetFeatureKind = 'lighting' | 'sidewalk' | 'road condition' | 'visibility' | 'crowding'

export interface StreetImageFeature {
    kind: StreetFeatureKind
    status: string
    confidence: number
    visibleEvidence: string
    limitation: string
}

export interface StreetImageDemoScene {
    id: string
    title: string
    context: string
    image: string
    alt: string
    provenance: string
    license: string
    privacyHandling: string
    features: StreetImageFeature[]
}

const provenance = 'HerStreet generated demo illustration'
const license = 'Owned fictional demo asset · HerStreet project use'
const privacyHandling = 'No people, faces, number plates, addresses or live-location metadata are present.'

export const STREET_IMAGE_DEMO_SCENES: StreetImageDemoScene[] = [
    {
        id: 'shopfront-avenue',
        title: 'Bright shopfront avenue',
        context: 'Fictional early-evening frame · dry weather',
        image: shopfrontImage,
        alt: 'Illustrated fictional avenue with glowing shopfronts and a broad clear pavement.',
        provenance,
        license,
        privacyHandling,
        features: [
            {
                kind: 'lighting',
                status: 'Bright across most of the frame',
                confidence: 94,
                visibleEvidence: 'Several lamps and shop windows cast overlapping light.',
                limitation: 'Brightness beyond this single view is unknown.',
            },
            {
                kind: 'sidewalk',
                status: 'Wide and unobstructed',
                confidence: 91,
                visibleEvidence: 'The illustrated pavement edge remains visible from front to back.',
                limitation: 'Small surface changes may not be visible.',
            },
            {
                kind: 'road condition',
                status: 'Dry and even-looking',
                confidence: 84,
                visibleEvidence: 'No puddles or large breaks are drawn in the road surface.',
                limitation: 'An image cannot test grip or hidden damage.',
            },
            {
                kind: 'visibility',
                status: 'Long open sightline',
                confidence: 89,
                visibleEvidence: 'Few objects interrupt the view along the avenue.',
                limitation: 'Conditions can change outside the frame.',
            },
            {
                kind: 'crowding',
                status: 'Cannot be estimated',
                confidence: 100,
                visibleEvidence: 'The fictional illustration intentionally contains no people.',
                limitation: 'This demo cannot describe real footfall.',
            },
        ],
    },
    {
        id: 'residential-junction',
        title: 'Mixed-light residential junction',
        context: 'Fictional dusk frame · dry weather',
        image: junctionImage,
        alt: 'Illustrated fictional residential junction with mixed pools of light and uneven paving.',
        provenance,
        license,
        privacyHandling,
        features: [
            {
                kind: 'lighting',
                status: 'Mixed light and shadow',
                confidence: 88,
                visibleEvidence: 'Lamp pools are separated by darker areas.',
                limitation: 'The camera exposure may change how dark areas appear.',
            },
            {
                kind: 'sidewalk',
                status: 'Uneven at the corner',
                confidence: 92,
                visibleEvidence: 'Cracked and raised paving edges are visible in the foreground.',
                limitation: 'The height of each change cannot be measured precisely.',
            },
            {
                kind: 'road condition',
                status: 'Mostly even-looking',
                confidence: 77,
                visibleEvidence: 'The junction surface appears continuous in the visible area.',
                limitation: 'Hidden or out-of-frame damage is unknown.',
            },
            {
                kind: 'visibility',
                status: 'Partly reduced at the corner',
                confidence: 81,
                visibleEvidence: 'A wall interrupts the sightline around one turn.',
                limitation: 'The image cannot show what is behind the corner.',
            },
            {
                kind: 'crowding',
                status: 'Cannot be estimated',
                confidence: 100,
                visibleEvidence: 'The fictional illustration intentionally contains no people.',
                limitation: 'One empty frame would not prove typical activity.',
            },
        ],
    },
    {
        id: 'rainy-walkway',
        title: 'Rain-affected construction walkway',
        context: 'Fictional late-afternoon frame · after rain',
        image: rainImage,
        alt: 'Illustrated fictional wet walkway with plain construction barriers and a partial obstruction.',
        provenance,
        license,
        privacyHandling,
        features: [
            {
                kind: 'lighting',
                status: 'Soft overcast light',
                confidence: 86,
                visibleEvidence: 'The frame has diffuse daylight without strong shadows.',
                limitation: 'Later lighting conditions cannot be inferred.',
            },
            {
                kind: 'sidewalk',
                status: 'Partly obstructed',
                confidence: 95,
                visibleEvidence: 'A plain temporary barrier narrows the illustrated walkway.',
                limitation: 'The remaining width cannot be measured reliably.',
            },
            {
                kind: 'road condition',
                status: 'Wet with visible puddles',
                confidence: 96,
                visibleEvidence: 'Reflections and pooled water appear on the surface.',
                limitation: 'Water depth and slipperiness cannot be determined.',
            },
            {
                kind: 'visibility',
                status: 'Moderate, with an interrupted edge',
                confidence: 83,
                visibleEvidence: 'Barriers block part of the forward view.',
                limitation: 'The scene beyond the obstruction is unknown.',
            },
            {
                kind: 'crowding',
                status: 'Cannot be estimated',
                confidence: 100,
                visibleEvidence: 'The fictional illustration intentionally contains no people.',
                limitation: 'The demo contains no live crowd information.',
            },
        ],
    },
]
