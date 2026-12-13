import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { Profile } from '../types/database';

export interface SignUpPayload {
  email: string;
  password: string;
  full_name: string;
  phone?: string;
  default_address?: string;
}

export interface AuthActionResult {
  error: string | null;
}

export interface SignUpResult extends AuthActionResult {
  needsEmailConfirmation: boolean;
}

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  profileError: string | null;
  isGuest: boolean;
  enterGuestMode: () => void;
  exitGuestMode: () => void;
  signIn: (email: string, password: string) => Promise<AuthActionResult>;
  signUp: (payload: SignUpPayload) => Promise<SignUpResult>;
  signOut: () => Promise<AuthActionResult>;
  refreshProfile: () => Promise<Profile | null>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const PROFILE_COLUMNS =
  'id, full_name, phone, default_address, role, is_blocked, blocked_at, blocked_reason, created_at';
const GUEST_MODE_STORAGE_KEY = 'freshpress_guest_mode';

function readStoredGuestMode(): boolean {
  try {
    return window.sessionStorage.getItem(GUEST_MODE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function writeStoredGuestMode(enabled: boolean): void {
  try {
    if (enabled) {
      window.sessionStorage.setItem(GUEST_MODE_STORAGE_KEY, 'true');
    } else {
      window.sessionStorage.removeItem(GUEST_MODE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or restricted context errors
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [isGuestState, setIsGuestState] = useState<boolean>(() =>
    readStoredGuestMode(),
  );
  const isMountedRef = useRef(true);

  const clearGuestMode = useCallback(() => {
    writeStoredGuestMode(false);
    setIsGuestState(false);
  }, []);

  const enterGuestMode = useCallback(() => {
    if (user) return;
    writeStoredGuestMode(true);
    setIsGuestState(true);
  }, [user]);

  const exitGuestMode = useCallback(() => {
    clearGuestMode();
  }, [clearGuestMode]);

  const fetchProfileById = useCallback(async (userId: string): Promise<Profile | null> => {
    setProfileError(null);

    const queryProfile = async () =>
      supabase
        .from('profiles')
        .select(PROFILE_COLUMNS)
        .eq('id', userId)
        .maybeSingle();

    let { data, error } = await queryProfile();

    // Brief retry in case the auth.users AFTER INSERT trigger just committed
    if (!error && !data) {
      await new Promise((resolve) => setTimeout(resolve, 300));
      const retry = await queryProfile();
      data = retry.data;
      error = retry.error;
    }

    if (!isMountedRef.current) return null;

    if (error) {
      setProfile(null);
      setProfileError(error.message);
      return null;
    }

    setProfile(data);
    return data;
  }, []);

  const refreshProfile = useCallback(async (): Promise<Profile | null> => {
    const activeUserId = user?.id;
    if (!activeUserId) {
      setProfile(null);
      return null;
    }
    return fetchProfileById(activeUserId);
  }, [fetchProfileById, user?.id]);

  useEffect(() => {
    isMountedRef.current = true;

    const initializeAuth = async () => {
      try {
        const {
          data: { session: initialSession },
          error,
        } = await supabase.auth.getSession();

        if (!isMountedRef.current) return;

        if (error) {
          setSession(null);
          setUser(null);
          setProfile(null);
          setProfileError(error.message);
          return;
        }

        setSession(initialSession);
        setUser(initialSession?.user ?? null);

        if (initialSession?.user) {
          clearGuestMode();
          await fetchProfileById(initialSession.user.id);
        } else {
          setProfile(null);
        }
      } finally {
        if (isMountedRef.current) {
          setLoading(false);
        }
      }
    };

    void initializeAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!isMountedRef.current) return;

      setSession(nextSession);
      setUser(nextSession?.user ?? null);

      if (nextSession?.user || event === 'SIGNED_OUT') {
        clearGuestMode();
      }

      if (!nextSession?.user) {
        setProfile(null);
        setProfileError(null);
        setLoading(false);
        return;
      }

      // Defer Supabase DB fetch out of the synchronous auth callback
      setLoading(true);
      const nextUserId = nextSession.user.id;
      window.setTimeout(() => {
        void fetchProfileById(nextUserId).finally(() => {
          if (isMountedRef.current) {
            setLoading(false);
          }
        });
      }, 0);
    });

    return () => {
      isMountedRef.current = false;
      subscription.unsubscribe();
    };
  }, [clearGuestMode, fetchProfileById]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        return { error: error.message };
      }

      clearGuestMode();
      return { error: null };
    },
    [clearGuestMode],
  );

  const signUp = useCallback(
    async ({
      email,
      password,
      full_name,
      phone,
      default_address,
    }: SignUpPayload): Promise<SignUpResult> => {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: full_name.trim(),
            phone: phone?.trim() || null,
            default_address: default_address?.trim() || null,
          },
        },
      });

      if (error) {
        return { error: error.message, needsEmailConfirmation: false };
      }

      clearGuestMode();
      return {
        error: null,
        needsEmailConfirmation: !data.session,
      };
    },
    [clearGuestMode],
  );

  const signOut = useCallback(async (): Promise<AuthActionResult> => {
    clearGuestMode();
    const { error } = await supabase.auth.signOut();
    if (error) {
      return { error: error.message };
    }
    setSession(null);
    setUser(null);
    setProfile(null);
    setProfileError(null);
    return { error: null };
  }, [clearGuestMode]);

  const isGuest = !user && isGuestState;

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        loading,
        profileError,
        isGuest,
        enterGuestMode,
        exitGuestMode,
        signIn,
        signUp,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }
  return context;
}
