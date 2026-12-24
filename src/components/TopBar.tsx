import React, { useEffect, useRef, useState } from "react";
import { LogOut, Upload } from "lucide-react";
import type { ActiveTab } from "../types/mri";
import { useAuth } from "../context/AuthContext";

interface TopBarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  onUploadFile: (file: File) => void;
}

const NAV_ITEMS: Array<{ id: ActiveTab; label: string }> = [
  { id: "viewer", label: "Viewer" },
  { id: "dataset", label: "Dataset" },
  { id: "lab", label: "AI Lab" },
  { id: "guide", label: "Guide" },
];

export function TopBar({ activeTab, onTabChange, onUploadFile }: TopBarProps) {
  const { user, signOutUser, exitGuestMode } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [menuOpen]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadFile(file);
      e.target.value = "";
      setMenuOpen(false);
    }
  };

  const initials = (user?.displayName || user?.email || "S")
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="h-14 shrink-0 flex items-center justify-between gap-8 px-5 lg:px-6 border-b border-[#1C2430] bg-[#0B0F15]">
      {/* Zone 1: Single text element wordmark */}
      <button
        type="button"
        onClick={() => onTabChange("viewer")}
        className="text-[17px] font-semibold tracking-tight text-[#F1F5F9] whitespace-nowrap shrink-0 cursor-pointer hover:text-cyan-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded"
      >
        AtlasMRI
      </button>

      {/* Zone 2: 4 clean single-line text navigation links */}
      <nav aria-label="Primary" className="flex items-center gap-6 overflow-x-auto">
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              className={`relative py-4 text-[13.5px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:text-cyan-300 ${
                isActive ? "text-[#F1F5F9]" : "text-[#8A97AA] hover:text-[#D5DFE9]"
              }`}
            >
              {item.label}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 left-0 right-0 h-[2px] bg-cyan-400"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: 1 account / sign-in action */}
      <div className="shrink-0 relative" ref={menuRef}>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={handleFileChange}
        />

        {user ? (
          <>
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="flex items-center gap-2.5 pl-1.5 pr-3 py-1 rounded-md border border-[#232C3B] bg-[#0F151E] hover:border-[#34445B] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
            >
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || "Account"}
                  referrerPolicy="no-referrer"
                  className="w-6 h-6 rounded object-cover"
                />
              ) : (
                <span className="w-6 h-6 rounded bg-cyan-500/20 text-cyan-300 font-mono text-[11px] font-semibold flex items-center justify-center">
                  {initials}
                </span>
              )}
              <span className="text-[12.5px] font-medium text-[#E6EDF5] max-w-[120px] truncate hidden sm:inline">
                {user.displayName?.split(" ")[0] || "Account"}
              </span>
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-60 rounded-lg border border-[#243041] bg-[#0F151E] shadow-xl z-50 overflow-hidden"
              >
                <div className="px-3.5 py-3 border-b border-[#1C2430]">
                  <p className="text-[13px] font-semibold text-[#F1F5F9] truncate">
                    {user.displayName || "Student"}
                  </p>
                  <p className="text-[11.5px] text-[#7E8DA3] truncate">{user.email}</p>
                </div>
                <div className="p-1.5 space-y-0.5">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-[12.5px] text-[#CBD5E1] hover:text-[#F1F5F9] hover:bg-[#17202E] rounded transition-colors cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#8A97AA]" />
                    Upload Scan
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      signOutUser();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-[12.5px] text-rose-300 hover:text-rose-200 hover:bg-[#231418] rounded transition-colors cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <button
            type="button"
            onClick={exitGuestMode}
            className="px-4 py-2 text-[13px] font-medium text-[#061016] bg-cyan-400 hover:bg-cyan-300 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
          >
            Sign In
          </button>
        )}
      </div>
    </header>
  );
}
