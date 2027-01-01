import { useNavigate } from 'react-router-dom';
import Info from '../components/Info';
import { Button, Title } from '../components/ui';
import { useAuth } from '../lib/auth';
import { dayLabel } from '../lib/time';

export default function Profile() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  if (!user) return null;
  return (
    <>
      <Title>{user.name}</Title>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="flex min-h-48 flex-col justify-between rounded-card bg-electric p-6 text-white md:col-span-2">
          <p className="w-max rounded-full bg-void px-4 py-1 font-semibold">{user.role}</p>
          <p className="font-mono text-xl break-all">{user.email}</p>
        </div>
        <div className={`rounded-card p-6 text-void ${user.strikes > 0 ? 'bg-sun' : 'bg-aqua'}`}>
          <p className="font-mono text-7xl leading-none font-medium">{user.strikes}</p>
          <p className="mt-3 font-semibold">
            {user.strikes === 0 ? 'Strikes. Clean record.' : 'Strikes. Cancel early to avoid more.'}
            <Info label="strikes" more="unfair-strike">
              You get one for a missed booking or a late cancel. Each one expires after 30 days.
              Three pause booking for a week. If one is unfair, the sports office can clear it.
            </Info>
          </p>
          {user.suspendedUntil && <p>Booking paused until {dayLabel(user.suspendedUntil)}.</p>}
        </div>
      </div>
      <Button
        look="quiet"
        className="mt-6"
        onClick={() => {
          navigate('/app');
          signOut();
        }}
      >
        Sign out
      </Button>
    </>
  );
}
