const fs = require('node:fs');
const path = require('node:path');

const apiBase = (process.argv[2] || process.env.API_BASE_URL || '').trim();
if (!apiBase.startsWith('https://') && !apiBase.startsWith('http://')) {
  console.error('Indica la URL del servidor de captura: npm run build:pages -- https://tu-servidor.example');
  process.exit(1);
}

const source = path.join(__dirname, '..', 'public');
const target = path.join(__dirname, '..', 'docs');
fs.rmSync(target, { recursive: true, force: true });
fs.cpSync(source, target, { recursive: true });

const indexPath = path.join(target, 'index.html');
const html = fs.readFileSync(indexPath, 'utf8').replace(
  /(<meta name="ux-capture-api-base" content=")[^"]*(")/,
  (_match, open, close) => `${open}${apiBase.replace(/"/g, '')}${close}`
);
fs.writeFileSync(indexPath, html);
fs.writeFileSync(path.join(target, '.nojekyll'), '');

console.log(`Interfaz generada en docs/ apuntando a ${apiBase}`);
