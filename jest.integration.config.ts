import type { Config } from 'jest';
import nextJest from 'next/jest.js';

const createJestConfig = nextJest({ dir: './' });

const config: Config = {
  clearMocks: true,
  testEnvironment: 'node',
  testMatch: ['**/*.integration.test.ts'],
  // npm run test:integration turns coverage on, like npm test
  coverageProvider: 'v8',
  coverageDirectory: 'coverage/integration',
  coverageReporters: ['lcov', 'text-summary'],
  // the server boundary these tests own: request handlers, server actions,
  // the database layer and the auth proxy
  collectCoverageFrom: [
    'app/api/**/*.ts',
    'app/**/actions.ts',
    'src/actions/**/*.ts',
    'src/db/**/*.ts',
    'proxy.ts',
    '!**/*.test.ts',
    '!app/dev/**',
  ],
  // a ratchet: raise these when coverage goes up, never lower them
  coverageThreshold: {
    global: { statements: 88, branches: 84, functions: 91, lines: 88 },
    // only the import route's tests run the import here, through its main
    // path; scrap.test.ts covers its failure paths. V8 counts a function's
    // branches once it runs, so this file has its own floor instead of
    // pulling the global one down
    './src/actions/scrap.ts': {
      statements: 76,
      branches: 47,
      functions: 70,
      lines: 76,
    },
  },
};

const jestConfig = async (): Promise<Config> => ({
  ...(await createJestConfig(config)()),
  // these packages only ship ES modules. The MongoDB driver loads `os` with
  // import(), which Jest can't run untransformed: it would connect without
  // the client metadata the server requires
  transformIgnorePatterns: [
    '/node_modules/(?!(jose|@razr/formdata)/|mongodb/lib/runtime_adapters\\.js$)',
  ],
});

export default jestConfig;
