import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  authApi,
  configApi,
  healthApi,
  ApiRequestError,
  connectRealtimeSocket,
  disconnectRealtimeSocket,
  getStoredAuthToken,
  setStoredAuthToken,
} from '../api';
import type {
  CampusInfo,
  PlatformEvent,
  SafeHandoffLocation,
  UserProfile,
} from '../types/findora';

export type BackendConnectionState = 'checking' | 'online' | 'offline';

const DEFAULT_CAMPUS: CampusInfo = {
  id: null,
  code: 'NIAT',
  name: import.meta.env.VITE_CAMPUS_NAME || 'NIAT',
  fullName: import.meta.env.VITE_CAMPUS_FULL_NAME || 'NIAT – Institute of Advanced Technologies',
  isActive: true,
  isDefault: true,
};

interface AuthContextValue {
  user: UserProfile | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoadingAuth: boolean;
  backendStatus: BackendConnectionState;
  lastCheckedAt: string | null;
  campus: CampusInfo;
  activeEvents: PlatformEvent[];
  safeHandoffLocations: SafeHandoffLocation[];
  refreshCampusConfig: () => Promise<void>;
  checkBackendHealth: () => Promise<boolean>;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    name: string;
    email: string;
    password: string;
    campusZone?: string;
  }) => Promise<void>;
  logout: () => void;
  setUser: (user: UserProfile | null) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(() => getStoredAuthToken());
  const [isLoadingAuth, setIsLoadingAuth] = useState<boolean>(true);
  const [backendStatus, setBackendStatus] = useState<BackendConnectionState>('checking');
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [campus, setCampus] = useState<CampusInfo>(DEFAULT_CAMPUS);
  const [activeEvents, setActiveEvents] = useState<PlatformEvent[]>([]);
  const [safeHandoffLocations, setSafeHandoffLocations] = useState<SafeHandoffLocation[]>([]);

  const refreshCampusConfig = useCallback(async () => {
    try {
      const cfg = await configApi.getCampusConfig();
      setCampus(cfg.campus || DEFAULT_CAMPUS);
      setActiveEvents(cfg.activeEvents || []);
      setSafeHandoffLocations(cfg.safeHandoffLocations || []);
    } catch {
      // Keep default NIAT campus config when offline
    }
  }, []);

  const checkBackendHealth = useCallback(async (): Promise<boolean> => {
    setBackendStatus('checking');
    try {
      await healthApi.ping();
      setBackendStatus('online');
      setLastCheckedAt(new Date().toLocaleTimeString());
      await refreshCampusConfig();
      return true;
    } catch {
      setBackendStatus('offline');
      setLastCheckedAt(new Date().toLocaleTimeString());
      return false;
    }
  }, [refreshCampusConfig]);

  useEffect(() => {
    let active = true;
    (async () => {
      const online = await checkBackendHealth();
      if (!active) return;

      const existingToken = getStoredAuthToken();
      if (online && existingToken) {
        try {
          const profile = await authApi.me();
          if (!active) return;
          setUser(profile);
          setToken(existingToken);
          connectRealtimeSocket(existingToken);
        } catch (err) {
          if (err instanceof ApiRequestError && err.status === 401) {
            setStoredAuthToken(null);
            setToken(null);
            setUser(null);
          }
        }
      }
      if (active) setIsLoadingAuth(false);
    })();

    return () => {
      active = false;
    };
  }, [checkBackendHealth]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await authApi.login({ email, password });
    setStoredAuthToken(res.token);
    setToken(res.token);
    setUser(res.user);
    setBackendStatus('online');
    connectRealtimeSocket(res.token);
    await refreshCampusConfig();
  }, [refreshCampusConfig]);

  const register = useCallback(
    async (payload: { name: string; email: string; password: string; campusZone?: string }) => {
      const res = await authApi.register(payload);
      setStoredAuthToken(res.token);
      setToken(res.token);
      setUser(res.user);
      setBackendStatus('online');
      connectRealtimeSocket(res.token);
      await refreshCampusConfig();
    },
    [refreshCampusConfig]
  );

  const logout = useCallback(() => {
    void authApi.logout().catch(() => {
      // Ignore network failure during local session clear
    });
    setStoredAuthToken(null);
    setToken(null);
    setUser(null);
    disconnectRealtimeSocket();
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(user && token),
      isLoadingAuth,
      backendStatus,
      lastCheckedAt,
      campus,
      activeEvents,
      safeHandoffLocations,
      refreshCampusConfig,
      checkBackendHealth,
      login,
      register,
      logout,
      setUser,
    }),
    [
      user,
      token,
      isLoadingAuth,
      backendStatus,
      lastCheckedAt,
      campus,
      activeEvents,
      safeHandoffLocations,
      refreshCampusConfig,
      checkBackendHealth,
      login,
      register,
      logout,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
