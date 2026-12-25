/** Startar Börsraiderns motor som lokal server: npm run server */
import { startServer } from '../src/server/http';

const port = Number(process.env.PORT ?? 8787);
startServer(port).then(({ port: p }) => {
  console.log(`Börsraidern Norden – motorn lyssnar på http://localhost:${p}`);
  console.log(`Öppna gränssnittet med ?server=http://localhost:${p}`);
});
