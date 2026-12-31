import { useNavigate } from 'react-router-dom';
import { Button, Card, Title } from '../components/ui';
import { useAuth } from '../lib/auth';
import { dayLabel } from '../lib/time';

export default function Profile() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  if (!user) return null;
  return (
    <>
      <Title>Profile</Title>
      <Card className="space-y-2">
        <p className="text-lg font-semibold">{user.name}</p>
        <p className="break-all text-muted">{user.email}</p>
        <p>
          Role: {user.role}. Strikes: <span className="font-mono">{user.strikes}</span>
        </p>
        {user.suspendedUntil && <p>Booking paused until {dayLabel(user.suspendedUntil)}.</p>}
        <Button
          look="quiet"
          onClick={() => {
            navigate('/app');
            signOut();
          }}
        >
          Sign out
        </Button>
      </Card>
    </>
  );
}
