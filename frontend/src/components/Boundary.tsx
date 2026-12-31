import { Component, type ReactNode } from 'react';

/** Catches a failed page load (often a dropped connection) instead of going blank. */
export default class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="p-6 text-center">
        <p className="mb-3">This page did not load.</p>
        <button
          type="button"
          className="min-h-11 rounded-xl bg-tide px-4 font-semibold text-deep"
          onClick={() => location.reload()}
        >
          Reload
        </button>
      </div>
    );
  }
}
