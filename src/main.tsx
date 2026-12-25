import { render } from 'preact';
import '@fontsource/newsreader/400.css';
import '@fontsource/newsreader/600.css';
import '@fontsource/newsreader/700.css';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/unifrakturmaguntia/400.css';
import '@fontsource/oswald/500.css';
import '@fontsource/oswald/700.css';
import '@fontsource/outfit/400.css';
import '@fontsource/outfit/500.css';
import '@fontsource/outfit/600.css';
import '@fontsource/outfit/700.css';
import './ui/styles.css';
import './ui/modern.css';
import { App } from './ui/App';

// Temat sätts före första renderingen så att startskärmen inte blinkar i fel stil.
try { if (localStorage.getItem('borsraidern-tema') !== 'klassisk') document.documentElement.classList.add('theme-modern'); } catch { document.documentElement.classList.add('theme-modern'); }

render(<App />, document.getElementById('app')!);
