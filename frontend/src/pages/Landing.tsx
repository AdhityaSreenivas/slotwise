import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';
import { useEffect, useLayoutEffect, useRef, type PointerEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAvailabilities, useResources } from '../api/hooks';
import Magnetic from '../components/Magnetic';
import Tiles from '../components/Tiles';
import { Button, Skeleton } from '../components/ui';
import { dateKey } from '../lib/time';
import { duration } from '../styles/motion';

gsap.registerPlugin(ScrollTrigger, SplitText);

const chat = [
  ['Court 2, 6 PM?', 'self-start', -1, -1],
  ['Me, booking it', 'self-end', 1, -0.5],
  ['Taken!', 'self-start', -0.6, 0.6],
  ['I said first', 'self-end', 0.8, 0.4],
  ['Who has the form link?', 'self-start', -0.9, 1],
  ['We are already here...', 'self-end', 1, 1],
] as const;

function Section({ children, dark }: { children: ReactNode; dark?: boolean }) {
  return (
    <section className={`relative px-4 py-16 ${dark ? 'on-dark text-white' : 'text-ink'}`}>
      <div aria-hidden className={`wipe absolute inset-0 ${dark ? 'bg-night' : 'bg-paper'}`} />
      <div className="relative mx-auto max-w-5xl">{children}</div>
    </section>
  );
}

export default function Landing() {
  const root = useRef<HTMLDivElement>(null);
  const tilt = useRef<HTMLDivElement>(null);
  const resources = useResources();
  const list = resources.data ?? [];
  const days = useAvailabilities(
    list.map((r) => r.id),
    dateKey(),
  );
  const freeNow = days.reduce(
    (sum, d) => sum + (d.data?.slots.filter((s) => s.status === 'free').length ?? 0),
    0,
  );
  const ready = list.length > 0 && days.every((d) => d.data);
  const steps = [
    ['See', ready ? freeNow : 0, 'free slots today, visible without signing in.'],
    ['Book', 2, 'taps from a free slot to your ticket.'],
    ['Check in', 15, 'minutes after the start to enter the venue code, or the slot is released.'],
  ] as const;

  useLayoutEffect(() => {
    const media = gsap.matchMedia(root);
    media.add(
      { full: '(prefers-reduced-motion: no-preference)', wide: '(min-width: 768px)' },
      (context) => {
        const { full, wide } = context.conditions!;
        if (!full) return;
        const lenis = new Lenis();
        lenis.on('scroll', ScrollTrigger.update);
        const raf = (t: number) => lenis.raf(t * 1000);
        gsap.ticker.add(raf);
        const amp = wide ? 1 : 0.5;

        const split = SplitText.create('h1', { type: 'words', mask: 'words' });
        gsap.from(split.words, { yPercent: 110, stagger: 0.06, duration: 0.7, ease: 'expo.out' });
        gsap.from('.sub', { opacity: 0, delay: 0.5, duration: duration.reveal });
        const wave = gsap.utils
          .toArray<SVGGElement>('.tile')
          .sort((a, b) => Number(a.dataset.wave) - Number(b.dataset.wave));
        gsap.from(wave, {
          scale: 0.6,
          opacity: 0,
          transformOrigin: '50% 50%',
          delay: 0.6,
          stagger: 0.04,
          duration: 0.4,
          ease: 'expo.out',
        });

        const story = gsap.timeline({
          scrollTrigger: {
            trigger: '.story',
            start: 'top top',
            end: '+=120%',
            pin: true,
            scrub: true,
          },
        });
        gsap.utils.toArray<HTMLElement>('.bubble').forEach((el) => {
          story.to(
            el,
            {
              x: Number(el.dataset.x) * 120 * amp,
              y: Number(el.dataset.y) * 100 * amp,
              rotation: Number(el.dataset.x) * 20 * amp,
              opacity: 0,
              ease: 'none',
            },
            0,
          );
        });
        story.from('.clean', { opacity: 0, scale: 0.8, ease: 'none' }, 0.3);

        gsap.from('.step', {
          y: 40,
          opacity: 0,
          stagger: 0.1,
          duration: duration.reveal,
          ease: 'expo.out',
          scrollTrigger: { trigger: '.steps', start: 'top 80%' },
        });
        gsap.utils.toArray<HTMLElement>('.wipe').forEach((el) => {
          gsap.fromTo(
            el,
            { clipPath: 'inset(100% 0 0 0)' },
            {
              clipPath: 'inset(0% 0 0 0)',
              duration: duration.reveal,
              scrollTrigger: { trigger: el, start: 'top 90%' },
            },
          );
        });
        return () => {
          gsap.ticker.remove(raf);
          lenis.destroy();
          split.revert();
        };
      },
    );
    return () => media.revert();
  }, []);

  // Numbers count up and preview tiles slide in once the data is here.
  useEffect(() => {
    if (!ready || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const context = gsap.context(() => {
      gsap.from('.preview', {
        x: 40,
        opacity: 0,
        stagger: 0.06,
        duration: duration.reveal,
        ease: 'expo.out',
        scrollTrigger: { trigger: '.previews', start: 'top 85%' },
      });
      gsap.utils.toArray<HTMLElement>('.count').forEach((el) => {
        gsap.from(el, {
          textContent: 0,
          snap: { textContent: 1 },
          duration: duration.cinematic,
          scrollTrigger: { trigger: el, start: 'top 90%' },
        });
      });
      ScrollTrigger.refresh();
    }, root);
    return () => context.revert();
  }, [ready]);

  const move = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const x = e.clientX / innerWidth - 0.5;
    const y = e.clientY / innerHeight - 0.5;
    tilt.current!.style.transform = `perspective(900px) rotateX(${-y * 12}deg) rotateY(${x * 12}deg)`;
  };

  return (
    <div ref={root} className="overflow-x-clip bg-night">
      <header className="on-dark mx-auto flex max-w-5xl items-center justify-between px-4 py-3 text-white">
        <span className="font-display text-xl font-extrabold">Slotwise</span>
        <Link to="/login" className="flex min-h-11 items-center px-3 font-semibold">
          Sign in
        </Link>
      </header>
      <main>
        <section
          onPointerMove={move}
          className="on-dark mx-auto grid max-w-5xl items-center gap-8 px-4 py-10 text-white md:grid-cols-2"
        >
          <div>
            <h1 className="text-[clamp(2.5rem,8vw,5rem)] leading-[1.02] font-extrabold">
              Book the court. Not the argument.
            </h1>
            <p className="sub my-5 text-lg text-haze">
              Sports courts, lab equipment and seminar rooms. See what is free, book it, check in.
            </p>
            <Magnetic to="/app">See what&apos;s free</Magnetic>
          </div>
          <div ref={tilt} className="transition-transform duration-200">
            <div className="drift">
              <Tiles />
            </div>
          </div>
        </section>

        <div className="story flex min-h-svh items-center px-4 py-10">
          <div className="mx-auto grid w-full max-w-3xl items-center gap-6 md:grid-cols-2">
            <div className="on-dark text-white">
              <h2 className="mb-3 text-2xl">Before</h2>
              <ul aria-label="A group chat with clashing claims" className="flex flex-col gap-2">
                {chat.map(([text, side, x, y]) => (
                  <li
                    key={text}
                    data-x={x}
                    data-y={y}
                    className={`bubble rounded-2xl bg-night px-4 py-2 ${side}`}
                  >
                    {text}
                  </li>
                ))}
              </ul>
            </div>
            <div className="clean rounded-2xl bg-card p-5 text-ink">
              <h2 className="mb-2 text-2xl">After</h2>
              <p className="font-semibold">Badminton Court 2</p>
              <p className="font-mono">6:00 PM to 7:00 PM</p>
              <p className="mt-3 rounded-xl bg-volt p-3 font-semibold text-void">
                One slot, one owner.
              </p>
            </div>
          </div>
        </div>

        <Section>
          <h2 className="mb-6 text-3xl">How it works</h2>
          <ol className="steps grid grid-cols-1 gap-4 md:grid-cols-3">
            {steps.map(([title, number, text]) => (
              <li key={title} className="step rounded-2xl border border-line bg-card p-5">
                <span className="count font-mono text-5xl text-electric">{number}</span>
                <h3 className="mt-2 text-xl">{title}</h3>
                <p className="text-muted">{text}</p>
              </li>
            ))}
          </ol>
        </Section>

        <Section dark>
          <h2 className="mb-6 text-3xl">Available right now</h2>
          {resources.isPending && <Skeleton className="h-32" />}
          {resources.isError && !resources.data && (
            <p>
              The list did not load. <Button onClick={() => void resources.refetch()}>Retry</Button>
            </p>
          )}
          <ul className="previews grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
            {list.map((r, i) => (
              <li key={r.id} className="preview">
                <Link
                  to={`/r/${r.id}`}
                  className="block min-h-24 rounded-2xl bg-card p-4 text-ink active:scale-[0.97]"
                >
                  <span className="block font-semibold">{r.name}</span>
                  <span className="font-mono text-electric">
                    {days[i]?.data
                      ? `${days[i].data.slots.filter((s) => s.status === 'free').length} free today`
                      : 'Checking'}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>

        <Section>
          <div className="text-center">
            <h2 className="mb-5 text-3xl">Your slot is waiting.</h2>
            <Magnetic to="/app">See what&apos;s free</Magnetic>
          </div>
        </Section>
      </main>
    </div>
  );
}
