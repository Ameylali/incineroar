import { canIndexSite, getSiteUrl } from '../src/utils/seo';
import robots from './robots';
import sitemap from './sitemap';

describe('SEO discovery', () => {
  beforeEach(() => {
    jest.replaceProperty(process, 'env', {
      ...process.env,
      NEXT_PUBLIC_APP_URL: 'https://fakeout.example',
      NEXT_PUBLIC_ENVIRONMENT: 'prod',
      VERCEL_ENV: 'production',
    });
  });
  afterEach(() => jest.restoreAllMocks());

  it('publishes only the canonical public landing page', () => {
    expect(sitemap()).toEqual([{ url: 'https://fakeout.example/' }]);
    expect(robots()).toEqual({
      rules: {
        userAgent: '*',
        allow: '/',
        disallow: ['/api/', '/home', '/dev'],
      },
      sitemap: 'https://fakeout.example/sitemap.xml',
    });
  });

  it.each([
    { VERCEL_ENV: 'preview' },
    { VERCEL_ENV: 'development' },
    { NEXT_PUBLIC_ENVIRONMENT: 'qa' },
    { NEXT_PUBLIC_ENVIRONMENT: 'dev' },
    { NEXT_PUBLIC_APP_URL: 'http://localhost:3000' },
    { NEXT_PUBLIC_APP_URL: 'https://127.0.0.1' },
  ])('prevents non-public indexing for %j', (environment) => {
    Object.assign(process.env, environment);
    expect(canIndexSite()).toBe(false);
    expect(sitemap()).toEqual([]);
    expect(robots()).toEqual({ rules: { userAgent: '*', disallow: '/' } });
  });

  it('uses Vercel production URL instead of a preview deployment URL', () => {
    delete process.env.NEXT_PUBLIC_APP_URL;
    process.env.VERCEL_PROJECT_PRODUCTION_URL = 'fakeout.vercel.app';
    process.env.VERCEL_URL = 'fakeout-preview.vercel.app';
    expect(getSiteUrl().href).toBe('https://fakeout.vercel.app/');
  });

  it.each([
    'not a url',
    'ftp://fakeout.example',
    'https://fakeout.example/path',
    'https://fakeout.example/?query=value',
    'https://fakeout.example/#section',
    'https://user:password@fakeout.example',
  ])('rejects invalid canonical origins: %s', (url) => {
    process.env.NEXT_PUBLIC_APP_URL = url;
    expect(getSiteUrl).toThrow();
  });
});
