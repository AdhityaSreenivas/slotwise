import { Link } from 'react-router-dom';
import { buttonClass, Title } from '../components/ui';

export default function NotFound() {
  return (
    <div className="flex flex-col items-center py-10 text-center">
      <svg viewBox="0 0 120 90" className="wobble mb-8 w-64" aria-hidden>
        <path d="M12 40 L60 64 V80 L12 56 Z" className="fill-electric" />
        <path d="M108 40 L60 64 V80 L108 56 Z" className="fill-night" />
        <path
          d="M55 18 Q60 15 65 18 L105 38 Q109 40 105 42 L65 62 Q60 65 55 62 L15 42 Q11 40 15 38 Z"
          className="fill-[#cfc2ec]"
        />
      </svg>
      <Title>This slot doesn&apos;t exist</Title>
      <Link to="/app" className={buttonClass()}>
        See what is free
      </Link>
    </div>
  );
}
