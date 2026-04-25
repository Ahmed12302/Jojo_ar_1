import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, AlertCircle, CheckCircle2, Info } from 'lucide-react';

interface ProfessionalModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  message: string;
  type?: 'info' | 'success' | 'error' | 'warning';
  confirmLabel?: string;
  onConfirm?: () => void;
}

export default function ProfessionalModal({
  isOpen,
  onClose,
  title,
  message,
  type = 'info',
  confirmLabel,
  onConfirm
}: ProfessionalModalProps) {
  const icons = {
    info: <Info className="w-12 h-12 text-indigo-400" />,
    success: <CheckCircle2 className="w-12 h-12 text-emerald-400" />,
    error: <X className="w-12 h-12 text-rose-400" />,
    warning: <AlertCircle className="w-12 h-12 text-amber-400" />
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="modal-overlay" onClick={onClose}>
          <motion.div 
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-col items-center text-center">
              <div className="mb-6 p-4 bg-slate-950/50 rounded-3xl border border-slate-800">
                {icons[type]}
              </div>
              
              <h3 className="text-xl font-extrabold text-white mb-3 tracking-tight">
                {title}
              </h3>
              
              <p className="text-slate-400 text-sm leading-relaxed mb-8">
                {message}
              </p>
              
              <div className="flex flex-col w-full gap-3">
                {onConfirm && (
                  <button
                    onClick={() => {
                      onConfirm();
                      onClose();
                    }}
                    className="w-full py-4 bg-emerald-500 text-slate-950 rounded-2xl font-bold hover:bg-emerald-400 transition-all shadow-lg shadow-emerald-500/20 active:scale-[0.98]"
                  >
                    {confirmLabel || 'موافق'}
                  </button>
                )}
                
                <button
                  onClick={onClose}
                  className={`w-full py-4 rounded-2xl font-bold transition-all active:scale-[0.98] ${
                    onConfirm 
                      ? 'bg-slate-800 text-slate-300 hover:bg-slate-700' 
                      : 'bg-indigo-500 text-white hover:bg-indigo-400 shadow-lg shadow-indigo-500/20'
                  }`}
                >
                  {onConfirm ? 'إلغاء' : 'فهمت'}
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
