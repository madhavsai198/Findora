'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowRight, Lock, Mail, MapPin, User } from 'lucide-react';
import { PublicLayout } from '@/components/PublicLayout';
import { FormField, INPUT_CLASS } from '@/components/FormField';
import { ApiRequestError } from '@/api';
import { useAuth } from '@/context/AuthContext';

export default function RegisterPage() {
  const { register, campus, backendStatus } = useAuth();
  const router = useRouter();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [campusZone, setCampusZone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (name.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!email.trim()) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await register({
        name: name.trim(),
        email: email.trim(),
        password,
        campusZone: campusZone.trim() || undefined,
      });
      router.replace('/dashboard');
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setError(err.message);
      } else {
        setError('Could not complete registration right now.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <div className="mx-auto max-w-md px-4 py-12 sm:px-6 lg:py-16">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div>
            <span className="inline-block rounded-md bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
              {campus.name} Onboarding
            </span>
            <h1 className="mt-3 text-2xl font-bold text-slate-900">Create your account</h1>
            <p className="mt-1 text-sm text-slate-500">
              Join {campus.fullName} on FINDORA to register valuables and report lost or found
              items.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <FormField label="Full Name" htmlFor="reg-name" required>
              <div className="relative">
                <User className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                <input
                  id="reg-name"
                  type="text"
                  autoComplete="name"
                  className={`${INPUT_CLASS} pl-10`}
                  placeholder="Aarav Sharma"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
            </FormField>

            <FormField label="Email Address" htmlFor="reg-email" required>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                <input
                  id="reg-email"
                  type="email"
                  autoComplete="email"
                  className={`${INPUT_CLASS} pl-10`}
                  placeholder="student@niat.edu"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </FormField>

            <FormField
              label="Primary Campus Zone"
              htmlFor="reg-zone"
              hint="Optional — e.g. Academic Block A, Library, Hostel Wing"
            >
              <div className="relative">
                <MapPin className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                <input
                  id="reg-zone"
                  type="text"
                  className={`${INPUT_CLASS} pl-10`}
                  placeholder="Academic Block A"
                  value={campusZone}
                  onChange={(e) => setCampusZone(e.target.value)}
                />
              </div>
            </FormField>

            <FormField label="Password" htmlFor="reg-password" required hint="Minimum 8 characters">
              <div className="relative">
                <Lock className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                <input
                  id="reg-password"
                  type="password"
                  autoComplete="new-password"
                  className={`${INPUT_CLASS} pl-10`}
                  placeholder="Create a strong password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </FormField>

            <FormField label="Confirm Password" htmlFor="reg-confirm-password" required>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                <input
                  id="reg-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  className={`${INPUT_CLASS} pl-10`}
                  placeholder="Re-enter your password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </div>
            </FormField>

            <button
              type="submit"
              disabled={submitting || backendStatus === 'offline'}
              className="btn-primary w-full py-2.5 text-sm"
            >
              {submitting ? 'Creating Account...' : 'Create Account'}
              {!submitting && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-600">
            Already registered?{' '}
            <Link href="/login" className="font-semibold text-indigo-600 hover:text-indigo-700">
              Sign in here
            </Link>
          </p>
        </div>
      </div>
    </PublicLayout>
  );
}
