import { Component, StrictMode, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { HostScreen } from './HostScreen';
import { JoinScreen } from './JoinScreen';
import { Local } from './Local';
import '@fontsource/archivo/400';
import '@fontsource/archivo/500';
import '@fontsource/archivo/600';
import '@fontsource/archivo/700';
import '@fontsource/big-shoulders-display/700';
import '@fontsource/big-shoulders-display/800';
import '@fontsource/big-shoulders-display/900';
import '@fontsource/old-standard-tt/400';
import '@fontsource/old-standard-tt/400-italic';
import '@fontsource/old-standard-tt/700';
import './styles.css';

type Route = { name: 'home' } | { name: 'local' } | { name: 'host' } | { name: 'join'; code: string };

function routeFromHash(): Route {
  const h = location.hash;
  if (h === '#/local') return { name: 'local' };
  if (h === '#/host') return { name: 'host' };
  if (h.startsWith('#/join')) return { name: 'join', code: h.split('/')[2] ?? '' };
  return { name: 'home' };
}

function App() {
  const [route, setRoute] = useState<Route>(routeFromHash);
  useEffect(() => {
    const on = () => setRoute(routeFromHash());
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  const go = (hash: string) => (location.hash = hash);

  if (route.name === 'local') return <Local onExit={() => go('')} />;
  if (route.name === 'host') return <HostScreen onExit={() => go('')} />;
  if (route.name === 'join') return <JoinScreen initialCode={route.code} onExit={() => go('')} />;
  return (
    <main className="home">
      <h1 className="wordmark">Exchange</h1>
      <p className="lede">Buy the land. Take it public. Own the board.</p>
      <div className="home-actions">
        <button className="primary huge" onClick={() => go('#/host')}>
          Host on this screen
        </button>
        <button className="huge" onClick={() => go('#/join')}>
          Join with a code
        </button>
        <button className="link" onClick={() => go('#/local')}>
          Test mode: play every seat on one screen
        </button>
        <a className="link home-back" href="../">
          All games
        </a>
      </div>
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
    const clear = () => {
      for (const k of Object.keys(localStorage)) if (k.startsWith('exchange.')) localStorage.removeItem(k);
      location.hash = '';
      location.reload();
    };
    return (
      <main className="home">
        <h1 className="wordmark">Exchange</h1>
        <p className="lede">Something broke loading this screen, most likely a game saved by an older version.</p>
        <div className="home-actions">
          <button className="primary huge" onClick={clear}>
            Clear saved games and start over
          </button>
          <button className="link" onClick={() => location.reload()}>
            Try again
          </button>
        </div>
      </main>
    );
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Rescue>
      <App />
    </Rescue>
  </StrictMode>,
);
