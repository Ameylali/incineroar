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
    global: { statements: 67, branches: 79, functions: 85, lines: 67 },
  },
};

const jestConfig = async (): Promise<Config> => ({
  ...(await createJestConfig(config)()),
  // these packages only ship ES modules
  transformIgnorePatterns: ['/node_modules/(?!(jose|@razr/formdata)/)'],
});

export default jestConfig;
