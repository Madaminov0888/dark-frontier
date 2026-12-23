import { createContext, use, useCallback, useRef, useState, type ReactNode } from 'react';

const ToastContext = createContext<(text: string) => void>(() => undefined);
export const useToast = () => use(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [text, setText] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback((next: string) => {
    setText(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setText('');
    }, 2_600);
  }, []);
  return (
    <ToastContext value={show}>
      {children}
      <div id="toast" role="status" className={text ? 'on' : ''}>
        {text}
      </div>
    </ToastContext>
  );
}
