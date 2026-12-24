import React from "react";

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || "An unexpected error occurred.",
    };
  }

  componentDidCatch(error: Error) {
    console.error("AtlasMRI ErrorBoundary:", error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#090C10] text-[#E6EDF5] flex items-center justify-center p-6">
          <div className="max-w-md w-full border border-[#1E2633] bg-[#0D1118] rounded-lg p-6 space-y-3">
            <h1 className="text-[18px] font-semibold text-[#F1F5F9]">Something went wrong</h1>
            <p className="text-[13px] text-[#9AA6B8] leading-relaxed">
              The workspace ran into an unexpected problem. Reload the page to continue.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-[13px] font-medium text-[#061016] bg-cyan-400 hover:bg-cyan-300 rounded-md transition-colors cursor-pointer"
            >
              Reload AtlasMRI
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
