import React from 'react';

interface TerminalWindowProps {
  logs: string[];
  zIndex: number;
  isFocused: boolean;
  onFocus: () => void;
  onClose: () => void;
}

export function TerminalWindow({ logs, zIndex, isFocused, onFocus, onClose }: TerminalWindowProps) {
  return (
    <div
      style={{ zIndex }}
      onPointerDown={onFocus}
      className={`absolute left-8 top-14 w-[440px] max-w-[calc(100vw-48px)] overflow-hidden rounded-[11px] border border-white/15 bg-[#151821]/95 backdrop-blur-md ${
        isFocused ? 'shadow-[0_22px_50px_rgba(0,0,0,0.55)]' : 'shadow-[0_12px_30px_rgba(0,0,0,0.35)]'
      }`}
    >
      <div className="flex h-[26px] items-center justify-between border-b border-white/10 bg-[#232734] px-3">
        <div className="flex items-center gap-[6px]">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Terminal"
            className="h-2.5 w-2.5 rounded-full bg-[#ff5f57] hover:brightness-110"
          />
          <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
          <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
        </div>
        <span className="text-[11px] font-medium text-white/75">snowball-game — zsh</span>
        <span className="w-10" />
      </div>
      <div className="max-h-[210px] overflow-y-auto p-3 font-mono text-[11px] leading-[1.55] text-white/80">
        <div className="text-[#8fc4ff]">$ swift run SnowballGame</div>
        {logs.map((line, i) => (
          <div key={i} className="break-words text-white/75">
            {line}
          </div>
        ))}
      </div>
    </div>
  );
}

interface NotesWindowProps {
  zIndex: number;
  isFocused: boolean;
  onFocus: () => void;
  onClose: () => void;
}

export function NotesWindow({ zIndex, isFocused, onFocus, onClose }: NotesWindowProps) {
  return (
    <div
      style={{ zIndex }}
      onPointerDown={onFocus}
      className={`absolute left-[14%] top-[16%] w-[360px] max-w-[calc(100vw-48px)] overflow-hidden rounded-[11px] border border-black/10 bg-[#fbfaf5]/95 text-[#1f2937] backdrop-blur-md ${
        isFocused ? 'shadow-[0_22px_50px_rgba(0,0,0,0.42)]' : 'shadow-[0_12px_28px_rgba(0,0,0,0.28)]'
      }`}
    >
      <div className="flex h-[26px] items-center justify-between border-b border-black/8 bg-[#f2ede0] px-3">
        <div className="flex items-center gap-[6px]">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Notes"
            className="h-2.5 w-2.5 rounded-full bg-[#ff5f57] hover:brightness-110"
          />
          <span className="h-2.5 w-2.5 rounded-full bg-black/15" />
          <span className="h-2.5 w-2.5 rounded-full bg-black/15" />
        </div>
        <span className="text-[11px] font-medium text-[#4b5563]">Notes</span>
        <span className="w-10" />
      </div>
      <div className="p-4 text-[13px] leading-[1.55]">
        <h2 className="text-[15px] font-semibold text-[#111827]">Full-Screen Overlay Test</h2>
        <p className="mt-1.5 text-[#4b5563]">
          The Snowball Game now runs directly across the desktop screen using a transparent{' '}
          <span className="font-mono text-[12px] text-[#1f2937]">.borderless</span> floating overlay instead of a separate window.
        </p>
        <p className="mt-2.5 text-[12px] text-[#6b7280]">
          Snow drifts collect on top of the Dock while the snowcat scoops them into snowballs. Use ←/→ or A/D to drive, and click or drag anywhere to launch.
        </p>
      </div>
    </div>
  );
}
