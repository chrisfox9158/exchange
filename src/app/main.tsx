import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Local } from './Local';
import '@fontsource/archivo/400';
import '@fontsource/archivo/500';
import '@fontsource/archivo/600';
import '@fontsource/archivo/700';
import '@fontsource/big-shoulders-display/700';
import '@fontsource/big-shoulders-display/800';
import '@fontsource/big-shoulders-display/900';
import './styles.css';

type Route = 'home' | 'local';

function routeFromHash(): Route {
  return location.hash === '#/local' ? 'local' : 'home';
}

function App() {
  const [route, setRoute] = useState<Route>(routeFromHash);
  useEffect(() => {
    const on = () => setRoute(routeFromHash());
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  const go = (r: Route) => (location.hash = r === 'home' ? '' : `#/${r}`);

  if (route === 'local') return <Local onExit={() => go('home')} />;
  return (
    <main className="home">
      <h1 className="wordmark">Exchange</h1>
      <p className="lede">Buy the land. Take it public. Own the board.</p>
      <div className="home-actions">
        <button className="primary huge" onClick={() => go('local')}>
          Test on this screen
        </button>
      </div>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
