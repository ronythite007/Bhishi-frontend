import { useEffect, useState, type ReactNode } from "react";
import { AuthContext, type AuthContextType, type AuthSession, type AuthUser, type UserProfile } from "@/contexts/AuthContext.shared";
import { apiRequest } from "@/lib/apiClient";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    const loadSession = async () => {
      try {
        const currentUser = await apiRequest<AuthUser | null>("/api/auth/me");
        if (!mounted) return;
        setUser(currentUser);
        setSession(currentUser ? {} : null);
      } catch {
        if (!mounted) return;
        setUser(null);
        setSession(null);
      } finally {
        if (mounted) setLoading(false);
      }
    };

    void loadSession();

    return () => {
      mounted = false;
    };
  }, []);

  const signIn = async (email: string, password: string): Promise<{ error: string | null }> => {
    try {
      const currentUser = await apiRequest<AuthUser>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      setUser(currentUser);
      setSession({});
      return { error: null };
    } catch (error) {
      return { error: error instanceof Error ? error.message : "Sign in failed" };
    }
  };

  const signUp = async (
    email: string,
    password: string,
    profile: UserProfile,
  ): Promise<{ error: string | null }> => {
    try {
      const currentUser = await apiRequest<AuthUser>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          email,
          password,
          fullName: profile.full_name,
          orgName: profile.org_name,
          contact: profile.contact,
        }),
      });
      setUser(currentUser);
      setSession({});
      return { error: null };
    } catch (error) {
      return { error: error instanceof Error ? error.message : "Registration failed" };
    }
  };

  const signOut = async () => {
    try {
      await apiRequest<{ ok: boolean }>("/api/auth/logout", { method: "POST" });
    } finally {
      setUser(null);
      setSession(null);
    }
  };

  const updatePassword = async (newPassword: string): Promise<{ error: string | null }> => {
    try {
      await apiRequest<{ ok: boolean }>("/api/auth/password", {
        method: "POST",
        body: JSON.stringify({ newPassword }),
      });
      return { error: null };
    } catch (error) {
      return { error: error instanceof Error ? error.message : "Password update failed" };
    }
  };

  const contextValue: AuthContextType = {
    user,
    session,
    loading,
    signIn,
    signUp,
    signOut,
    updatePassword,
  };

  return <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>;
}
