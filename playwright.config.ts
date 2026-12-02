import { defineConfig, devices } from "@playwright/test";
const port=Number(process.env.HUMAN_API_TEST_PORT??4174);
const baseURL=`http://localhost:${port}`;
const production=process.env.HUMAN_API_TEST_PRODUCTION==="1";
export default defineConfig({
  testDir:"./tests",testMatch:"*.spec.ts",workers:2,timeout:65_000,expect:{timeout:15000},
  fullyParallel:true,reporter:"list",
  use:{...devices["Desktop Chrome"],baseURL,trace:"retain-on-failure",
    launchOptions:{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,args:["--no-sandbox"]}},
  webServer:{command:`npm run ${production?"start":"dev"} -- --port ${port}`,url:baseURL+"/api/health",timeout:90_000,
    env:{NEXT_PUBLIC_DEMO_MODE:"true",NEXT_PUBLIC_APP_URL:baseURL,DEMO_DATA_DIR:process.env.HUMAN_API_TEST_DATA_DIR??"/tmp/human-api-e2e"}}
});
