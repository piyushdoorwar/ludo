import { bindings, defineConfig, exports } from "cf/config";
import * as entrypoint from "./src/worker.ts" with { type: "cf-worker" };

export default defineConfig(({ mode }) => ({
  worker: {
    name: "ludo",
    entrypoint,
    compatibilityDate: "2026-12-08",
    domains: ["ludo.piyushdoorwar.com"],
    workersDev: false,
    assets: {
      notFoundHandling: "none",
      runWorkerFirst: ["/api/*", "/auth/*"],
    },
    // Errors only (PUB-03): the log of every request would keep IP addresses and room links.
    observability: { enabled: true, redactQueryString: true, logs: { enabled: true, invocationLogs: false } },
    exports: {
      Room: exports.durableObject({ storage: "sqlite" }),
      Limits: exports.durableObject({ storage: "sqlite" }),
    },
    env: {
      ASSETS: bindings.assets(),
      // Signs the sign-in cookie. A secret set in Cloudflare, never in this file.
      SESSION_KEY: bindings.secret(),
      // Public by design. Rooms stay closed while it is empty (spec section 11).
      GOOGLE_CLIENT_ID: bindings.text(mode === "test" ? "test-client" : "488695285776-tgucknt76t798i1ok0s7jnas0ssjtkb2.apps.googleusercontent.com"),
      GOOGLE_CERTS_URL: bindings.text("https://www.googleapis.com/oauth2/v3/certs"),
      BOT_MS: bindings.text(mode === "test" ? "60" : "1800"),
      ROOM_TTL_SECONDS: bindings.text(mode === "test" ? "3" : "86400"),
    },
  },
}));
