import { defineConfig } from "@playwright/test";
const apiPort = process.env.BHASHA_TEST_API_PORT || "8000";
const webPort = process.env.BHASHA_TEST_WEB_PORT || "3100";
export default defineConfig({
  testDir: "tests", use: {baseURL:"http://127.0.0.1:"+webPort,viewport:{width:390,height:844},channel:process.env.BHASHA_BROWSER_CHANNEL},
  webServer: process.env.BHASHA_TEST_EXTERNAL ? undefined : [
    {command:"python -m uvicorn main:app --app-dir ../api --port "+apiPort,url:"http://127.0.0.1:"+apiPort+"/health",reuseExistingServer:!process.env.CI,timeout:120000},
    {command:"npm start -- --hostname 127.0.0.1 --port "+webPort,url:"http://127.0.0.1:"+webPort,reuseExistingServer:!process.env.CI,timeout:120000}
  ]
});

