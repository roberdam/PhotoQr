import { chromium } from 'playwright-core'
export function browser(args = []) {
  const path = process.env.CHROME_PATH
  return chromium.launch({ headless: true, args, ...(path ? { executablePath: path } : { channel: 'chrome' }) })
}
