import { useEffect, useRef, useState } from 'react';

export function useMobileBack(active: boolean, dismiss: () => boolean) {
  const callback = useRef(dismiss);
  callback.current = dismiss;
  const [hint, show] = useState(false);
  useEffect(() => {
    if (!active || !matchMedia('(pointer: coarse), (max-width: 1024px)').matches) return;
    let timer = 0;
    function arm() {
      clearTimeout(timer);
      show(false);
      if (!history.state?.enghubBack) history.pushState({ ...history.state, enghubBack: true }, '');
    }
    function back() {
      if (history.state?.enghubBack) return;
      const dialogs = Array.from(document.querySelectorAll<HTMLDialogElement>('dialog[open]'));
      const dialog =
        (document.activeElement?.closest('dialog[open]') as HTMLDialogElement | null) ?? dialogs.at(-1);
      if (dialog) {
        if ('requestClose' in dialog && typeof dialog.requestClose === 'function') dialog.requestClose();
        else if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
        arm();
      } else if (callback.current()) arm();
      else {
        show(true);
        timer = window.setTimeout(arm, 2300);
      }
    }
    arm();
    window.addEventListener('popstate', back);
    window.addEventListener('click', arm, true);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('popstate', back);
      window.removeEventListener('click', arm, true);
    };
  }, [active]);
  return hint;
}
