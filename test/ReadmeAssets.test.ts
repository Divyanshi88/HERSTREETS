import fs from 'fs'
import path from 'path'

describe('README local assets and links', () => {
    it('points every repository-relative image and file link at an existing file', () => {
        const root = path.resolve(__dirname, '..')
        const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8')
        const htmlSources = Array.from(readme.matchAll(/(?:src|href)="(\.\/[^"#?]+)"/g), match => match[1])
        const markdownLinks = Array.from(readme.matchAll(/\]\((\.\/[^)#?]+)\)/g), match => match[1])
        const relativePaths = [...new Set([...htmlSources, ...markdownLinks])]

        expect(relativePaths.length).toBeGreaterThan(0)
        expect(relativePaths.filter(relativePath => !fs.existsSync(path.resolve(root, relativePath)))).toEqual([])
    })
})
