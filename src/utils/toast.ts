export type ToastType = 'success' | 'error' | 'info' | 'loading';

export interface ToastOptions {
  id: string;
  message: string;
  type: ToastType;
}

let toasts: ToastOptions[] = [];
type Listener = (toasts: ToastOptions[]) => void;
let listeners: Listener[] = [];

const emitChange = () => {
  listeners.forEach((listener) => listener([...toasts]));
};

export const subscribeToasts = (listener: Listener) => {
  listeners.push(listener);
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
};

export const toast = {
  success: (message: string, options?: any) => addToast(message, 'success', options?.id),
  error: (message: string, options?: any) => addToast(message, 'error', options?.id),
  info: (message: string, options?: any) => addToast(message, 'info', options?.id),
  loading: (message: string, options?: any) => addToast(message, 'loading', options?.id),

  dismiss: (id?: string) => {
    if (id) {
      toasts = toasts.filter((t) => t.id !== id);
    } else {
      toasts = [];
    }
    emitChange();
  },
};

const addToast = (message: string, type: ToastType, forceId?: string) => {
  const id = forceId || Math.random().toString(36).substring(2, 9);
  
  // If id exists, replace it, else push
  const existing = toasts.findIndex(t => t.id === id);
  if (existing > -1) {
    toasts[existing] = { id, message, type };
  } else {
    toasts = [...toasts, { id, message, type }];
  }
  
  emitChange();
  return id;
};

export const getToasts = () => [...toasts];
