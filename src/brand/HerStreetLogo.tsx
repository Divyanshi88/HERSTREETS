import styles from './HerStreetLogo.module.css'

interface HerStreetLogoProps {
    decorative?: boolean
    compact?: boolean
    className?: string
}

export default function HerStreetLogo({ decorative = false, compact = false, className = '' }: HerStreetLogoProps) {
    return (
        <span
            className={`${styles.logo} ${compact ? styles.compact : ''} ${className}`.trim()}
            aria-hidden={decorative || undefined}
            aria-label={decorative ? undefined : 'HerStreet home'}
            role={decorative ? undefined : 'img'}
        >
            <svg className={styles.mark} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
                <rect width="64" height="64" rx="14" className={styles.paper} />
                <path d="M18 14c0 12 3 19 14 19s12 7 7 23" className={styles.plumRoute} />
                <path d="M46 14c0 12-3 19-14 19s-12 7-7 23" className={styles.pinkRoute} />
                <circle cx="32" cy="33" r="5" className={styles.observation} />
            </svg>
            <span className={styles.wordmark}>
                HER<span>STREET</span>
            </span>
        </span>
    )
}
