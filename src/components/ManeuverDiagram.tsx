import { stripHtml } from '../utils/voice';

interface ManeuverDiagramProps {
  maneuver?: string;
  instruction?: string;
  className?: string;
}

export function extractRoundaboutExit(
  maneuver: string,
  cleanInstruction: string
): number | null {
  const m = maneuver.toUpperCase();
  const text = cleanInstruction.toLowerCase();
  const isRoundabout =
    m.includes('ROUNDABOUT') ||
    /\b(rotunda|rotonda|glorieta)\b/.test(text);

  if (!isRoundabout) return null;

  const numMatch =
    text.match(/\b([1-6])[.ªº°\s]*(?:sa[ií]da|salida)\b/) ??
    text.match(/\b(?:sa[ií]da|salida)\s*(?:n[.º°]?\s*)?([1-6])\b/);
  if (numMatch) {
    return Number(numMatch[1]);
  }

  if (/\b(primeir[ao]|primer[ao]?)\b/.test(text)) return 1;
  if (/\b(segund[ao])\b/.test(text)) return 2;
  if (/\b(terceir[ao]|tercer[ao]?)\b/.test(text)) return 3;
  if (/\b(quart[ao]|cuart[ao])\b/.test(text)) return 4;
  if (/\b(quint[ao])\b/.test(text)) return 5;
  if (/\b(sext[ao])\b/.test(text)) return 6;

  if (m.includes('RIGHT')) return 1;
  if (m.includes('LEFT')) return 3;
  return 2;
}

function resolveManeuverKind(maneuver: string, cleanInstruction: string): string {
  const m = maneuver.toUpperCase();
  const text = cleanInstruction.toLowerCase();

  if (m.includes('UTURN') || /invers[ãa]o|cambio de sentido|meia-volta/.test(text)) {
    return m.includes('RIGHT') || /direita|derecha/.test(text)
      ? 'UTURN_RIGHT'
      : 'UTURN_LEFT';
  }
  if (m.includes('FORK_LEFT')) return 'FORK_LEFT';
  if (m.includes('FORK_RIGHT')) return 'FORK_RIGHT';
  if (m.includes('RAMP_LEFT') || m.includes('EXIT_LEFT')) return 'RAMP_LEFT';
  if (m.includes('RAMP_RIGHT') || m.includes('EXIT_RIGHT')) return 'RAMP_RIGHT';
  if (m.includes('MERGE') || /\b(incorp[oó]r|conflu[eê]ncia)\b/.test(text)) return 'MERGE';

  if (m.includes('SHARP_LEFT') || /acentuada\s+[àa]\s+esquerda|brusco\s+a\s+la\s+izquierda/.test(text)) {
    return 'SHARP_LEFT';
  }
  if (m.includes('SHARP_RIGHT') || /acentuada\s+[àa]\s+direita|brusco\s+a\s+la\s+derecha/.test(text)) {
    return 'SHARP_RIGHT';
  }
  if (
    m.includes('SLIGHT_LEFT') ||
    m.includes('KEEP_LEFT') ||
    /ligeiramente\s+[àa]\s+esquerda|mantenha-se\s+[àa]\s+esquerda|mantente\s+a\s+la\s+izquierda|levemente\s+a\s+la\s+izquierda/.test(text)
  ) {
    return 'SLIGHT_LEFT';
  }
  if (
    m.includes('SLIGHT_RIGHT') ||
    m.includes('KEEP_RIGHT') ||
    /ligeiramente\s+[àa]\s+direita|mantenha-se\s+[àa]\s+direita|mantente\s+a\s+la\s+derecha|levemente\s+a\s+la\s+derecha/.test(text)
  ) {
    return 'SLIGHT_RIGHT';
  }
  if (m.includes('LEFT') || /[àa]\s+esquerda|a\s+la\s+izquierda/.test(text)) {
    return 'TURN_LEFT';
  }
  if (m.includes('RIGHT') || /[àa]\s+direita|a\s+la\s+derecha/.test(text)) {
    return 'TURN_RIGHT';
  }
  if (/\bsa[ií]da\b|\bsalida\b/.test(text)) {
    return 'RAMP_RIGHT';
  }
  return 'STRAIGHT';
}

export function ManeuverDiagram({
  maneuver = 'STRAIGHT',
  instruction = '',
  className = 'h-10 w-10 sm:h-11 sm:w-11',
}: ManeuverDiagramProps) {
  const clean = stripHtml(instruction);
  const roundaboutExit = extractRoundaboutExit(maneuver, clean);

  // Styled to match the bold White + Electric Blue (#0EA5E9) + Slate automotive icon pack
  if (roundaboutExit !== null) {
    let arcAndExitPath = 'M 16 22 A 6.5 6.5 0 0 0 16 9 L 16 3.5';
    let arrowHeadPath = 'M 12.8 6.5 L 16 2.8 L 19.2 6.5';

    if (roundaboutExit === 1) {
      arcAndExitPath = 'M 16 22 A 6.5 6.5 0 0 0 22.5 15.5 L 28.5 15.5';
      arrowHeadPath = 'M 25.2 12.3 L 29 15.5 L 25.2 18.7';
    } else if (roundaboutExit === 2) {
      arcAndExitPath = 'M 16 22 A 6.5 6.5 0 0 0 16 9 L 16 3.5';
      arrowHeadPath = 'M 12.8 6.5 L 16 2.8 L 19.2 6.5';
    } else if (roundaboutExit === 3) {
      arcAndExitPath = 'M 16 22 A 6.5 6.5 0 1 0 9.5 15.5 L 3.5 15.5';
      arrowHeadPath = 'M 6.8 12.3 L 3 15.5 L 6.8 18.7';
    } else {
      arcAndExitPath = 'M 16 22 A 6.5 6.5 0 1 0 11.4 20.1 L 6.5 25';
      arrowHeadPath = 'M 6.2 21 L 5.8 25.5 L 10.3 25';
    }

    return (
      <svg
        viewBox="0 0 32 32"
        className={className}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-label={`Rotunda ${roundaboutExit}ª saída`}
      >
        {/* Subtle base circle + inactive exits */}
        <circle cx="16" cy="15.5" r="6.5" stroke="#64748B" strokeWidth="2.5" strokeOpacity="0.45" />
        <path d="M 22.5 15.5 L 26 15.5" stroke="#64748B" strokeWidth="2.2" strokeOpacity="0.4" />
        <path d="M 16 9 L 16 5.5" stroke="#64748B" strokeWidth="2.2" strokeOpacity="0.4" />
        <path d="M 9.5 15.5 L 6 15.5" stroke="#64748B" strokeWidth="2.2" strokeOpacity="0.4" />

        {/* Blue entry stub matching Row 2 style + bold white counter-clockwise exit path */}
        <path d="M 16 29.5 L 16 24.5" stroke="#0EA5E9" strokeWidth="3.4" />
        <path d="M 16 24.5 L 16 22" stroke="#FFFFFF" strokeWidth="3.2" />
        <path d={arcAndExitPath} stroke="#FFFFFF" strokeWidth="3.2" />
        <path d={arrowHeadPath} stroke="#FFFFFF" strokeWidth="3.2" />

        {/* Electric blue center dot with exit ordinal */}
        <circle cx="16" cy="15.5" r="4.2" fill="#0EA5E9" />
        <text
          x="16"
          y="18.1"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="7.8"
          fontWeight="800"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
        >
          {roundaboutExit}
        </text>
      </svg>
    );
  }

  const kind = resolveManeuverKind(maneuver, clean);

  return (
    <svg
      viewBox="0 0 32 32"
      className={className}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-label={kind}
    >
      {kind === 'TURN_RIGHT' && (
        <>
          <path d="M 17 28 V 22" stroke="#0EA5E9" strokeWidth="3.4" />
          <path d="M 11.5 27.5 V 15 Q 11.5 11 15.5 11 H 26" stroke="#FFFFFF" strokeWidth="3.6" />
          <path d="M 21.5 6.5 L 26.8 11 L 21.5 15.5" stroke="#FFFFFF" strokeWidth="3.6" />
        </>
      )}

      {kind === 'TURN_LEFT' && (
        <>
          <path d="M 15 28 V 22" stroke="#0EA5E9" strokeWidth="3.4" />
          <path d="M 20.5 27.5 V 15 Q 20.5 11 16.5 11 H 6" stroke="#FFFFFF" strokeWidth="3.6" />
          <path d="M 10.5 6.5 L 5.2 11 L 10.5 15.5" stroke="#FFFFFF" strokeWidth="3.6" />
        </>
      )}

      {kind === 'SLIGHT_RIGHT' && (
        <>
          <path d="M 4.5 27 L 12.5 8" stroke="#0EA5E9" strokeWidth="2.4" />
          <path d="M 24.5 27 L 27 16" stroke="#64748B" strokeWidth="2.2" />
          <path d="M 13.5 27.5 Q 15 17 22.5 7.5" stroke="#FFFFFF" strokeWidth="3.6" />
          <path d="M 17 8.5 L 23 7 L 23.5 13" stroke="#FFFFFF" strokeWidth="3.6" />
        </>
      )}

      {kind === 'SLIGHT_LEFT' && (
        <>
          <path d="M 27.5 27 L 19.5 8" stroke="#0EA5E9" strokeWidth="2.4" />
          <path d="M 7.5 27 L 5 16" stroke="#64748B" strokeWidth="2.2" />
          <path d="M 18.5 27.5 Q 17 17 9.5 7.5" stroke="#FFFFFF" strokeWidth="3.6" />
          <path d="M 15 8.5 L 9 7 L 8.5 13" stroke="#FFFFFF" strokeWidth="3.6" />
        </>
      )}

      {kind === 'SHARP_LEFT' && (
        <>
          <path d="M 22 28 V 23.5" stroke="#0EA5E9" strokeWidth="3.2" />
          <path d="M 22 24 V 10 L 8.5 22" stroke="#FFFFFF" strokeWidth="3.6" />
          <path d="M 8 16 L 8 22.5 L 14.5 22" stroke="#FFFFFF" strokeWidth="3.6" />
        </>
      )}

      {kind === 'SHARP_RIGHT' && (
        <>
          <path d="M 10 28 V 23.5" stroke="#0EA5E9" strokeWidth="3.2" />
          <path d="M 10 24 V 10 L 23.5 22" stroke="#FFFFFF" strokeWidth="3.6" />
          <path d="M 17.5 22 L 24 22.5 L 24 16" stroke="#FFFFFF" strokeWidth="3.6" />
        </>
      )}

      {kind === 'UTURN_LEFT' && (
        <>
          <path d="M 22 28 V 24" stroke="#0EA5E9" strokeWidth="3.4" />
          <path d="M 22 23.5 V 12 A 6 6 0 0 0 10 12 V 24" stroke="#FFFFFF" strokeWidth="3.4" />
          <path d="M 6 20 L 10 25 L 14 20" stroke="#FFFFFF" strokeWidth="3.4" />
        </>
      )}

      {kind === 'UTURN_RIGHT' && (
        <>
          <path d="M 10 28 V 24" stroke="#0EA5E9" strokeWidth="3.4" />
          <path d="M 10 23.5 V 12 A 6 6 0 0 1 22 12 V 24" stroke="#FFFFFF" strokeWidth="3.4" />
          <path d="M 18 20 L 22 25 L 26 20" stroke="#FFFFFF" strokeWidth="3.4" />
        </>
      )}

      {kind === 'FORK_LEFT' && (
        <>
          <path d="M 9.5 27.5 L 12 18" stroke="#0EA5E9" strokeWidth="2.4" />
          <path d="M 22.5 27.5 L 20 18" stroke="#0EA5E9" strokeWidth="2.4" />
          <path d="M 16 27.5 V 18.5 Q 16 14 23 8" stroke="#64748B" strokeWidth="2.8" />
          <path d="M 16 27.5 V 18.5 Q 16 14 9 7.5" stroke="#FFFFFF" strokeWidth="3.4" />
          <path d="M 8 13 L 8.5 7 L 14.5 8.5" stroke="#FFFFFF" strokeWidth="3.4" />
        </>
      )}

      {kind === 'FORK_RIGHT' && (
        <>
          <path d="M 9.5 27.5 L 12 18" stroke="#0EA5E9" strokeWidth="2.4" />
          <path d="M 22.5 27.5 L 20 18" stroke="#0EA5E9" strokeWidth="2.4" />
          <path d="M 16 27.5 V 18.5 Q 16 14 9 8" stroke="#64748B" strokeWidth="2.8" />
          <path d="M 16 27.5 V 18.5 Q 16 14 23 7.5" stroke="#FFFFFF" strokeWidth="3.4" />
          <path d="M 17.5 8.5 L 23.5 7 L 24 13" stroke="#FFFFFF" strokeWidth="3.4" />
        </>
      )}

      {kind === 'RAMP_LEFT' && (
        <>
          <path d="M 20.5 28 V 5.5" stroke="#64748B" strokeWidth="2.8" />
          <path d="M 11 27.5 L 7 15" stroke="#0EA5E9" strokeWidth="2.4" />
          <path d="M 20.5 27.5 V 18 L 8.5 8" stroke="#FFFFFF" strokeWidth="3.4" />
          <path d="M 8 13.5 L 8 7.5 L 14 8" stroke="#FFFFFF" strokeWidth="3.4" />
        </>
      )}

      {kind === 'RAMP_RIGHT' && (
        <>
          <path d="M 11.5 28 V 5.5" stroke="#64748B" strokeWidth="2.8" />
          <path d="M 21 27.5 L 25 15" stroke="#0EA5E9" strokeWidth="2.4" />
          <path d="M 11.5 27.5 V 18 L 23.5 8" stroke="#FFFFFF" strokeWidth="3.4" />
          <path d="M 18 8 L 24 7.5 L 24 13.5" stroke="#FFFFFF" strokeWidth="3.4" />
        </>
      )}

      {kind === 'MERGE' && (
        <>
          <path d="M 4.5 27 L 11 6" stroke="#0EA5E9" strokeWidth="2.4" />
          <path d="M 25 27 L 23 6" stroke="#64748B" strokeWidth="2.2" />
          <path d="M 17 27 L 17.5 19 M 18 14 L 18.5 6" stroke="#94A3B8" strokeWidth="1.8" />
          <path d="M 10.5 26.5 C 11 20 16.5 18 16.5 11" stroke="#FFFFFF" strokeWidth="3.2" />
          <path d="M 13 14 L 16.5 10.2 L 20 14" stroke="#FFFFFF" strokeWidth="3.2" />
        </>
      )}

      {kind === 'STRAIGHT' && (
        <>
          <path d="M 16 28.5 V 25" stroke="#0EA5E9" strokeWidth="3.8" />
          <path d="M 16 22 V 6.5" stroke="#FFFFFF" strokeWidth="3.8" />
          <path d="M 11 11.5 L 16 5.5 L 21 11.5" stroke="#FFFFFF" strokeWidth="3.8" />
        </>
      )}
    </svg>
  );
}
