import { render } from 'preact';
import '@fontsource/montserrat/latin-400.css';
import '@fontsource/montserrat/latin-500.css';
import '@fontsource/montserrat/latin-600.css';
import '@fontsource/montserrat/latin-700.css';
import './styles.css';
import { App } from './app';

// After a release the new service worker has removed the old hashed chunks, so a lazy
// import (Auswertung, PDF) can 404 in the already open page. Reloading fetches the new build.
window.addEventListener('vite:preloadError', () => location.reload());

void navigator.storage?.persist?.();

render(<App />, document.getElementById('app')!);
