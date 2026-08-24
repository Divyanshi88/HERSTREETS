export function getAuthRedirectUrl(currentHref = window.location.href): string {
    const currentUrl = new URL(currentHref)
    const appPath = `${currentUrl.pathname.replace(/\/+$/, '')}/`
    return new URL(appPath, currentUrl.origin).toString()
}
