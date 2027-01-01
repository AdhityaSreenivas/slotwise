import { Component, lazy, Suspense, useState, type ReactNode } from 'react';
import Tiles from './Tiles';

const Scene = lazy(() => import('./Scene'));

const strong = () => {
  const nav = navigator as Navigator & {
    connection?: { saveData?: boolean };
    deviceMemory?: number;
  };
  if (nav.connection?.saveData || (nav.deviceMemory ?? 8) < 4 || navigator.hardwareConcurrency < 4)
    return false;
  const gl = document.createElement('canvas').getContext('webgl2');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return Boolean(gl);
};

class OrElse extends Component<{ children: ReactNode; other: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  render() {
    return this.state.failed ? this.props.other : this.props.children;
  }
}

/** The 3D grid, or the same grid in SVG on devices that should not run WebGL. */
export default function Hero3D() {
  const [webgl] = useState(strong);
  const flat = (
    <div className="grid size-full place-items-center">
      <Tiles className="w-full max-w-3xl" />
    </div>
  );
  if (!webgl) return flat;
  return (
    <OrElse other={flat}>
      <Suspense fallback={null}>
        <Scene />
      </Suspense>
    </OrElse>
  );
}
