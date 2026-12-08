import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';

const mockPush = vi.fn();
const mockReplace = vi.fn();
const mockLogin = vi.fn();

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
  usePathname: () => '/',
  useParams: () => ({}),
  useSearchParams: () => new URLSearchParams(),
}));

const mockAuthState = {
  user: null as { id: string; name: string; email: string; role: 'USER' | 'ADMIN' } | null,
  token: null as string | null,
  isAuthenticated: false,
  isLoadingAuth: false,
  backendStatus: 'online' as const,
  lastCheckedAt: '12:00:00',
  campus: {
    id: null,
    code: 'NIAT',
    name: 'NIAT',
    fullName: 'NIAT – Institute of Advanced Technologies',
    isActive: true,
    isDefault: true,
  },
  activeEvents: [],
  safeHandoffLocations: [],
  refreshCampusConfig: vi.fn(),
  checkBackendHealth: vi.fn(async () => true),
  login: mockLogin,
  register: vi.fn(),
  logout: vi.fn(),
  setUser: vi.fn(),
};

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => mockAuthState,
}));

import LandingPage from '@/app/page';
import LoginPage from '@/app/login/page';
import { AdminRoute, ProtectedRoute } from '@/components/ProtectedRoute';
import { StatusBadge } from '@/components/StatusBadge';
import { ConfirmDialog } from '@/components/ConfirmDialog';

describe('FINDORA Next.js UI & RBAC Component Tests', () => {
  it('renders NIAT branding and public workflow on LandingPage', () => {
    mockAuthState.isAuthenticated = false;
    render(<LandingPage />);
    expect(screen.getAllByText(/NIAT/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Recover lost belongings safely/i)).toBeInTheDocument();
  });

  it('validates LoginPage credentials before submitting', async () => {
    render(<LoginPage />);
    const submitBtn = screen.getByRole('button', { name: /Sign In/i });
    fireEvent.click(submitBtn);
    expect(
      await screen.findByText(/Please enter both your email address and password/i)
    ).toBeInTheDocument();
    expect(mockLogin).not.toHaveBeenCalled();
  });

  it('redirects unauthenticated users out of ProtectedRoute', () => {
    mockAuthState.isAuthenticated = false;
    mockAuthState.isLoadingAuth = false;
    render(
      <ProtectedRoute>
        <div>Secret Workspace</div>
      </ProtectedRoute>
    );
    expect(screen.queryByText('Secret Workspace')).not.toBeInTheDocument();
    expect(mockReplace).toHaveBeenCalled();
  });

  it('blocks non-admin users from AdminRoute', () => {
    mockAuthState.isAuthenticated = true;
    mockAuthState.user = { id: 'u1', name: 'Student', email: 's@niat.edu', role: 'USER' };
    render(
      <AdminRoute>
        <div>Admin Panel</div>
      </AdminRoute>
    );
    expect(screen.queryByText('Admin Panel')).not.toBeInTheDocument();
  });

  it('renders AdminRoute content cleanly for ADMIN users', () => {
    mockAuthState.isAuthenticated = true;
    mockAuthState.user = { id: 'a1', name: 'Admin', email: 'a@niat.edu', role: 'ADMIN' };
    render(
      <AdminRoute>
        <div>Admin Panel</div>
      </AdminRoute>
    );
    expect(screen.getByText('Admin Panel')).toBeInTheDocument();
  });

  it('renders StatusBadge and ConfirmDialog interactively', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <div>
        <StatusBadge label="VERIFIED" tone="emerald" dot />
        <ConfirmDialog
          open
          title="Delete report"
          description="Confirm removal"
          confirmLabel="Delete Now"
          onConfirm={onConfirm}
          onCancel={onCancel}
        />
      </div>
    );
    expect(screen.getByText('VERIFIED')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Now' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
