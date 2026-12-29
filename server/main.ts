/**
 * Startar Börsraiderns server.
 *   npm run server     motorn för ett enspelarspel, bara på den egna datorn
 *   npm run klassrum   spelrum för hela klassen i skolans nät (flaggorna --klassrum --natverk)
 * Flaggor: --klassrum (spelrum), --natverk (svara i skolans nät, annars bara på den egna datorn), --port <nummer>, --dist <mapp>.
 */
import { resolve } from 'node:path';
import { startServer, startRoomServer, lanAddresses } from '../src/server/http';

// Ett oväntat fel får aldrig stoppa ett pågående klassrumsspel: logga och fortsätt.
process.on('uncaughtException', (e) => console.error('Oväntat fel:', e instanceof Error ? e.message : e));
process.on('unhandledRejection', (e) => console.error('Oväntat fel:', e instanceof Error ? e.message : e));

const args = process.argv.slice(2);
const has = (f: string) => args.includes(f);
const value = (f: string) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : undefined; };
const klassrum = has('--klassrum');
const natverk = has('--natverk');
const port = Number(value('--port') ?? process.env.PORT ?? (klassrum ? 8788 : 8787));

if (klassrum) {
  const distDir = resolve(value('--dist') ?? 'dist');
  startRoomServer({ port, natverk, distDir }).then(({ port: p, room }) => {
    const hosts = natverk ? lanAddresses() : [];
    console.log('');
    console.log('  Börsraidern Norden – spelrum');
    console.log('');
    console.log(`  Rumskod:   ${room.code}`);
    console.log('');
    if (hosts.length) {
      console.log('  Eleverna öppnar en av länkarna och skriver in rumskoden:');
      for (const h of hosts) console.log(`    http://${h}:${p}/`);
    } else if (natverk) {
      console.log('  Datorn verkar inte vara ansluten till något nätverk. Eleverna kan inte nå servern.');
    } else {
      console.log(`  Bara den här datorn kan ansluta: http://localhost:${p}/`);
      console.log('  Starta med --natverk för att låta eleverna ansluta i skolans nät.');
    }
    console.log('');
    console.log('  Lärarens livevy (fungerar bara på den här datorn):');
    console.log(`    http://localhost:${p}/larare?nyckel=${room.hostKey}`);
    console.log('');
    console.log('  Avsluta med Ctrl+C.');
  });
} else {
  startServer(port).then(({ port: p }) => {
    console.log(`Börsraidern Norden – motorn lyssnar på http://localhost:${p}`);
    console.log(`Öppna gränssnittet med ?server=http://localhost:${p}`);
  });
}
