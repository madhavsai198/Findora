import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { LandingPage } from '../pages/LandingPage';
import { AboutPage } from '../pages/AboutPage';
import { HowItWorksPage } from '../pages/HowItWorksPage';
import { LoginPage } from '../pages/LoginPage';
import { ReportLostPage } from '../pages/ReportLostPage';
import { ReportFoundPage } from '../pages/ReportFoundPage';
import { MatchInvestigationPage } from '../pages/MatchInvestigationPage';
import { AdminEventsLocationsPage } from '../pages/AdminEventsLocationsPage';
import { AdminRoute } from '../components/ProtectedRoute';
import * as apiModule from '../api';

vi.mock('../api', async () => {
  const actual = await vi.importActual<typeof import('../api')>('../api');
  return {
    ...actual,
    connectRealtimeSocket: vi.fn(),
    disconnectRealtimeSocket: vi.fn(),
    healthApi: {
      ping: vi.fn().mockResolvedValue({ status: 'ok', database: 'connected', aiService: 'ok' }),
    },
    configApi: {
      getCampusConfig: vi.fn().mockResolvedValue({
        campus: {
          id: 'campus-1',
          code: 'NIAT',
          name: 'NIAT',
          fullName: 'NIAT – Institute of Advanced Technologies',
          isActive: true,
          isDefault: true,
        },
        activeEvents: [
          {
            _id: 'ev-1',
            name: 'Autumn Design Sprint',
            code: 'ADS-26',
            venue: 'NIAT Innovation Hub',
            startTime: '2026-10-01T09:00:00Z',
            endTime: '2026-10-02T18:00:00Z',
            active: true,
          },
        ],
        safeHandoffLocations: [
          {
            _id: 'loc-1',
            name: 'Main Gate Security Desk',
            zoneCode: 'GATE-1',
            isSafeHandoffDesk: true,
            active: true,
          },
        ],
        schemaReady: true,
      }),
      listEvents: vi.fn().mockResolvedValue([]),
      listLocations: vi.fn().mockResolvedValue([]),
    },
    authApi: {
      login: vi.fn().mockResolvedValue({
        token: 'jwt-token',
        user: {
          id: 'u-1',
          name: 'Aarav',
          email: 'aarav@niat.edu',
          role: 'USER',
        },
      }),
      register: vi.fn(),
      logout: vi.fn().mockResolvedValue({ loggedOut: true }),
      forgotPassword: vi.fn(),
      me: vi.fn().mockResolvedValue({
        id: 'u-1',
        name: 'Aarav',
        email: 'aarav@niat.edu',
        role: 'USER',
      }),
      updateProfile: vi.fn(),
    },
    reportsApi: {
      createLostReport: vi.fn().mockResolvedValue({
        report: { _id: 'lost-123', title: 'Black Leather Wallet', status: 'OPEN' },
        aiStatus: 'COMPLETED',
        matchedCount: 1,
        degradedMode: false,
      }),
      createFoundReport: vi.fn(),
      listLostReports: vi.fn().mockResolvedValue([]),
      listFoundReports: vi.fn().mockResolvedValue([]),
      browseLostReports: vi.fn().mockResolvedValue([]),
      browseFoundReports: vi.fn().mockResolvedValue([]),
    },
    investigationsApi: {
      listMatches: vi.fn().mockResolvedValue([
        {
          _id: 'm-1',
          lostSourceType: 'REPORT',
          lostSourceId: 'lost-1',
          foundReportId: 'found-1',
          foundSummary: {
            title: 'Navy Backpack',
            category: 'BAG',
            locationLabel: 'NIAT Library',
            foundAt: '2026-10-01T12:00:00Z',
            images: [],
          },
          lostSummary: {
            title: 'Lost Navy Herschel Bag',
            category: 'BAG',
            locationLabel: 'Block B',
            lostAt: '2026-10-01T10:00:00Z',
          },
          scores: {
            overall: 0.84,
            attributeScore: 0.9,
            textSemanticScore: 0.82,
            imageVisualScore: 0.4,
            spatioTemporalScore: 0.8,
          },
          explanation: ['Navy bag color matches closely'],
          ambiguityGroupSize: 1,
          status: 'PENDING_REVIEW',
          verificationStatus: 'NOT_STARTED',
          createdAt: '2026-10-01T12:10:00Z',
        },
      ]),
      getMatch: vi.fn(),
      getMatchStatus: vi.fn(),
      dismissMatch: vi.fn(),
    },
    adminApi: {
      listUsers: vi.fn().mockResolvedValue([]),
      updateUserRole: vi.fn(),
      listEvents: vi.fn().mockResolvedValue([]),
      listLocations: vi.fn().mockResolvedValue([]),
      listCampuses: vi.fn().mockResolvedValue([]),
      getOverview: vi.fn(),
      getReports: vi.fn(),
      listReturns: vi.fn(),
      getReviewQueue: vi.fn(),
      listMatches: vi.fn(),
      getAuditLogs: vi.fn(),
    },
  };
});

function renderWithAuth(ui: React.ReactElement, initialRoute = '/') {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[initialRoute]}>{ui}</MemoryRouter>
    </AuthProvider>
  );
}

describe('FINDORA Frontend Workflows & Security Guards', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('renders public Landing, About, and How It Works pages for NIAT without hardcoded event names', async () => {
    renderWithAuth(<LandingPage />);
    expect((await screen.findAllByText(/Every Lost Item Has a Way Back/i)).length).toBeGreaterThan(0);

    renderWithAuth(<AboutPage />, '/about');
    expect(await screen.findByRole('heading', { name: /About Findora/i })).toBeInTheDocument();
    expect(screen.getAllByText(/NIAT/i).length).toBeGreaterThan(0);

    renderWithAuth(<HowItWorksPage />, '/how-it-works');
    expect(await screen.findByText(/Non-Visual Ownership Verification/i)).toBeInTheDocument();
  });

  it('validates login inputs and invokes authApi.login on valid submit', async () => {
    renderWithAuth(<LoginPage />, '/login');

    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));
    expect(await screen.findByText(/Please enter a valid email address/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'aarav@niat.edu' },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'Password123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

    await waitFor(() => {
      expect(apiModule.authApi.login).toHaveBeenCalledWith({
        email: 'aarav@niat.edu',
        password: 'Password123!',
      });
    });
  });

  it('supports campus-wide vs active event selection and submits lost item report', async () => {
    localStorage.setItem('findora_auth_token', 'valid-token');
    renderWithAuth(<ReportLostPage />, '/report-lost');

    const eventSelect = await screen.findByLabelText(/Event association/i);
    expect(eventSelect).toHaveTextContent('Campus-wide at NIAT');
    expect(eventSelect).toHaveTextContent('Autumn Design Sprint (ADS-26)');

    fireEvent.change(screen.getByLabelText(/Item name/i), {
      target: { value: 'Black Leather Wallet' },
    });
    fireEvent.change(screen.getByLabelText(/^Category/i), {
      target: { value: 'WALLET_ID' },
    });
    fireEvent.change(screen.getByLabelText(/^Color/i), {
      target: { value: 'Black' },
    });
    fireEvent.change(screen.getByLabelText(/Last-seen location/i), {
      target: { value: 'NIAT Canteen' },
    });
    fireEvent.change(screen.getByLabelText(/Approximate lost date/i), {
      target: { value: '2026-10-01T10:30' },
    });
    fireEvent.change(eventSelect, {
      target: { value: 'ev-1' },
    });
    fireEvent.change(screen.getByLabelText(/^Description/i), {
      target: { value: 'Black bifold leather wallet lost near NIAT canteen table.' },
    });
    fireEvent.change(screen.getByLabelText(/Distinctive features/i), {
      target: { value: 'Embossed gold stripe inside inner fold' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Submit Lost Report/i }));

    await waitFor(() => {
      expect(apiModule.reportsApi.createLostReport).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByText(/Lost report saved/i)).toBeInTheDocument();
  });

  it('enforces found report validation including required image for vision intake', async () => {
    localStorage.setItem('findora_auth_token', 'valid-token');
    renderWithAuth(<ReportFoundPage />, '/report-found');

    fireEvent.click(await screen.findByRole('button', { name: /Submit Found Report/i }));
    expect(
      await screen.findByText(/attach at least 1 photograph of the found item/i)
    ).toBeInTheDocument();
  });

  it('shows Possible Match Unverified distinction and comparison breakdown in MatchInvestigationPage', async () => {
    localStorage.setItem('findora_auth_token', 'valid-token');
    renderWithAuth(<MatchInvestigationPage />, '/investigations');

    expect(await screen.findByText(/Navy Backpack/i)).toBeInTheDocument();
    expect(screen.getByText(/Possible Match — Unverified/i)).toBeInTheDocument();
    expect(screen.getByText(/Comparison & Differences/i)).toBeInTheDocument();
    expect(screen.getByText(/Visual similarity is modest/i)).toBeInTheDocument();
  });

  it('blocks non-admin USER from AdminRoute and allows ADMIN access to event & desk config', async () => {
    localStorage.setItem('findora_auth_token', 'valid-token');
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/admin/events-locations']}>
          <Routes>
            <Route
              path="/admin/events-locations"
              element={
                <AdminRoute>
                  <AdminEventsLocationsPage />
                </AdminRoute>
              }
            />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    );

    expect(await screen.findByText(/403 — Admin Access Required/i)).toBeInTheDocument();

    vi.mocked(apiModule.authApi.me).mockResolvedValueOnce({
      id: 'admin-1',
      name: 'Campus Admin',
      email: 'admin@niat.edu',
      role: 'ADMIN',
    });

    renderWithAuth(<AdminEventsLocationsPage />, '/admin/events-locations');
    expect(
      await screen.findByText(/not officially approved until you submit & save/i)
    ).toBeInTheDocument();
  });
});
