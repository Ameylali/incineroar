import { Metadata } from 'next';

import Welcome from '@/src/components/Welcome';
import { getSiteUrl, SITE_DESCRIPTION, SITE_NAME } from '@/src/utils/seo';

export const metadata: Metadata = {
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    siteName: SITE_NAME,
    title: `${SITE_NAME} - Pokémon VGC Tools`,
    description: SITE_DESCRIPTION,
    url: '/',
  },
};

const Home = () => {
  const website = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: getSiteUrl().href,
    description: SITE_DESCRIPTION,
    inLanguage: 'en',
  };
  return (
    <main className="min-h-dvh bg-black text-white">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(website).replace(/</g, '\\u003c'),
        }}
      />
      <section className="h-dvh" aria-label="Welcome to FakeOut Labs">
        <Welcome showEnter />
      </section>
      <section
        className="mx-auto max-w-3xl px-6 pb-16"
        aria-labelledby="features"
      >
        <h2 id="features" className="mb-4 text-2xl font-semibold">
          Tools for competitive Pokémon VGC
        </h2>
        <p className="mb-6">
          Prepare for competitive battles with team management, training tools,
          and tournament metagame analysis in one place.
        </p>
        <h3 className="mb-2 text-xl font-semibold">
          Manage your Pokémon teams
        </h3>
        <p className="mb-6">
          Import and organize teams by format, season, and tags. Keep notes and
          review your team before your next battle.
        </p>
        <h3 className="mb-2 text-xl font-semibold">
          Track battles and training
        </h3>
        <p className="mb-6">
          Create training sessions, import Pokémon Showdown battles, and analyze
          matchups and key actions to review your performance.
        </p>
        <h3 className="mb-2 text-xl font-semibold">Explore the VGC metagame</h3>
        <p>
          Review tournament teams, Pokémon usage, moves, items, and abilities to
          understand competitive trends.
        </p>
      </section>
    </main>
  );
};

export default Home;
