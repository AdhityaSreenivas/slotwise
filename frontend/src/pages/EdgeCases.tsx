import { Code, Warning } from '@phosphor-icons/react';
import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { buttonClass, Title } from '../components/ui';
import { caseCount, codeLink, groups, type EdgeCase } from '../lib/edgeCases';
import { still } from '../styles/motion';

function Case({ item }: { item: EdgeCase }) {
  return (
    <li
      id={item.id}
      className="flex scroll-mt-28 flex-col rounded-card border border-line bg-card p-6 target:ring-4 target:ring-electric"
    >
      <h3 className="text-2xl">{item.title}</h3>
      <p className="mt-3 font-semibold">{item.answer}</p>
      <p className="mt-3 text-muted">{item.why}</p>
      {item.limit && (
        <p className="mt-4 flex gap-2 rounded-2xl bg-haze p-4 text-sm">
          <Warning size={20} weight="bold" aria-hidden className="shrink-0" />
          <span>
            <strong className="font-semibold">The limit:</strong> {item.limit}
          </span>
        </p>
      )}
      <a
        href={codeLink(item.code)}
        target="_blank"
        rel="noreferrer"
        aria-label={`See the code: ${item.title}`}
        className="mt-auto inline-flex min-h-11 items-center gap-2 self-start pt-4 text-sm font-semibold text-electric underline underline-offset-4"
      >
        <Code size={18} weight="bold" aria-hidden /> See the code
      </a>
    </li>
  );
}

export default function EdgeCases() {
  const { hash } = useLocation();
  // The page is loaded lazily, so the browser looked for the anchor before it was there.
  useEffect(() => {
    if (hash)
      document
        .getElementById(hash.slice(1))
        ?.scrollIntoView({ behavior: still() ? 'auto' : 'smooth' });
  }, [hash]);

  return (
    <>
      <Title>What could go wrong?</Title>
      <p className="max-w-2xl text-xl">
        Booking a free court is easy. The hard part is everything around it. These are {caseCount}{' '}
        situations we planned for, what Slotwise does, why, and where it still falls short.
      </p>
      <nav aria-label="Topics" className="my-8 flex flex-wrap gap-2">
        {groups.map((group) => (
          <Link
            key={group.id}
            to={`#${group.id}`}
            className={`flex min-h-11 items-center rounded-full px-5 font-semibold ${group.tone}`}
          >
            {group.name}
          </Link>
        ))}
      </nav>
      {groups.map((group) => (
        <section key={group.id} id={group.id} className="mb-14 scroll-mt-28">
          <h2
            className={`mb-5 rounded-card px-6 py-5 text-2xl md:px-8 md:py-7 md:text-4xl ${group.tone}`}
          >
            {group.name}
          </h2>
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {group.cases.map((item) => (
              <Case key={item.id} item={item} />
            ))}
          </ul>
        </section>
      ))}
      <div className="flex flex-wrap gap-3">
        <Link to="/app" className={buttonClass()}>
          See what is free
        </Link>
        <Link to="/about" className={buttonClass('quiet')}>
          About Slotwise
        </Link>
      </div>
    </>
  );
}
