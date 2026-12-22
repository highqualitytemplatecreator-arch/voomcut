interface VoomcutLogoProps {
  size?: number;
  showWordmark?: boolean;
}

export function VoomcutLogo({size = 32, showWordmark = true}: VoomcutLogoProps) {
  return (
    <div className="flex items-center gap-2.5 select-none shrink-0">
      <div
        style={{width: size, height: size}}
        className="relative rounded-xl overflow-hidden bg-gradient-to-br from-[#FF2E93] via-[#FF5CAA] to-[#FF8EC7] p-[2px] shadow-[0_2px_10px_rgba(255,46,147,0.28)] ring-1 ring-[#FBCFE8] shrink-0 flex items-center justify-center"
      >
        <div className="w-full h-full rounded-[9px] bg-white flex items-center justify-center">
          <svg
            viewBox="0 0 32 32"
            fill="none"
            className="w-[78%] h-[78%]"
            aria-label="Voomcut Logo"
          >
            <path
              d="M6.5 8.5L14.2 23.5H17.8L25.5 8.5H20.8L16 18.2L11.2 8.5H6.5Z"
              fill="#FF2E93"
            />
            <path
              d="M21 6.5L26 9.5L21 12.5V6.5Z"
              fill="#DB2777"
            />
          </svg>
        </div>
      </div>
      {showWordmark && (
        <span className="text-lg font-bold tracking-tight whitespace-nowrap">
          <span className="text-[#831843]">Voom</span>
          <span className="text-[#F472B6]">·</span>
          <span className="text-[#FF2E93]">Cut</span>
        </span>
      )}
    </div>
  );
}
