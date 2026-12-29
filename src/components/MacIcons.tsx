// Crisp custom vector icons for the MacBook Dock and desktop shortcut.

export function FinderIcon({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="finderBlue" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#60c2ff" />
          <stop offset="100%" stopColor="#1e88e5" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="56" height="56" rx="14" fill="url(#finderBlue)" />
      <path d="M32 4h14a14 14 0 0 1 14 14v28a14 14 0 0 1-14 14H30c2-11-2-19 2-28 2-6 4-14 0-28Z" fill="#e8f3ff" />
      <path d="M21 22v7M43 22v7" stroke="#0f172a" strokeWidth="3.6" strokeLinecap="round" />
      <path d="M18 42c6 6 22 6 28 0" fill="none" stroke="#0f172a" strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  );
}

export function SafariIcon({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect x="4" y="4" width="56" height="56" rx="14" fill="#f8fafc" />
      <circle cx="32" cy="32" r="22" fill="#2563eb" />
      <circle cx="32" cy="32" r="19" fill="#3b82f6" />
      <polygon points="44,20 35,35 20,44 29,29" fill="#ef4444" />
      <polygon points="20,44 29,29 35,35" fill="#f8fafc" />
      <circle cx="32" cy="32" r="2.2" fill="#cbd5e1" />
    </svg>
  );
}

export function NotesIcon({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect x="4" y="4" width="56" height="56" rx="14" fill="#fefdf8" />
      <path d="M4 18a14 14 0 0 1 14-14h28a14 14 0 0 1 14 14v3H4v-3Z" fill="#f5b82e" />
      <path d="M14 31h36M14 40h36M14 49h24" stroke="#d4d4d8" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function TerminalIcon({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect x="4" y="4" width="56" height="56" rx="14" fill="#18181b" stroke="#3f3f46" strokeWidth="2" />
      <path d="M16 22l10 9-10 9" fill="none" stroke="#f8fafc" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M31 40h15" stroke="#f8fafc" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export function SettingsIcon({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="gearBg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#94a3b8" />
          <stop offset="100%" stopColor="#475569" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="56" height="56" rx="14" fill="url(#gearBg)" />
      <circle cx="32" cy="32" r="15" fill="none" stroke="#e2e8f0" strokeWidth="7" strokeDasharray="6 5" />
      <circle cx="32" cy="32" r="10" fill="#334155" stroke="#cbd5e1" strokeWidth="2.5" />
      <circle cx="32" cy="32" r="4" fill="#94a3b8" />
    </svg>
  );
}

export function SnowballAppIcon({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="snowBg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1e3a5f" />
          <stop offset="65%" stopColor="#3b73a8" />
          <stop offset="100%" stopColor="#dbeafe" />
        </linearGradient>
        <radialGradient id="ballGrad" cx="35%" cy="32%" r="70%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="70%" stopColor="#e2efff" />
          <stop offset="100%" stopColor="#9fc0e2" />
        </radialGradient>
      </defs>
      <rect x="4" y="4" width="56" height="56" rx="14" fill="url(#snowBg)" />
      <path d="M4 47c14-6 42-6 56 0v3a10 10 0 0 1-10 10H14A10 10 0 0 1 4 50v-3Z" fill="#f8fafc" />
      <path d="M16 42Q29 19 42 29" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="2.2" strokeDasharray="2 5" strokeLinecap="round" />
      <circle cx="42" cy="29" r="11.5" fill="url(#ballGrad)" />
      <circle cx="20" cy="18" r="2" fill="rgba(255,255,255,0.8)" />
      <circle cx="50" cy="14" r="1.5" fill="rgba(255,255,255,0.65)" />
    </svg>
  );
}

export function TrashIcon({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="binGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#cbd5e1" />
          <stop offset="50%" stopColor="#f8fafc" />
          <stop offset="100%" stopColor="#94a3b8" />
        </linearGradient>
      </defs>
      <ellipse cx="32" cy="16" rx="16" ry="5" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1.5" />
      <path d="M16 16l4 36c0 3 5.5 5 12 5s12-2 12-5l4-36" fill="url(#binGrad)" stroke="#64748b" strokeWidth="1.2" />
      <path d="M22 22l2.5 29M32 23v29M42 22l-2.5 29" stroke="#94a3b8" strokeWidth="1.2" opacity="0.55" />
    </svg>
  );
}
