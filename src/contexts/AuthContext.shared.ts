import { createContext } from "react";

export interface UserProfile {
  full_name: string;
  org_name?: string;
  contact: string;
}

export interface AuthUser {
  id: string;
  email: string;
  user_metadata: {
    full_name: string;
    org_name?: string;
    contact: string;
  };
}

export interface AuthSession {
  token?: string;
  expiresAt?: string;
}

export interface AuthContextType {
  user: AuthUser | null;
  session: AuthSession | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (
    email: string,
    password: string,
    profile: UserProfile
  ) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  updatePassword: (newPassword: string) => Promise<{ error: string | null }>;
}

export const AuthContext = createContext<AuthContextType | null>(null);
