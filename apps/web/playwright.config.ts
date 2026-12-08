import { defineConfig } from "@playwright/test";

const isCI = Boolean(process.env.CI);

// Invoke Vite directly with the active Node binary so local Windows (fnm/Smart App Control)
// and CI Linux run the exact same preview server over the production build.
const previewCommand = `"${process.execPath}" ./node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4173 --strictPort`;

export default defineConfig({
  testDir: "./e2e",
  snapshotPathTemplate: "{testDir}/__snapshots__/{arg}{ext}",
  fullyParallel: false,
  workers: 1,
  retries: isCI ? 1 : 0,
  timeout: 60_000,
  expect: {
    timeout: 20_000,
  },
  reporter: isCI ? [["github"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL: "http://127.0.0.1:4173",
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    locale: "es-ES",
    timezoneId: "Europe/Madrid",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        browserName: "chromium",
        launchOptions: {
          args: isCI
            ? ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"]
            : ["--enable-webgl", "--ignore-gpu-blocklist"],
        },
      },
    },
  ],
  webServer: {
    command: previewCommand,
    url: "http://127.0.0.1:4173/",
    reuseExistingServer: !isCI,
    timeout: 30_000,
  },
});
