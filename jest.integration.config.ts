import type { Config } from 'jest';
import nextJest from 'next/jest.js';

const createJestConfig = nextJest({ dir: './' });

const config: Config = {
  clearMocks: true,
  testEnvironment: 'node',
  testMatch: ['**/*.integration.test.ts'],
};

const jestConfig = async (): Promise<Config> => ({
  ...(await createJestConfig(config)()),
  // these packages only ship ES modules
  transformIgnorePatterns: ['/node_modules/(?!(jose|@razr/formdata)/)'],
});

export default jestConfig;
