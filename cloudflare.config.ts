import { bindings, defineConfig, defineWorker } from "cf/config";
import { createWorkersResponseStoreServiceBindingConfig } from "@vinext/cloudflare/cache/config";

const responseStore = await createWorkersResponseStoreServiceBindingConfig({
  worker: {
    name: "cbh-youth-online-next-js-response-store",
    compatibilityDate: "2026-12-04",
  },
  bucket: "cbh-youth-online-next-js-response-store-cache-bodies",
});

export const responseStoreServiceBinding = responseStore.serviceBindingWorker;

export default defineConfig({
  accountId: "f4aded20d932d854189d9c05c36f5bfe",
  worker: defineWorker({
    ...responseStore.applicationWorker,
    name: "cbh-youth-online-next-js",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-04",
    domains: ["www.chuyenbienhoa.com", "chuyenbienhoa.com"],
    // Workers Logs, so a 1102 shows its outcome (exceededCpu vs
    // exceededMemory) and URL in the dashboard. Query strings are dropped:
    // /auth/set-token?code=... carries login codes.
    observability: {
      enabled: true,
      headSamplingRate: 0.3,
      redactQueryString: true,
    },
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      // Plain files from public/ are served straight from the asset store
      // without waking the Worker (every invocation counts toward its CPU and
      // memory limits; 1102 errors). /.well-known/*, /ads.txt and /egg stay
      // on the Worker because next.config.mjs sets headers / redirects /
      // rewrites for them.
      runWorkerFirst: [
        "/*",
        "!/_next/static/*",
        "!/*/_next/static/*",
        "!/images/*",
        "!/assets/*",
        "!/sounds/*",
        "!/sw.js",
        "!/favicon.ico",
        "!/robots.txt",
      ],
    },
    env: {
      ...responseStore.applicationWorker.env,
      ASSETS: bindings.assets(),
      IMAGES: bindings.images(),
    },
  }),
});
