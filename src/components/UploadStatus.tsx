import React from 'react';
import { useUpload } from '../UploadContext';
import { motion, AnimatePresence } from 'motion/react';
import { Loader2, CheckCircle2, AlertCircle, Film, Image as ImageIcon } from 'lucide-react';

export function UploadStatus() {
  const { activeUploads } = useUpload();

  if (activeUploads.length === 0) return null;

  return (
    <div className="fixed bottom-24 right-6 z-[100] flex flex-col gap-3 max-w-xs w-full pointer-events-none">
      <AnimatePresence>
        {activeUploads.map((task) => (
          <motion.div
            key={task.id}
            initial={{ opacity: 0, x: 50, scale: 0.9 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8, transition: { duration: 0.2 } }}
            className="bg-slate-900/95 backdrop-blur-md border border-slate-800 rounded-2xl p-4 shadow-2xl pointer-events-auto"
          >
            <div className="flex items-center gap-3 mb-3">
              <div className="p-2 bg-slate-800 rounded-xl text-emerald-400">
                {task.mediaType === 'video' ? <Film className="w-5 h-5" /> : <ImageIcon className="w-5 h-5" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-white truncate">
                  {task.type === 'story' ? 'رفع استوري' : 'إرسال ميديا'}
                </p>
                <p className="text-[10px] text-slate-500 truncate">{task.fileName}</p>
              </div>
              {task.status === 'compressing' || task.status === 'uploading' ? (
                <Loader2 className="w-4 h-4 text-emerald-500 animate-spin" />
              ) : task.status === 'completed' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-500" />
              )}
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-[10px] font-bold">
                <span className="text-slate-400">
                  {task.status === 'compressing' ? 'جاري الضغط...' : 
                   task.status === 'uploading' ? 'جاري الرفع...' : 
                   task.status === 'completed' ? 'تم الرفع بنجاح' : 'فشل الرفع'}
                </span>
                <span className="text-emerald-400">{task.progress}%</span>
              </div>
              <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${task.progress}%` }}
                  className={`h-full rounded-full ${
                    task.status === 'error' ? 'bg-rose-500' : 'bg-emerald-500'
                  }`}
                />
              </div>
            </div>
            
            {task.error && (
              <p className="mt-2 text-[10px] text-rose-400 font-medium leading-tight">
                {task.error}
              </p>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
