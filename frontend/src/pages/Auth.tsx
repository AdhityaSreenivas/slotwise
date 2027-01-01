import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Button, Card, Field, Problem, Title } from '../components/ui';
import { useAuth } from '../lib/auth';

const demos = [
  ['Student', 'student1'],
  ['Staff', 'staff'],
  ['Admin', 'admin'],
] as const;

export default function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/app';
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState<unknown>(null);
  const [pending, setPending] = useState(false);
  const register = mode === 'register';

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setPending(true);
    setError(null);
    const { name, ...login } = form;
    try {
      await signIn(mode, register ? { name, ...login } : login);
      navigate(from, { replace: true });
    } catch (e) {
      setError(e);
      setPending(false);
    }
  };
  const field = (key: keyof typeof form) => ({
    value: form[key],
    required: true,
    onChange: (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value }),
  });

  return (
    <div className="mx-auto max-w-sm">
      <Title>{register ? 'Create your account' : 'Sign in'}</Title>
      <Card>
        {!register && (
          <div className="mb-4">
            <p className="mb-2 text-sm text-muted">Try a demo account. Tap one to fill the form.</p>
            <div className="flex flex-wrap gap-2">
              {demos.map(([label, id]) => (
                <Button
                  key={id}
                  look="quiet"
                  onClick={() =>
                    setForm({ name: '', email: `${id}@campus.test`, password: 'Demo@1234' })
                  }
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>
        )}
        <form onSubmit={submit} className="space-y-3">
          {register && <Field label="Name" autoComplete="name" {...field('name')} />}
          <Field label="Campus email" type="email" autoComplete="email" {...field('email')} />
          <Field
            label="Password"
            type="password"
            minLength={register ? 8 : undefined}
            autoComplete={register ? 'new-password' : 'current-password'}
            {...field('password')}
          />
          <Problem error={error} />
          <Button type="submit" pending={pending} className="w-full">
            {register ? 'Create account' : 'Sign in'}
          </Button>
        </form>
      </Card>
      <p className="mt-4 text-center">
        <Link
          className="inline-block min-h-11 py-2 font-semibold text-electric underline"
          to={register ? '/login' : '/register'}
          state={{ from }}
        >
          {register ? 'I already have an account' : 'Create an account'}
        </Link>
      </p>
    </div>
  );
}
