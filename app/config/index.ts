import { getConfigDev } from './dev';
import { getConfigProd } from './prod';
import { getConfigTest } from './test';

export interface Config {
  environment: 'development' | 'test' | 'prod';

  /** Unique per process — the live servers tell each other apart by it. */
  instanceId: string;

  /**
   * Where the app is reachable from the outside, without a trailing slash.
   * Only for links that leave the request/response cycle (emails); routes
   * build absolute URLs from the incoming request instead.
   */
  appUrl: string;

  /**
   * The marketing website, without a trailing slash. Its contact form
   * posts to `/contact` from the visitor's browser, so that route lets
   * this origin read its answer.
   */
  websiteUrl: string;

  server: {
    port: number;
    host: string;
  };

  db: {
    url: string;
  };

  live: {
    /**
     * Left out when the live server runs on its own: without it the process
     * neither propagates document updates nor sees the other instances, which
     * is what the test environment and a single instance want. Scoped to the
     * live server because the next thing wanting a Redis does not have to
     * share this one.
     */
    redis?: {
      host: string;
      port: number;
      password?: string;
      tls: boolean;
    };
  };

  jobs: {
    /**
     * The same Redis server as the live fan-out, configured separately so
     * the two can be split later. Left out when background jobs are off
     * entirely, which is what the test environment wants. BullMQ keeps its
     * keys under its own prefix, so sharing the server is safe.
     */
    redis?: {
      host: string;
      port: number;
      password?: string;
      tls: boolean;
    };
  };

  /**
   * S3-compatible object storage for what people add to documents, a Bunny
   * storage zone in prod. The bucket stays private: the app checks access
   * to the document before handing an object out.
   */
  storage: {
    endpoint: string;
    region: string;
    bucket: string;
    accessKeyId: string;
    secretAccessKey: string;

    /**
     * The Bunny pull zone in front of the storage zone, with token
     * authentication on. The app redirects to a signed URL there; without
     * it (dev and test) the app streams the object itself.
     */
    cdn?: {
      url: string;
      tokenKey: string;
    };
  };

  email: {
    apiToken?: string;
    from: {
      name: string;
      email: string;
    };
  };

  csrf: {
    secret: string;
  };

  invite: {
    /**
     * Redeeming `/invite/:code` with this code hands a signed in user the pro
     * features. One shared code, handed out to friends by hand until the
     * paid subscription exists.
     */
    code: string;
  };

  /**
   * The merchant of record selling the pro subscription. Its sandbox (dev)
   * and live mode (prod) are separate Creem environments with their own API
   * hosts, products, keys and webhook secrets. The host and the product are
   * fixed per environment, so prod cannot end up in the sandbox; only the
   * secrets come from the environment. See docs/subscriptions.md.
   */
  creem: {
    apiUrl: string;
    apiKey: string;
    /** The pro subscription product, created in the Creem dashboard. */
    productId: string;
    /** Signs incoming webhooks; from the dashboard's Developers page. */
    webhookSecret: string;
  };

  /**
   * Accounts that sign in with a fixed code instead of a mailed one, and
   * are never mailed a sign-in code: any address at one of `domains` (dev
   * and test, for e2e runs and Claude sessions) and the exact `emails` (the
   * app store reviewers in prod, which reads both from the environment so
   * the open source repository never shows them). Left out, nobody does.
   * An address at one of `proDomains` also starts on the paid plan, so an
   * e2e test reaches what Pro unlocks without a checkout (dev and test
   * only, prod has none).
   */
  testAccounts?: {
    code: string;
    emails: string[];
    domains: string[];
    proDomains: string[];
  };

  session: {
    secure: boolean;
    secret: string;
    domain?: string;
  };
}

export function getConfig(): Config {
  switch (process.env.ENV) {
    case 'development': {
      return getConfigDev();
    }

    case 'test': {
      return getConfigTest();
    }

    case 'prod': {
      return getConfigProd();
    }

    default: {
      return getConfigTest();
    }
  }
}
