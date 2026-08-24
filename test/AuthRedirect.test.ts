import { getAuthRedirectUrl } from '@/auth/authRedirect'

describe('auth redirect URL', () => {
    it('preserves the GitHub Pages project path', () => {
        expect(
            getAuthRedirectUrl(
                'https://divyanshi88.github.io/HERSTREETS/?point=28.67,77.34&profile=foot#access_token=hidden',
            ),
        ).toBe('https://divyanshi88.github.io/HERSTREETS/')
    })

    it('keeps root-hosted deployments at the origin root', () => {
        expect(getAuthRedirectUrl('https://herstreet.example/?profile=foot')).toBe('https://herstreet.example/')
    })

    it('normalizes a project path without a trailing slash', () => {
        expect(getAuthRedirectUrl('https://divyanshi88.github.io/HERSTREETS')).toBe(
            'https://divyanshi88.github.io/HERSTREETS/',
        )
    })
})
