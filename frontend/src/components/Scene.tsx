import { createRoot, extend, useFrame, useThree, type ReconcilerRoot } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  PointLight,
  SphereGeometry,
  MeshBasicMaterial,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { COLS, ringOf, ROWS, useTiles, type TileState } from '../lib/useTiles';
import { still } from '../styles/motion';

// Registering only what is used keeps the rest of three.js out of the bundle.
extend({
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  MeshBasicMaterial,
  PointLight,
  SphereGeometry,
});

const colours = [new Color('#c6ff3d'), new Color('#cfc2ec'), new Color('#00d9c0')];

function Tile({
  i,
  state,
  hit,
  box,
}: {
  i: number;
  state: TileState;
  hit: boolean;
  box: RoundedBoxGeometry;
}) {
  const mesh = useRef<Mesh>(null);
  const dot = useRef<Mesh>(null);
  const spin = useRef({ angle: 0, target: 0, speed: 0, pop: 0 });
  const height = ((i * 7) % 5) * 0.13;
  useEffect(() => {
    if (!hit) return;
    spin.current.target += Math.PI;
    spin.current.pop = 1;
  }, [hit]);
  useFrame(({ clock }, delta) => {
    const m = mesh.current!;
    const dt = Math.min(delta, 0.05);
    const t = still() ? 9 : clock.elapsedTime - ringOf(i) * 0.13;
    const built = t <= 0 ? 0 : 1 - 2 ** (-9 * Math.min(1, t / 0.9));
    m.scale.setScalar(Math.max(0.001, built));
    m.position.y =
      height - (1 - built) * 3 + (still() ? 0 : Math.sin(clock.elapsedTime * 0.9 + i) * 0.05);
    const s = spin.current;
    s.speed += ((s.target - s.angle) * 120 - s.speed * 13) * dt;
    s.angle += s.speed * dt;
    m.rotation.x = s.angle;
    const material = m.material as MeshStandardMaterial;
    material.color.lerp(colours[state]!, Math.min(1, dt * 7));
    material.emissive.copy(material.color);
    material.emissiveIntensity = MathUtils.lerp(
      material.emissiveIntensity,
      state === 0 ? 0.3 : 0.02,
      0.1,
    );
    s.pop = Math.max(0, s.pop - dt * 1.1);
    const d = dot.current!;
    d.scale.setScalar(Math.max(0.001, Math.sin(s.pop * Math.PI)));
    d.position.y = height + 0.35 + (1 - s.pop) * 0.9;
  });
  const x = (i % COLS) - (COLS - 1) / 2;
  const z = Math.floor(i / COLS) - (ROWS - 1) / 2;
  return (
    <group position={[x * 1.12, 0, z * 1.12]}>
      <mesh ref={mesh} geometry={box}>
        <meshStandardMaterial color={colours[state]} roughness={0.35} />
      </mesh>
      <mesh ref={dot}>
        <sphereGeometry args={[0.13, 12, 12]} />
        <meshBasicMaterial color="#ff3d8b" />
      </mesh>
    </group>
  );
}

function Campus({ active }: { active: boolean }) {
  const { tiles, last } = useTiles(active);
  const group = useRef<Group>(null);
  const aim = useRef<{ x: number; y: number } | null>(null);
  const box = useMemo(() => new RoundedBoxGeometry(1, 0.34, 1, 4, 0.13), []);
  const setFrameloop = useThree((s) => s.setFrameloop);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    setFrameloop(still() ? 'demand' : active ? 'always' : 'never');
    invalidate();
  }, [active, setFrameloop, invalidate]);
  useEffect(() => {
    const mouse = (e: PointerEvent) => {
      if (e.pointerType === 'mouse')
        aim.current = { x: e.clientY / innerHeight - 0.5, y: e.clientX / innerWidth - 0.5 };
    };
    // Phones that ask for permission keep the slow drift: a prompt here would be rude.
    const gyro = (e: DeviceOrientationEvent) => {
      if (e.beta === null || e.gamma === null) return;
      aim.current = {
        x: MathUtils.clamp((e.beta - 45) / 60, -0.5, 0.5),
        y: MathUtils.clamp(e.gamma / 60, -0.5, 0.5),
      };
    };
    addEventListener('pointermove', mouse);
    addEventListener('deviceorientation', gyro);
    return () => {
      removeEventListener('pointermove', mouse);
      removeEventListener('deviceorientation', gyro);
    };
  }, []);
  useFrame(({ clock }) => {
    if (still()) return;
    const g = group.current!;
    const max = MathUtils.degToRad(16); // aim is -0.5 to 0.5, so 8 degrees each way
    const drift = (clock.elapsedTime * Math.PI * 2) / 10;
    const to = aim.current ?? { x: Math.sin(drift) * 0.3, y: Math.cos(drift) * 0.3 };
    g.rotation.x = MathUtils.lerp(g.rotation.x, to.x * max, 0.08);
    g.rotation.y = MathUtils.lerp(g.rotation.y, to.y * max, 0.08);
  });
  return (
    <>
      <hemisphereLight args={['#ffffff', '#6c2bff', 1.1]} />
      <directionalLight position={[4, 8, 3]} intensity={1.5} />
      <pointLight position={[-5, 1, 4]} color="#ff3d8b" intensity={40} />
      <group ref={group}>
        {tiles.map((state, i) => (
          <Tile key={i} i={i} state={state} hit={i === last} box={box} />
        ))}
      </group>
    </>
  );
}

export default function Scene() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = host.current!;
    const canvas = document.createElement('canvas');
    element.append(canvas);
    const root: ReconcilerRoot<HTMLCanvasElement> = createRoot(canvas);
    let visible = true;
    const draw = () => {
      const { width, height } = element.getBoundingClientRect();
      if (!width || !height) return;
      root
        .configure({
          size: { width, height, top: 0, left: 0 },
          dpr: Math.min(devicePixelRatio, 1.5),
          orthographic: true,
          camera: {
            position: [8, 7.5, 8],
            zoom: Math.min(width / 9.4, height / 5.9),
            near: 0.1,
            far: 60,
          },
          gl: { antialias: true, alpha: true },
          frameloop: 'demand',
          flat: true, // no tone mapping, so volt stays volt
        })
        .render(<Campus active={visible} />);
    };
    const size = new ResizeObserver(draw);
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry!.isIntersecting;
      draw();
    });
    size.observe(element);
    seen.observe(element);
    return () => {
      size.disconnect();
      seen.disconnect();
      root.unmount();
      canvas.remove();
    };
  }, []);
  return <div ref={host} aria-hidden className="size-full" />;
}
