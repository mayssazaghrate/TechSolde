import ReactDOM from 'react-dom/client';

const standalone = import.meta.env.VITE_STUDIO === 'false';
if (standalone) await import('./styles.css');
const { default: App } = standalone ? await import('./App.jsx') : await import('./studio/Studio.jsx');
ReactDOM.createRoot(document.getElementById('root')).render(<App />);
