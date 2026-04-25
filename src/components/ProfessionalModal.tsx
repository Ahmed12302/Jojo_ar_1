import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Info, CheckCircle2, AlertCircle, AlertTriangle } from 'lucide-react';

interface ProfessionalModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  message: string;
  type?: 'info' | 'success' | 'error' | 'warning';
  onConfirm?: () => void;
  confirmLabel?: string;
}

export default function ProfessionalModal({
  isOpen,
  onClose,
  title,
  message,
  type = 'info',
  onConfirm,
  confirmLabel = 'موافق'
}: ProfessionalModalProps) {
  const icons = {
    info: <Info className="w-8 h-8 text-blue-400" />,
    success: <CheckCircle2 className="w-8 h-8 text-emerald-400" />,
    error: <AlertCircle className="w-8 h-8 text-rose-400" />,
    warning: <AlertTriangle className="w-8 h-8 text-amber-400" />
  };

  const colors = {
    info: 'border-blue-500/20 bg-blue-500/5',
    success: 'border-emerald-500/20 bg-emerald-500/5',
    error: 'border-rose-500/20 bg-rose-500/5',
    warning: 'border-amber-500/20 bg-amber-500/5'
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 sm:p-6" dir="rtl">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-950/80 backdrop-blur-md"
          />
          
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            className="relative w-full max-w-sm bg-slate-900 border border-slate-800 rounded-[32px] overflow-hidden shadow-2xl"
          >
            <div className={`p-8 flex flex-col items-center text-center ${colors[type]}`}>
              <div className="mb-6 p-4 bg-slate-950 rounded-2xl border border-white/5 shadow-inner">
                {icons[type]}
              </div>
              
              <h3 className="text-2xl font-bold text-white mb-3 tracking-tight">
                {title}
              </h3>
              
              <p className="text-slate-400 text-base leading-relaxed">
                {message}
              </p>
            </div>
            
            <div className="p-6 bg-slate-950/50 flex gap-3">
              {onConfirm ? (
                <>
                  <button
                    onClick={() => {
                      onConfirm();
                      onClose();
                    }}
                    className="flex-1 py-4 bg-brand-500 text-slate-900 font-bold rounded-2xl hover:bg-brand-400 transition-all shadow-lg shadow-brand-500/20 active:scale-95"
                  >
                    {confirmLabel}
                  </button>
                  <button
                    onClick={onClose}
                    className="flex-1 py-4 bg-slate-800 text-slate-300 font-bold rounded-2xl hover:bg-slate-700 transition-all active:scale-95"
                  >
                    إلغاء
                  </button>
                </>
              ) : (
                <button
                  onClick={onClose}
                  className="w-full py-4 bg-brand-500 text-slate-900 font-bold rounded-2xl hover:bg-brand-400 transition-all shadow-lg shadow-brand-500/20 active:scale-95"
                >
                  {confirmLabel}
                </button>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
