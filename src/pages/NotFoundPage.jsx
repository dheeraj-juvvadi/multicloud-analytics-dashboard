import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <main className="route-fallback">
      <div>
        <p className="route-fallback-kicker">404</p>
        <h1>View not found</h1>
        <p>This analytics route is unavailable. Return to the connected dashboard.</p>
        <Link to="/" className="route-fallback-action">Return to dashboard</Link>
      </div>
    </main>
  );
}
