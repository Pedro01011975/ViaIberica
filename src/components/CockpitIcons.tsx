interface IconProps {
  className?: string;
}

/**
 * Row 1 #1 — Stacked Traffic/Map Layers (Blue / White / Red diamonds)
 */
export function LayersColorIcon({ className = 'h-6 w-6' }: IconProps) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
      {/* Bottom Red Layer */}
      <path
        d="M16 19.5L26 24L16 28.5L6 24L16 19.5Z"
        fill="#EF4444"
        stroke="#EF4444"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      {/* Middle White Layer */}
      <path
        d="M16 13.5L26 18L16 22.5L6 18L16 13.5Z"
        fill="#FFFFFF"
        stroke="#FFFFFF"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      {/* Top Electric Blue Layer */}
      <path
        d="M16 5.5L26 10.5L16 15.5L6 10.5L16 5.5Z"
        fill="#0EA5E9"
        stroke="#0EA5E9"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Row 1 #2 — 2D Folded Map + Blue Pin + "2D" Blue Pill
 */
export function Map2DIcon({ className = 'h-6 w-6' }: IconProps) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
      {/* Folded map panels */}
      <path d="M4 11L11 8.5L11 23L4 25.5V11Z" fill="#CBD5E1" />
      <path d="M11 8.5L19 11L19 25.5L11 23V8.5Z" fill="#94A3B8" />
      <path d="M19 11L26 8.5V21L19 23.5V11Z" fill="#E2E8F0" />
      <path
        d="M4 11L11 8.5L19 11L26 8.5V21L19 23.5L11 21L4 23.5V11Z"
        stroke="#FFFFFF"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      {/* Blue map pin */}
      <path
        d="M16 3C13.2 3 11 5.1 11 7.8C11 11.4 16 16.5 16 16.5C16 16.5 21 11.4 21 7.8C21 5.1 18.8 3 16 3Z"
        fill="#0EA5E9"
        stroke="#0B101B"
        strokeWidth="1"
      />
      <circle cx="16" cy="7.8" r="2" fill="#0B101B" />
      {/* 2D Pill */}
      <rect x="14.5" y="19.5" width="15" height="9.5" rx="4.75" fill="#0284C7" />
      <text
        x="22"
        y="26.2"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="6.8"
        fontWeight="800"
        fontFamily="ui-sans-serif, system-ui, sans-serif"
      >
        2D
      </text>
    </svg>
  );
}

/**
 * Row 1 #3 — 3D Perspective Map + Blue Pin + "3D" Blue Pill
 */
export function Map3DIcon({ className = 'h-6 w-6' }: IconProps) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
      {/* Perspective 3D ground sheet */}
      <path
        d="M3 20.5L9.5 13.5L22.5 13.5L28 20.5L20.5 23.5L11 21.5L3 20.5Z"
        fill="#94A3B8"
        stroke="#FFFFFF"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M9.5 13.5L12 22M21 13.5L19 23" stroke="#E2E8F0" strokeWidth="1.2" />
      {/* Elevated Blue Pin */}
      <path
        d="M16 2.5C13 2.5 10.6 4.8 10.6 7.7C10.6 11.6 16 17.5 16 17.5C16 17.5 21.4 11.6 21.4 7.7C21.4 4.8 19 2.5 16 2.5Z"
        fill="#0EA5E9"
        stroke="#0B101B"
        strokeWidth="1"
      />
      <circle cx="16" cy="7.7" r="2.1" fill="#0B101B" />
      {/* 3D Pill */}
      <rect x="14.5" y="19.5" width="15" height="9.5" rx="4.75" fill="#0284C7" />
      <text
        x="22"
        y="26.2"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="6.8"
        fontWeight="800"
        fontFamily="ui-sans-serif, system-ui, sans-serif"
      >
        3D
      </text>
    </svg>
  );
}

/**
 * Row 1 #4 — Compass Ring with 'N' + Red/White Diamond Needle
 */
export function CompassNorthIcon({ className = 'h-6 w-6' }: IconProps) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
      <path
        d="M11.5 6.3A10.5 10.5 0 1 0 20.5 6.3"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <text
        x="16"
        y="8.5"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="7"
        fontWeight="800"
        fontFamily="ui-sans-serif, system-ui, sans-serif"
      >
        N
      </text>
      {/* Red North tip */}
      <path d="M21 11L14.2 15.2L17.4 18.4L21 11Z" fill="#EF4444" />
      {/* White South tip */}
      <path d="M11 22.5L17.4 18.4L14.2 15.2L11 22.5Z" fill="#FFFFFF" />
    </svg>
  );
}

/**
 * Row 1 #5 — GPS / Center Target (White Crosshair Ring + Blue Center Dot)
 */
export function TargetCenterIcon({ className = 'h-6 w-6' }: IconProps) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
      <circle cx="16" cy="16" r="8.2" stroke="#FFFFFF" strokeWidth="2.6" />
      <path
        d="M16 3.5V7.5M16 24.5V28.5M3.5 16H7.5M24.5 16H28.5"
        stroke="#FFFFFF"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <circle cx="16" cy="16" r="4.2" fill="#0EA5E9" />
    </svg>
  );
}

/**
 * Row 3 #5 — Highway / Autoestrada with Overpass & Blue "A1" Badge
 */
export function HighwayA1Icon({ className = 'h-6 w-6' }: IconProps) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
      {/* Converging highway lanes */}
      <path d="M7.5 27L12 7H14.8L12.6 27H7.5Z" fill="#FFFFFF" />
      <path d="M24.5 27L20 7H17.2L19.4 27H24.5Z" fill="#FFFFFF" />
      {/* Overpass bridge */}
      <path
        d="M4.5 14.5H27.5V17H24.8V19H23V17H9V19H7.2V17H4.5V14.5Z"
        fill="#FFFFFF"
      />
      {/* Blue A1 highway shield badge */}
      <rect x="17.5" y="4" width="12" height="8" rx="2.5" fill="#0284C7" />
      <text
        x="23.5"
        y="10"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="5.8"
        fontWeight="800"
        fontFamily="ui-sans-serif, system-ui, sans-serif"
      >
        A1
      </text>
    </svg>
  );
}

/**
 * Row 4 #1 — Zoom In Magnifier (White Ring + Blue '+')
 */
export function ZoomInColorIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
      <circle cx="13.5" cy="13.5" r="7.8" stroke="#FFFFFF" strokeWidth="2.6" />
      <path d="M19.5 19.5L26.5 26.5" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M13.5 10V17M10 13.5H17" stroke="#0EA5E9" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Row 4 #2 — Zoom Out Magnifier (White Ring + Blue '-')
 */
export function ZoomOutColorIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
      <circle cx="13.5" cy="13.5" r="7.8" stroke="#FFFFFF" strokeWidth="2.6" />
      <path d="M19.5 19.5L26.5 26.5" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M10 13.5H17" stroke="#0EA5E9" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Row 4 #3 — Search Magnifier (White Ring + Blue Handle)
 */
export function SearchColorIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
      <circle cx="13.5" cy="13.5" r="7.8" stroke="#FFFFFF" strokeWidth="2.6" />
      <path d="M19.5 19.5L26.5 26.5" stroke="#0EA5E9" strokeWidth="3.4" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Row 4 #4 — Fuel Pump (Bold White Silhouette + Red Fuel Drop)
 */
export function FuelColorIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
      <rect x="6" y="5" width="13.5" height="21" rx="2.5" fill="#FFFFFF" />
      <rect x="8.5" y="7.8" width="8.5" height="5.5" rx="1" fill="#0B101B" />
      <rect x="4.5" y="25" width="16.5" height="2.6" rx="1.2" fill="#FFFFFF" />
      {/* Nozzle & Hose */}
      <path
        d="M19.5 10.5L23.5 13V21.5C23.5 23 22.3 24 21 24C19.8 24 19.5 23 19.5 22"
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M22.5 8L25.5 11" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
      {/* Red Drop */}
      <path
        d="M12.8 15.2C12.8 15.2 10.2 18.2 10.2 20C10.2 21.4 11.4 22.5 12.8 22.5C14.2 22.5 15.4 21.4 15.4 20C15.4 18.2 12.8 15.2 12.8 15.2Z"
        fill="#EF4444"
      />
    </svg>
  );
}

/**
 * Row 4 #5 — Traffic / Road Alert Warning Triangle (Red Border + White Fill + Dark Car)
 */
export function TrafficWarningIcon({ className = 'h-6 w-6' }: IconProps) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
      <path
        d="M16 4.2L28.5 26.2C29 27.1 28.4 28 27.3 28H4.7C3.6 28 3 27.1 3.5 26.2L16 4.2Z"
        fill="#FFFFFF"
        stroke="#EF4444"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* Car silhouette inside */}
      <path
        d="M11.5 19.2L12.6 16.4C12.9 15.8 13.5 15.4 14.2 15.4H17.8C18.5 15.4 19.1 15.8 19.4 16.4L20.5 19.2H21.2C21.7 19.2 22 19.6 22 20.1V22.5C22 23 21.6 23.3 21.1 23.3H20.3V24.2C20.3 24.6 20 24.9 19.6 24.9H18.8C18.4 24.9 18.1 24.6 18.1 24.2V23.3H13.9V24.2C13.9 24.6 13.6 24.9 13.2 24.9H12.4C12 24.9 11.7 24.6 11.7 24.2V23.3H10.9C10.4 23.3 10 23 10 22.5V20.1C10 19.6 10.3 19.2 10.8 19.2H11.5Z"
        fill="#0B101B"
      />
      <circle cx="12.4" cy="21" r="0.9" fill="#FFFFFF" />
      <circle cx="19.6" cy="21" r="0.9" fill="#FFFFFF" />
    </svg>
  );
}

/**
 * Matching Voice Cockpit Icon (Bold White Speaker + Electric Blue Waves / Red Mute Slash)
 */
export function VoiceColorIcon({
  enabled,
  className = 'h-6 w-6',
}: {
  enabled: boolean;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
      <path
        d="M6.5 12.5H11L17.2 7.2V24.8L11 19.5H6.5C5.7 19.5 5 18.8 5 18V14C5 13.2 5.7 12.5 6.5 12.5Z"
        fill={enabled ? '#FFFFFF' : '#94A3B8'}
      />
      {enabled ? (
        <>
          <path
            d="M20.8 11.5C22.2 12.8 23 14.3 23 16C23 17.7 22.2 19.2 20.8 20.5"
            stroke="#0EA5E9"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path
            d="M23.8 8.5C26 10.5 27.2 13.1 27.2 16C27.2 18.9 26 21.5 23.8 23.5"
            stroke="#0EA5E9"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </>
      ) : (
        <path
          d="M21 12L27 20M27 12L21 20"
          stroke="#EF4444"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

/**
 * Matching Microphone Voice Input Icon (Bold White Mic + Electric Blue / Red Listening Accent)
 */
export function MicColorIcon({
  listening = false,
  className = 'h-5 w-5',
}: {
  listening?: boolean;
  className?: string;
}) {
  const accent = listening ? '#EF4444' : '#0EA5E9';
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
      <rect x="11.5" y="4.5" width="9" height="14.5" rx="4.5" fill="#FFFFFF" />
      <path
        d="M8 14.5C8 19 11.6 22.5 16 22.5C20.4 22.5 24 19 24 14.5"
        stroke={accent}
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M16 22.5V27M11.5 27H20.5"
        stroke="#FFFFFF"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

