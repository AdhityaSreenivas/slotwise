import { Link } from 'react-router-dom';
import { Empty, Title } from '../components/ui';

export default function NotFound() {
  return (
    <>
      <Title>Page not found</Title>
      <Empty text="There is nothing at this address.">
        <Link
          to="/app"
          className="inline-block min-h-11 py-2 font-semibold text-electric underline"
        >
          See what is free
        </Link>
      </Empty>
    </>
  );
}
