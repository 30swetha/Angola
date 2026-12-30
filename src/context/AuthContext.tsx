import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AppRole, Profile } from '../types';
import {
  AUTH_UNAUTHORIZED_EVENT,
  AUTH_USER_STORAGE_KEY,
  getAuthToken,
  setAuthToken,
} from '../lib/authClient';
import { AuthUser, fetchCurrentUser, loginWithCredentials } from '../lib/dataSources';
import { initSyncClient, resetSyncClient } from '../lib/syncClient';

interface AuthContextType {
  role: AppRole | null;
  currentUser: Profile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<Profile>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function toProfile(u: AuthUser): Profile {
  return {
    id: u.user_id,
    user_id: u.user_id,
    username: u.username,
    full_name: u.full_name,
    role: u.role,
    is_active: u.is_active,
    created_at: u.created_at || undefined,
    last_login_at: u.last_login_at ?? null,
  };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<Profile | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const token = getAuthToken();
      const cached = window.localStorage.getItem(AUTH_USER_STORAGE_KEY);
      if (token && cached) {
        return JSON.parse(cached) as Profile;
      }
    } catch {
      // ignore corrupted storage
    }
    return null;
  });
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(getAuthToken()));

  const persistUser = useCallback((profile: Profile | null) => {
    setCurrentUser(profile);
    if (typeof window !== 'undefined') {
      try {
        if (profile) {
          window.localStorage.setItem(AUTH_USER_STORAGE_KEY, JSON.stringify(profile));
        } else {
          window.localStorage.removeItem(AUTH_USER_STORAGE_KEY);
        }
      } catch {
        // ignore storage errors
      }
    }
  }, []);

  const logout = useCallback(() => {
    setAuthToken(null);
    persistUser(null);
    resetSyncClient();
  }, [persistUser]);

  const refreshUser = useCallback(async () => {
    const token = getAuthToken();
    if (!token) {
      persistUser(null);
      setIsLoading(false);
      return;
    }
    try {
      const serverUser = await fetchCurrentUser();
      const profile = toProfile(serverUser);
      persistUser(profile);
      initSyncClient();
    } catch {
      setAuthToken(null);
      persistUser(null);
      resetSyncClient();
    } finally {
      setIsLoading(false);
    }
  }, [persistUser]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    const onUnauthorized = () => {
      logout();
    };
    window.addEventListener(AUTH_UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, onUnauthorized);
  }, [logout]);

  const login = useCallback(
    async (username: string, password: string): Promise<Profile> => {
      const res = await loginWithCredentials(username.trim(), password);
      setAuthToken(res.access_token);
      const profile = toProfile(res.user);
      persistUser(profile);
      resetSyncClient();
      initSyncClient();
      return profile;
    },
    [persistUser]
  );

  return (
    <AuthContext.Provider
      value={{
        role: currentUser ? currentUser.role : null,
        currentUser,
        isAuthenticated: Boolean(currentUser && getAuthToken()),
        isLoading,
        login,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
