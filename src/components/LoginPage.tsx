import React from "react";
import { Loader2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function LoginPage() {
  const { signInWithGoogle, continueAsGuest, isSigningIn, authError } = useAuth();

  return (
    <div className="min-h-screen bg-[#090C10] text-[#E6EDF5] grid grid-cols-1 lg:grid-cols-2 items-stretch">
      {/* Left Column: Brand + Authentic MRI Dataset Preview */}
      <div className="relative flex flex-col justify-between p-8 lg:p-12 border-b lg:border-b-0 lg:border-r border-[#1A222E] bg-[#0B0F15]">
        <div className="flex items-center justify-between">
          <span className="text-[18px] font-semibold tracking-tight text-[#F1F5F9]">
            AtlasMRI
          </span>
          <span className="text-[12px] font-mono text-[#7E8DA3]">
            Open Teaching Cohort
          </span>
        </div>

        <div className="my-10 lg:my-0 flex flex-col items-start gap-7 max-w-lg mx-auto w-full">
          <div className="w-full max-w-[380px] aspect-square rounded-lg border border-[#1E2633] bg-[#040608] overflow-hidden relative self-center lg:self-start">
            <img
              src="/src/assets/images/dataset/meningioma__Tr-me_0937.jpg"
              alt="Coronal post-contrast brain MRI slice from the Mars-Shot-X dataset"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-4 py-3 flex items-center justify-between text-[11px] font-mono text-[#CBD5E1]">
              <span>Tr-me_0937 · Mars-Shot-X</span>
              <span>Coronal · 5,712 scans</span>
            </div>
          </div>

          <div className="space-y-2.5">
            <h1 className="text-[clamp(1.75rem,2.6vw,2.35rem)] font-semibold tracking-tight leading-[1.15] text-[#F1F5F9] [text-wrap:balance]">
              Brain MRI review for student AI teams
            </h1>
            <p className="text-[14.5px] leading-relaxed text-[#8A97AA]">
              Inspect shared dataset slices, annotate regions of interest, ask the review assistant
              grounded questions, and export clean starter scripts.
            </p>
          </div>
        </div>

        <p className="text-[12px] text-[#64748B]">
          Educational review workspace — de-identified open dataset, not for clinical diagnosis.
        </p>
      </div>

      {/* Right Column: Clean Sign-In Panel */}
      <div className="flex items-center justify-center p-8 lg:p-14 bg-[#090C10]">
        <div className="w-full max-w-[380px] space-y-7">
          <div className="space-y-2">
            <h2 className="text-[24px] font-semibold tracking-tight text-[#F1F5F9]">
              Sign in to AtlasMRI
            </h2>
            <p className="text-[14px] leading-relaxed text-[#8A97AA]">
              Continue with your Google account to save ROI annotations and study notes across
              sessions and devices.
            </p>
          </div>

          {authError && (
            <div
              role="alert"
              className="p-3.5 rounded-md border border-rose-500/35 bg-[#1F1215] text-[13px] leading-snug text-rose-200"
            >
              {authError}
            </div>
          )}

          <div className="space-y-3.5">
            <button
              type="button"
              onClick={signInWithGoogle}
              disabled={isSigningIn}
              className="w-full h-11 px-4 flex items-center justify-center gap-3 rounded-md bg-[#F1F5F9] hover:bg-white disabled:opacity-70 text-[#0B1220] text-[14px] font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
            >
              {isSigningIn ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-[#0B1220]" />
                  <span>Signing in...</span>
                </>
              ) : (
                <>
                  <GoogleMark />
                  <span>Continue with Google</span>
                </>
              )}
            </button>

            <div className="flex items-center gap-3 py-1">
              <div className="h-px flex-1 bg-[#1C2430]" />
              <span className="text-[12px] text-[#64748B]">or</span>
              <div className="h-px flex-1 bg-[#1C2430]" />
            </div>

            <button
              type="button"
              onClick={continueAsGuest}
              disabled={isSigningIn}
              className="w-full h-11 px-4 flex items-center justify-center rounded-md border border-[#243041] bg-[#0E131B] hover:bg-[#151C27] text-[#CBD5E1] hover:text-[#F1F5F9] text-[13.5px] font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
            >
              Continue without signing in
            </button>
          </div>

          <p className="text-[12px] leading-relaxed text-[#64748B]">
            Guest mode keeps annotations and notes in this browser only. Signing in syncs your
            workspace privately to your account.
          </p>
        </div>
      </div>
    </div>
  );
}
