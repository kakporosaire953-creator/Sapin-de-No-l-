/**
 * Petit Père Noël dessiné pour AETHER : bonnet rouge sombre tombant sur le
 * côté, bordure et barbe ivoire. Silhouette lisible même en 20 pixels,
 * sans aucun détail criard (ni yeux, ni nez).
 */
export function SantaIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden fill="none">
      {/* Barbe */}
      <path
        d="M12 29 C13 37.5 18 43.5 24 44.5 C30 43.5 35 37.5 36 29 C32 32.2 28.2 33.4 24 33.4 C19.8 33.4 16 32.2 12 29 Z"
        fill="#f5efe3"
      />
      {/* Bonnet tombant */}
      <path
        d="M9 24.5 C9 12.5 16.5 4.5 27.5 3.5 C34.5 3 39.5 6.2 40.6 10.4 C41.1 12.3 39.9 14 38 14.4 L30.5 16.2 C22.5 18 14.5 20.2 9 24.5 Z"
        fill="#9e2b25"
      />
      {/* Pompon */}
      <circle cx="40.8" cy="11.4" r="3.1" fill="#f5efe3" />
      {/* Bordure du bonnet */}
      <rect x="7.5" y="21.5" width="33" height="7" rx="3.5" fill="#f5efe3" />
    </svg>
  );
}
