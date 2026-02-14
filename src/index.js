import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import reportWebVitals from './reportWebVitals';
import { resetRecoverableAppState } from './featureFlags';

class RootErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error) {
    try {
      const attempted = sessionStorage.getItem('roomDesigner.recovery.attempted') === '1';
      if (!attempted) {
        sessionStorage.setItem('roomDesigner.recovery.attempted', '1');
        sessionStorage.setItem('roomDesigner.recovered', '1');
        resetRecoverableAppState();
        window.location.reload();
        return;
      }
    } catch {
      // no-op
    }
    console.error('Root crash:', error);
  }

  handleReset = () => {
    resetRecoverableAppState();
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', fontFamily: 'Inter, Arial, sans-serif', padding: 16 }}>
        <div style={{ maxWidth: 520, width: '100%', border: '1px solid #ddd', borderRadius: 12, padding: 20, background: '#fff' }}>
          <h2 style={{ marginTop: 0 }}>Something went wrong</h2>
          <p style={{ color: '#555' }}>The app hit an unexpected error. You can safely reset recoverable app data and continue.</p>
          <div style={{ display: 'flex', gap: 10 }}>
            <button onClick={this.handleReset} style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid #ccc', cursor: 'pointer' }}>Reset app data</button>
            <button onClick={() => window.location.reload()} style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid #ccc', cursor: 'pointer' }}>Reload</button>
          </div>
        </div>
      </div>
    );
  }
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <RootErrorBoundary>
      <App />
    </RootErrorBoundary>
  </React.StrictMode>
);

// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals
reportWebVitals();
