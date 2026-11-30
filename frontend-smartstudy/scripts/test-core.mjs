// Portable, no-browser runner for Jasmine/Angular HttpTestingController logic tests.
// Does not render Angular templates or substitute for Karma browser validation.
import { createRequire } from "node:module";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

const require = createRequire(import.meta.url);
const jasmineRequire = require("jasmine-core");
const jasmine = jasmineRequire.core(jasmineRequire);
const env = jasmine.getEnv();
Object.assign(globalThis, jasmineRequire.interface(jasmine, env));
await import("zone.js/node");
await import("zone.js/testing");
await import("@angular/compiler");
// Only browser-independent stores/services and component class logic are tested here.
// This lightweight document supports Angular test-module teardown, not rendering.
const storage = new Map();
if (typeof globalThis.document === "undefined") {
  globalThis.document = { cookie: "", querySelectorAll: () => [] };
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: (key) => storage.delete(key),
      clear: () => storage.clear(),
    },
  });
}
const { getTestBed } = await import("@angular/core/testing");
const { BrowserDynamicTestingModule, platformBrowserDynamicTesting } =
  await import("@angular/platform-browser-dynamic/testing");
getTestBed().initTestEnvironment(BrowserDynamicTestingModule, platformBrowserDynamicTesting());
const dir = mkdtempSync(join(process.cwd(), ".core-tests-"));
try {
  const tests = process.argv.slice(2);
  if (!tests.length)
    tests.push(
      "src/app/core/study.store.spec.ts",
      "src/app/core/auth.store.spec.ts",
      "src/app/core/auth.guard.spec.ts",
      "src/app/core/api.interceptor.spec.ts",
      "src/app/features/auth/login.component.spec.ts",
      "src/app/features/flashcards/flashcards.component.spec.ts",
      "src/app/features/flashcards/intensive-review.component.spec.ts",
      "src/app/features/flashcards/practice-selection.component.spec.ts",
      "src/app/features/documents/document-detail.component.spec.ts",
    );
  const bundle = join(dir, "specs.mjs");
  await build({
    stdin: {
      contents: tests.map((test) => "import " + JSON.stringify("./" + test) + ";").join("\n"),
      resolveDir: process.cwd(),
    },
    outfile: bundle,
    bundle: true,
    packages: "external",
    platform: "node",
    format: "esm",
    tsconfig: "tsconfig.spec.json",
  });
  await import(pathToFileURL(bundle).href);
  let passed = 0;
  let failed = 0;
  let skipped = 0;
  env.configure({ random: false });
  env.addReporter({
    specDone(result) {
      if (result.status === "passed") passed++;
      else if (result.status === "failed") {
        failed++;
        console.error("FAIL:", result.fullName);
        for (const error of result.failedExpectations) console.error(error.message, error.stack);
      } else skipped++;
    },
    jasmineDone(result) {
      for (const error of result.failedExpectations ?? []) console.error(error.message, error.stack);
      console.log(
        `Jasmine core: ${passed} passed, ${failed} failed, ${skipped} skipped; ${result.overallStatus}`,
      );
      process.exitCode = result.overallStatus === "passed" ? 0 : 1;
    },
  });
  await env.execute();
} finally {
  rmSync(dir, { recursive: true, force: true });
}
