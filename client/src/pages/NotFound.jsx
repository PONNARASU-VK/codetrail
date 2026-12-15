import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="card state" style={{ marginTop: 40 }}>
      <h1 className="grad-text" style={{ fontSize: '3.5rem' }}>404</h1>
      <h2>Page not found</h2>
      <p className="muted">The page you are looking for does not exist.</p>
      <Link className="btn primary" to="/">Go home</Link>
    </div>
  );
}
