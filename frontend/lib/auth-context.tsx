"use client";

import { createContext, useContext, useState, useEffect, ReactNode, useCallback } from "react";
import { apiFetch, apiUpload, getToken, setToken, setUnauthorizedHandler } from "@/lib/api-client";
import type { User, AuthResponse, RegisterInput, OtpRequiredResponse } from "@/lib/types";

// login/register resolve to this instead of throwing/returning nothing, so the
// calling page can decide whether to route to /verify-phone or straight into the app.
// A third case: the account's phone can't receive a text (old accounts had an email
// saved in the phone field), so the user is asked for a number on /add-phone first.
type OtpResult = { otpRequired: true; userId: string; phone: string; phoneTicket?: string; sendFailed?: boolean };
const otpResult = (r: OtpRequiredResponse): OtpResult => ({
  otpRequired: true,
  userId: r.userId,
  phone: r.phone,
  phoneTicket: r.phoneTicket,
  sendFailed: r.sendFailed,
});
export type AuthResult =
  | OtpResult
  | { otpRequired: false; role?: User["role"] }
  | { phoneRequired: true; phoneTicket: string; email: string };
type PhoneRequiredResponse = { phoneRequired: true; phoneTicket: string; email: string };
const isPhoneRequired = (res: unknown): res is PhoneRequiredResponse =>
  typeof res === "object" && res !== null && (res as { phoneRequired?: boolean }).phoneRequired === true;

// "Continue with Google" resolves to this instead — a third case on top of AuthResult,
// since a brand-new Google sign-in needs a phone number before an account can exist
// at all (see routes/auth.ts POST /api/auth/google).
export type GoogleAuthResult =
  | AuthResult
  | { newAccount: true; google: { googleId: string; email: string; name: string; avatarUrl?: string } };

export interface ProfileUpdateInput {
  name?: string;
  email?: string;
  phone?: string;
  socialLinks?: {
    whatsapp?: string;
    instagram?: string;
    facebook?: string;
    x?: string;
  };
}

interface AuthContextValue {
  user: User | null;
  isLoggedIn: boolean;
  loading: boolean;
  login: (email: string, password: string) => Promise<AuthResult>;
  register: (input: RegisterInput) => Promise<AuthResult>;
  loginWithGoogle: (idToken: string) => Promise<GoogleAuthResult>;
  completeGoogleSignup: (input: {
    googleId: string;
    email: string;
    name: string;
    avatarUrl?: string;
    phone: string;
    confirmedAge18: true;
    referralCode?: string;
  }) => Promise<OtpResult>;
  verifyPhoneOtp: (userId: string, code: string) => Promise<User["role"]>;
  /** "Skip for now" on /add-phone: sign in without a phone (needed later to post). */
  skipPhone: (phoneTicket: string) => Promise<User["role"]>;
  resendPhoneOtp: (userId: string) => Promise<void>;
  sendEmailOtp: () => Promise<void>;
  verifyEmail: (code: string) => Promise<void>;
  updateProfile: (input: ProfileUpdateInput) => Promise<{ phoneOtpJustSent: boolean }>;
  uploadAvatar: (file: File) => Promise<void>;
  logout: () => void;
  refreshSession: () => Promise<void>;
}

// Reachable while logged out, unlike the context methods above.
export async function requestPasswordReset(email: string): Promise<void> {
  await apiFetch("/api/auth/forgot-password", { method: "POST", body: { email } });
}

export async function resetPassword(email: string, code: string, newPassword: string): Promise<void> {
  await apiFetch("/api/auth/reset-password", { method: "POST", body: { email, code, newPassword } });
}

const AuthContext = createContext<AuthContextValue | null>(null);

function isOtpRequired(res: unknown): res is OtpRequiredResponse {
  return typeof res === "object" && res !== null && (res as { otpRequired?: boolean }).otpRequired === true;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // A token can expire while a tab sits open. api-client drops the dead token on the
  // first 401; this clears the cached user alongside it, so the UI stops presenting a
  // logged-in state that no longer works.
  useEffect(() => {
    setUnauthorizedHandler(() => setUser(null));
    return () => setUnauthorizedHandler(null);
  }, []);

  const refreshSession = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      return;
    }
    try {
      const { user: sessionUser } = await apiFetch<{ user: User }>("/api/auth/session");
      setUser(sessionUser);
    } catch {
      setToken(null);
      setUser(null);
    }
  }, []);

  useEffect(() => {
    // Started from a resolved promise so no state is set synchronously inside the
    // effect (refreshSession clears the user straight away when there's no token).
    let cancelled = false;
    Promise.resolve()
      .then(refreshSession)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshSession]);

  const login = async (email: string, password: string): Promise<AuthResult> => {
    const res = await apiFetch<AuthResponse | OtpRequiredResponse | PhoneRequiredResponse>("/api/auth/login", {
      method: "POST",
      body: { email, password },
    });
    if (isPhoneRequired(res)) return res;
    if (isOtpRequired(res)) return otpResult(res);
    setToken(res.token);
    setUser(res.user);
    return { otpRequired: false, role: res.user.role };
  };

  const register = async (input: RegisterInput): Promise<AuthResult> => {
    const res = await apiFetch<AuthResponse | OtpRequiredResponse>("/api/auth/register", {
      method: "POST",
      body: input,
    });
    if (isOtpRequired(res)) return otpResult(res);
    setToken(res.token);
    setUser(res.user);
    return { otpRequired: false, role: res.user.role };
  };

  const loginWithGoogle = async (idToken: string): Promise<GoogleAuthResult> => {
    const res = await apiFetch<
      AuthResponse | OtpRequiredResponse | PhoneRequiredResponse | Extract<GoogleAuthResult, { newAccount: true }>
    >(
      "/api/auth/google",
      { method: "POST", body: { idToken } }
    );
    if ("newAccount" in res && res.newAccount) return res as GoogleAuthResult;
    if (isPhoneRequired(res)) return res;
    if (isOtpRequired(res)) {
      const otp = res as OtpRequiredResponse;
      return otpResult(otp);
    }
    const auth = res as AuthResponse;
    setToken(auth.token);
    setUser(auth.user);
    return { otpRequired: false, role: auth.user.role };
  };

  const completeGoogleSignup = async (input: {
    googleId: string;
    email: string;
    name: string;
    avatarUrl?: string;
    phone: string;
    confirmedAge18: true;
    referralCode?: string;
  }): Promise<OtpResult> => {
    const res = await apiFetch<OtpRequiredResponse>("/api/auth/google/complete", {
      method: "POST",
      body: input,
    });
    return otpResult(res);
  };

  const skipPhone = async (phoneTicket: string) => {
    const res = await apiFetch<AuthResponse>("/api/auth/skip-phone", { method: "POST", body: { phoneTicket } });
    setToken(res.token);
    setUser(res.user);
    return res.user.role;
  };

  const verifyPhoneOtp = async (userId: string, code: string) => {
    const res = await apiFetch<AuthResponse>("/api/auth/verify-phone", {
      method: "POST",
      body: { userId, code },
    });
    setToken(res.token);
    setUser(res.user);
    return res.user.role;
  };

  const resendPhoneOtp = async (userId: string) => {
    await apiFetch("/api/auth/resend-phone-otp", { method: "POST", body: { userId } });
  };

  const sendEmailOtp = async () => {
    await apiFetch("/api/auth/send-email-otp", { method: "POST" });
  };

  const verifyEmail = async (code: string) => {
    await apiFetch("/api/auth/verify-email", { method: "POST", body: { code } });
    await refreshSession();
  };

  const updateProfile = async (input: ProfileUpdateInput) => {
    const res = await apiFetch<{ user: User; phoneOtpJustSent: boolean }>("/api/auth/profile", {
      method: "PATCH",
      body: input,
    });
    setUser(res.user);
    return { phoneOtpJustSent: res.phoneOtpJustSent };
  };

  const uploadAvatar = async (file: File) => {
    const form = new FormData();
    form.append("file", file, file.name);
    const res = await apiUpload<{ user: User }>("/api/auth/avatar", form);
    setUser(res.user);
  };

  const logout = () => {
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoggedIn: !!user,
        loading,
        login,
        register,
        loginWithGoogle,
        completeGoogleSignup,
        verifyPhoneOtp,
        skipPhone,
        resendPhoneOtp,
        sendEmailOtp,
        verifyEmail,
        updateProfile,
        uploadAvatar,
        logout,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
