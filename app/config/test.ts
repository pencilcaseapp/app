import type { Config } from '.';

export function getConfigTest(): Config {
  return {
    environment: 'test',

    instanceId: `local-${process.pid}`,

    appUrl: 'http://localhost:3000',
    websiteUrl: 'http://localhost:5173',

    server: {
      port: 3000,
      host: 'localhost',
    },

    db: {
      url: 'postgresql://postgres:postgres@localhost:5434/db',
    },

    live: {},

    jobs: {},

    storage: {
      endpoint: 'http://localhost:9090',
      region: 'us-east-1',
      bucket: 'pencil-case-test',
      accessKeyId: 's3mock',
      secretAccessKey: 's3mock',
    },

    email: {
      from: {
        name: 'pencil case',
        email: 'inbox@pencilcase.app',
      },
    },

    csrf: {
      secret: 's3cr3t',
    },

    invite: {
      code: 'super-secret',
    },

    creem: {
      apiUrl: 'https://creem.invalid',
      apiKey: 'creem_test_apikey',
      productId: 'prod_test',
      webhookSecret: 'whsec-test',
    },

    testAccounts: {
      code: '000000',
      emails: [],
      domains: ['pencilcase.test', 'pro.pencilcase.test'],
      proDomains: ['pro.pencilcase.test'],
    },

    session: {
      secure: false,
      secret: 's3cr3t',
    },
  };
}
