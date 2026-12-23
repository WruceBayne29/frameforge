import { useEffect } from 'react';
import { toast, Toaster } from 'sonner';

type Kind = 'info' | 'error';

let mounted = false;
/** Messages sent before the toaster is on screen (e.g. on start-up), shown once it is. */
const waiting: Array<{ text: string; kind: Kind }> = [];

function show(text: string, kind: Kind): void {
  if (kind === 'error') toast.error(text, { duration: 6000 });
  else toast(text, { duration: 3200 });
}

/** Shows a short notification at the bottom of the screen. */
export function notify(text: string, kind: Kind = 'info'): void {
  if (!mounted) waiting.push({ text, kind });
  else show(text, kind);
}

/** The notification area (Sonner), styled as a status-line message. */
export function Toasts({ theme }: { theme: 'light' | 'dark' }) {
  useEffect(() => {
    // Sonner's own effect (a child) has subscribed by now.
    mounted = true;
    waiting.splice(0).forEach((m) => show(m.text, m.kind));
    return () => {
      mounted = false;
    };
  }, []);
  return (
    <Toaster
      className="toasts"
      position="bottom-center"
      theme={theme}
      visibleToasts={3}
      offset={36}
      mobileOffset={{ bottom: 64 }}
      toastOptions={{
        unstyled: true,
        classNames: { toast: 'toast', error: 'error', title: 'toast-title' },
      }}
    />
  );
}
