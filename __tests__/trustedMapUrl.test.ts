import { isTrustedOpenStreetMapUrl } from '@/lib/security/trustedMapUrl';

describe('trusted OpenStreetMap navigation', () => {
  it.each([
    'https://www.openstreetmap.org/search?query=India',
    'https://openstreetmap.org/',
    'https://tile.openstreetmap.org/0/0/0.png',
  ])('accepts approved HTTPS OpenStreetMap origins: %s', url => {
    expect(isTrustedOpenStreetMapUrl(url)).toBe(true);
  });

  it.each([
    'http://www.openstreetmap.org/',
    'https://notopenstreetmap.org/',
    'https://openstreetmap.org.evil.example/',
    'https://openstreetmap.org@evil.example/',
    'https://user:password@openstreetmap.org/',
    'https://openstreetmap.org:444/',
    'javascript:alert(1)',
    'file:///etc/passwd',
    'https://example.com',
    'not-a-url',
  ])('rejects untrusted navigation: %s', url => {
    expect(isTrustedOpenStreetMapUrl(url)).toBe(false);
  });
});
