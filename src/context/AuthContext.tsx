import React, { createContext, useContext, useEffect, useState } from "react";
import { onAuthStateChanged, signInWithPopup, signOut, type User } from "firebase/auth";
import { auth, googleProvider } from "../lib/firebase";
import { upsertUserProfile } from "../lib/firestoreStore";

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  profileReady: boolean;
  isGuest: boolean;
  isSigningIn: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  continueAsGuest: () => void;
  exitGuestMode: () => void;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function formatAuthError(error: unknown): string {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code: unknown }).code)
      : "";
  if (code === "auth/popup-closed-by-user") {
    return "Sign-in window was closed before finishing. Try again when ready.";
  }
  if (code === "auth/popup-blocked") {
    return "Your browser blocked the sign-in popup. Allow popups for this site and retry.";
  }
  if (code === "auth/unauthorized-domain") {
    return "This domain is not yet authorized in Firebase Authentication settings.";
  }
  if (code === "auth/network-request-failed") {
    return "Network error while signing in. Check your connection and try again.";
  }
  return "Unable to sign in with Google right now. Please try again.";
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [isGuest, setIsGuest] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (nextUser) {
        setIsGuest(false);
        setAuthError(null);
        try {
          await upsertUserProfile(nextUser);
        } catch (err) {
          console.error("Failed to sync user profile:", err);
        } finally {
          setProfileReady(true);
        }
      } else {
        setProfileReady(false);
      }
    });

    return unsubscribe;
  }, []);

  const signInWithGoogle = async () => {
    if (isSigningIn) return;
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(formatAuthError(err));
    } finally {
      setIsSigningIn(false);
    }
  };

  const continueAsGuest = () => {
    setAuthError(null);
    setIsGuest(true);
  };

  const exitGuestMode = () => {
    setAuthError(null);
    setIsGuest(false);
  };

  const signOutUser = async () => {
    setAuthError(null);
    setIsGuest(false);
    setProfileReady(false);
    await signOut(auth);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        profileReady,
        isGuest,
        isSigningIn,
        authError,
        signInWithGoogle,
        continueAsGuest,
        exitGuestMode,
        signOutUser,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
