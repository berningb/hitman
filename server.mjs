import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const files = new Map([
  ['/sculta-kits.js', ['sculta-kits.js', 'text/javascript']],
  ['/storyboard', ['storyboard.html', 'text/html']],
  ['/storyboard.js', ['storyboard.js', 'text/javascript']],
  ['/', ['index.html', 'text/html']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/geometry.js', ['geometry.js', 'text/javascript']],
  ['/shaders.js', ['shaders.js', 'text/javascript']],
  ['/world.js', ['world.js', 'text/javascript']],
  ['/city.js', ['city.js', 'text/javascript']],
  ['/people.js', ['people.js', 'text/javascript']],
  ['/city-life.js', ['city-life.js', 'text/javascript']],
  ['/style.css', ['style.css', 'text/css']],
  ['/art/concepts/skyline-nyc-16bit.png', ['art/concepts/skyline-nyc-16bit.png', 'image/png']],
]);
const port = Number(process.env.PORT || 4173);

createServer(async (request, response) => {
  const asset = files.get(request.url?.split('?')[0]);
  if (!asset) {
    response.writeHead(404).end('Not found');
    return;
  }
  try {
    const [name, type] = asset;
    const body = await readFile(new URL(name, import.meta.url));
    response.writeHead(200, { 'Content-Type': type.startsWith('text/') ? type + '; charset=utf-8' : type, 'Cache-Control': 'no-store' }).end(body);
  } catch (error) {
    console.error(error);
    response.writeHead(500).end('Could not load the requested file');
  }
}).listen(port, '127.0.0.1', () => console.log('Social Fabric → http://127.0.0.1:' + port));

