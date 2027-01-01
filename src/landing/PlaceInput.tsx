import { KeyboardEvent, useEffect, useId, useState } from 'react'
import { getApi } from '@/api/Api'
import { GeocodingHit } from '@/api/graphhopper'
import { coordinateToText, hitToItem } from '@/Converters'
import { Coordinate } from '@/utils'
import styles from './LandingPage.module.css'

const MIN_QUERY_LENGTH = 3
const DEBOUNCE_MS = 250
const MAX_SUGGESTIONS = 5

export interface PlaceValue {
    text: string
    /** Set only when a suggestion was chosen; typing again clears it. */
    coordinate: Coordinate | null
}

interface Suggestion {
    id: string
    mainText: string
    secondText: string
    coordinate: Coordinate
}

/** The one search behind the suggestions and the lookup of typed text, so both agree on the best match. */
export async function searchPlaces(query: string, near?: Coordinate | null) {
    const options: Record<string, string> = near
        ? { point: coordinateToText(near), location_bias_scale: '0.5', zoom: '12' }
        : {}
    return toSuggestions((await getApi().geocode(query, 'default', options)).hits)
}

function toSuggestions(hits: GeocodingHit[]): Suggestion[] {
    const seen = new Set<string>()
    const suggestions: Suggestion[] = []
    for (const hit of hits) {
        const { mainText, secondText } = hitToItem(hit)
        const label = `${mainText}|${secondText}`
        if (!mainText || seen.has(label)) continue
        seen.add(label)
        suggestions.push({ id: `${hit.osm_type}-${hit.osm_id}`, mainText, secondText, coordinate: hit.point })
    }
    return suggestions.slice(0, MAX_SUGGESTIONS)
}

export default function PlaceInput({
    label,
    name,
    icon,
    placeholder,
    value,
    onChange,
    near,
    describedBy,
}: {
    label: string
    name: string
    icon: string
    placeholder: string
    value: PlaceValue
    onChange: (value: PlaceValue) => void
    /** Places close to this coordinate are suggested first. */
    near?: Coordinate | null
    describedBy?: string
}) {
    const id = useId()
    const listId = `${id}-suggestions`
    const [suggestions, setSuggestions] = useState<Suggestion[]>([])
    const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
    const [open, setOpen] = useState(false)
    const [highlighted, setHighlighted] = useState(-1)
    const query = value.coordinate ? '' : value.text.trim()
    const nearText = near ? coordinateToText(near) : ''

    useEffect(() => {
        setSuggestions([])
        setHighlighted(-1)
        if (query.length < MIN_QUERY_LENGTH) {
            setStatus('idle')
            return
        }

        let active = true
        setStatus('loading')
        const timer = window.setTimeout(async () => {
            try {
                const places = await searchPlaces(query, near)
                if (!active) return
                setSuggestions(places)
                setStatus('ready')
            } catch {
                if (active) setStatus('error')
            }
        }, DEBOUNCE_MS)

        return () => {
            active = false
            window.clearTimeout(timer)
        }
    }, [query, nearText])

    const choose = (suggestion: Suggestion) => {
        onChange({ text: suggestion.mainText, coordinate: suggestion.coordinate })
        setOpen(false)
    }

    const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === 'Escape') {
            setOpen(false)
        } else if (suggestions.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
            event.preventDefault()
            setOpen(true)
            const step = event.key === 'ArrowDown' ? 1 : -1
            // -1 stands for the text field itself, so the arrows cycle through it as well.
            setHighlighted(current => {
                const next = current + step
                return next >= suggestions.length ? -1 : next < -1 ? suggestions.length - 1 : next
            })
        } else if (event.key === 'Enter' && open && suggestions.length) {
            event.preventDefault()
            choose(suggestions[Math.max(highlighted, 0)])
        }
    }

    const message =
        status === 'loading'
            ? 'Finding places…'
            : status === 'error'
              ? 'Suggestions are unavailable right now. You can still type a full address.'
              : status === 'ready' && suggestions.length === 0
                ? 'No matching places yet. Try adding a city.'
                : ''
    const showList = open && suggestions.length > 0

    return (
        <div className={styles.field}>
            <span className={styles.fieldIcon} aria-hidden="true">
                {icon}
            </span>
            <label className={styles.srOnly} htmlFor={id}>
                {label}
            </label>
            <input
                id={id}
                name={name}
                value={value.text}
                onChange={event => {
                    onChange({ text: event.target.value, coordinate: null })
                    setOpen(true)
                }}
                onFocus={() => setOpen(true)}
                onBlur={() => setOpen(false)}
                onKeyDown={handleKeyDown}
                placeholder={placeholder}
                autoComplete="off"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={showList}
                aria-controls={listId}
                aria-activedescendant={showList && highlighted >= 0 ? `${listId}-${highlighted}` : undefined}
                aria-describedby={describedBy}
            />
            {open && (showList || message) ? (
                // Keep focus in the field, otherwise its blur closes the list before the click arrives.
                <div className={styles.suggestions} onMouseDown={event => event.preventDefault()}>
                    {showList ? (
                        <ul id={listId} role="listbox" aria-label={`${label} suggestions`}>
                            {suggestions.map((suggestion, index) => (
                                <li
                                    key={suggestion.id}
                                    id={`${listId}-${index}`}
                                    role="option"
                                    aria-selected={index === highlighted}
                                    onClick={() => choose(suggestion)}
                                >
                                    <strong>{suggestion.mainText}</strong>
                                    {suggestion.secondText ? <span>{suggestion.secondText}</span> : null}
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p role="status">{message}</p>
                    )}
                </div>
            ) : null}
        </div>
    )
}
