import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-700.css';
import '@fontsource/besley/latin-600.css';
import '@fontsource/besley/latin-800.css';
import '@fontsource/barlow-condensed/600';
import '@fontsource/barlow-condensed/700';
import '@fontsource/barlow-condensed/800';
import './styles.css';
import { Join } from './Phone';

// Phones never show the TV's scenes, so they don't download them.
const TV = lazy(() => import('./TV').then((m) => ({ default: m.TV })));

function App() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  const go = (h: string) => (location.hash = h);
  if (hash === '#/host') return <Suspense fallback={null}><TV onExit={() => go('')} /></Suspense>;
  if (hash.startsWith('#/join')) return <Join initialCode={hash.split('/')[2] ?? ''} onExit={() => go('')} />;
  return (
    <main className="phone form home">
      <h1>Dynasty</h1>
      <p>An early build of the horse racing game. Put this page on the TV and play from your phone.</p>
      <button className="go" onClick={() => go('#/host')}>Host on this screen</button>
      <button className="plain" onClick={() => go('#/join')}>Join with a code</button>
      <a href="../">All games</a>
    </main>
  );
}

/** If anything crashes, offer a way out instead of a blank page. */
class Rescue extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="phone form">
        <h1>Dynasty</h1>
        <p>Something broke on this screen. If this is the TV, it may not support 3D graphics (WebGL).</p>
        <button className="go" onClick={() => location.reload()}>Try again</button>
      </main>
    );
  }
}

// Canvas text needs its fonts loaded before the scenery is painted.
const ready = Promise.all(['700 20px "Barlow Condensed"', '800 20px "Barlow Condensed"'].map((f) => document.fonts.load(f))).catch(() => undefined);
void ready.then(() => createRoot(document.getElementById('root')!).render(<Rescue><App /></Rescue>));
