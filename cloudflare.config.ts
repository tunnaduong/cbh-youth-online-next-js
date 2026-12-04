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
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ...responseStore.applicationWorker.env,
      ASSETS: bindings.assets(),
      IMAGES: bindings.images(),
    },
  }),
});
