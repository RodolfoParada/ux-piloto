const fs = require('node:fs');

const KNOWN_LOCATIONS = [
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
];

function findChromeExecutable() {
  const fromEnvironment = process.env.CHROME_PATH;
  if (fromEnvironment && fs.existsSync(fromEnvironment)) {
    return fromEnvironment;
  }
  const found = KNOWN_LOCATIONS.find((location) => fs.existsSync(location));
  if (!found) {
    throw new Error('No se encontró Chrome. Define la variable CHROME_PATH con la ruta del ejecutable.');
  }
  return found;
}

module.exports = { findChromeExecutable };
