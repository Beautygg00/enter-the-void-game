// Schermo intero, rotazione e avvisi per chi gioca da telefono.
const ua = navigator.userAgent;

export const isPhoneLike = (): boolean => window.matchMedia('(pointer: coarse)').matches;
const isIPhone = (): boolean => /iPhone|iPod/.test(ua);
const isInAppBrowser = (): boolean => /Instagram|FBAN|FBAV|TikTok|musical_ly|BytedanceWebview|Line\//i.test(ua);
const isStandalone = (): boolean =>
  window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** Da chiamare dentro un tocco dell'utente. Dove il browser non lo permette (iPhone) non fa nulla. */
export async function enterImmersive(): Promise<void> {
  if (!isPhoneLike()) return;
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
    }
    const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    await orientation.lock?.('landscape');
  } catch {
    // Il browser ha rifiutato: resta il cancello "gira il telefono".
  }
}

/** Chiama onInterrupt quando il telefono torna in verticale o si esce dallo schermo intero. */
export function watchInterruptions(onInterrupt: () => void): void {
  const gate = document.createElement('div');
  gate.id = 'rotate-gate';
  gate.innerHTML = '<div class="rotate-icon">📱</div><b>GIRA IL TELEFONO</b><span>Si gioca in orizzontale</span>';
  document.body.appendChild(gate);

  window.matchMedia('(orientation: portrait)').addEventListener('change', (e) => {
    if (e.matches && isPhoneLike()) onInterrupt();
  });
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && isPhoneLike()) onInterrupt();
  });
}

/** Avviso nella schermata iniziale: browser interni (Instagram/TikTok) e iPhone senza schermo intero. */
export function showBootNote(): void {
  const note = document.querySelector<HTMLDivElement>('#boot-mobile-note');
  if (!note || !isPhoneLike() || isStandalone()) return;
  if (isInAppBrowser()) {
    note.textContent = `Sei nel browser di un'app: apri il link in ${isIPhone() ? 'Safari' : 'Chrome'} per giocare a schermo intero.`;
  } else if (isIPhone()) {
    note.textContent = 'iPhone: per lo schermo intero tocca Condividi → "Aggiungi alla schermata Home" e apri il gioco da lì.';
  }
}
