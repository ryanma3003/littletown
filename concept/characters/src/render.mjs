// Render an HTML/SVG file to PNG with headless Chromium (transparent background supported).
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
const CHROME = process.env.CHROME || `${process.env.HOME}/Library/Caches/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-mac-arm64/chrome-headless-shell`;
export function render(input, output, w, h, { transparent = false, scale = 1 } = {}) {
  const args = ['--headless', '--disable-gpu', '--hide-scrollbars', `--force-device-scale-factor=${scale}`,
    `--screenshot=${resolve(output)}`, `--window-size=${w},${h}`];
  if (transparent) args.push('--default-background-color=00000000');
  args.push('file://' + resolve(input));
  execFileSync(CHROME, args, { stdio: 'pipe' });
}
