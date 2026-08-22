import { Component } from 'react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    console.error(error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="error-boundary">
        <div>
          <p className="error-boundary-kicker">Runtime fault</p>
          <h1>This view could not render</h1>
          <p>Cloud data remains safe. Reload the dashboard to restore connected views.</p>
          <button type="button" onClick={() => window.location.reload()}>Reload dashboard</button>
        </div>
      </main>
    );
  }
}
