import { SUPPORT_EMAIL, accessRequestMailto } from '../../lib/support'

describe('accessRequestMailto', () => {
  test('opens an email to support with a subject and a short draft', () => {
    const link = accessRequestMailto()
    expect(link.startsWith(`mailto:${SUPPORT_EMAIL}?`)).toBe(true)

    const params = new URLSearchParams(link.split('?')[1])
    expect(params.get('subject')).toBe('Stopline access request')
    expect(params.get('body')).toContain('Number of vehicles:')
    expect(params.get('body')).toContain('Number of drivers:')
  })

  test('encodes spaces and line breaks so mail apps read them', () => {
    const link = accessRequestMailto('team@example.test')
    expect(link).toContain('mailto:team@example.test?subject=Stopline%20access%20request&body=')
    expect(link).not.toMatch(/\s/)
    expect(link).toContain('%0A')
  })
})
