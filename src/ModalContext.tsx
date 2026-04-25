import React, { createContext, useContext, useState, useCallback } from 'react';
import ProfessionalModal from './components/ProfessionalModal';

interface ModalContextType {
  showAlert: (title: string, message: string, type?: 'info' | 'success' | 'error' | 'warning') => void;
  showConfirm: (title: string, message: string, onConfirm: () => void, confirmLabel?: string, type?: 'info' | 'success' | 'error' | 'warning') => void;
}

const ModalContext = createContext<ModalContextType | undefined>(undefined);

export function ModalProvider({ children }: { children: React.ReactNode }) {
  const [modalConfig, setModalConfig] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    type: 'info' | 'success' | 'error' | 'warning';
    onConfirm?: () => void;
    confirmLabel?: string;
  }>({
    isOpen: false,
    title: '',
    message: '',
    type: 'info'
  });

  const showAlert = useCallback((title: string, message: string, type: 'info' | 'success' | 'error' | 'warning' = 'info') => {
    setModalConfig({
      isOpen: true,
      title,
      message,
      type,
      onConfirm: undefined
    });
  }, []);

  const showConfirm = useCallback((title: string, message: string, onConfirm: () => void, confirmLabel?: string, type: 'info' | 'success' | 'error' | 'warning' = 'warning') => {
    setModalConfig({
      isOpen: true,
      title,
      message,
      type,
      onConfirm,
      confirmLabel
    });
  }, []);

  const closeModal = () => setModalConfig(prev => ({ ...prev, isOpen: false }));

  return (
    <ModalContext.Provider value={{ showAlert, showConfirm }}>
      {children}
      <ProfessionalModal
        isOpen={modalConfig.isOpen}
        onClose={closeModal}
        title={modalConfig.title}
        message={modalConfig.message}
        type={modalConfig.type}
        onConfirm={modalConfig.onConfirm}
        confirmLabel={modalConfig.confirmLabel}
      />
    </ModalContext.Provider>
  );
}

export function useModal() {
  const context = useContext(ModalContext);
  if (!context) {
    throw new Error('useModal must be used within a ModalProvider');
  }
  return context;
}
