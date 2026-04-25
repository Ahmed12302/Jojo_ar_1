import React, { createContext, useContext, useState, useCallback } from 'react';
import { collection, addDoc, serverTimestamp, setDoc, doc, Timestamp } from 'firebase/firestore';
import { useModal } from './ModalContext';
import { db } from './firebase';

interface UploadTask {
  id: string;
  fileName: string;
  progress: number;
  status: 'compressing' | 'uploading' | 'completed' | 'error';
  type: 'story' | 'chat';
  mediaType: 'image' | 'video' | 'audio';
  chatId?: string;
  userId?: string;
  previewUrl?: string;
  error?: string;
}

interface UploadContextType {
  activeUploads: UploadTask[];
  uploadStory: (userId: string, file: File, privacy: 'all' | 'friends', viewers: string[]) => Promise<void>;
  uploadChatMessage: (chatId: string, userId: string, file: File, mediaType: 'image' | 'video' | 'audio', isVoiceRecord?: boolean) => Promise<void>;
  processImage: (file: File) => Promise<string>;
}

const UploadContext = createContext<UploadContextType | undefined>(undefined);

export function UploadProvider({ children }: { children: React.ReactNode }) {
  const [activeUploads, setActiveUploads] = useState<UploadTask[]>([]);
  const { showAlert } = useModal();

  const updateTask = useCallback((id: string, updates: Partial<UploadTask>) => {
    setActiveUploads(prev => prev.map(task => task.id === id ? { ...task, ...updates } : task));
  }, []);

  const removeTask = useCallback((id: string) => {
    setTimeout(() => {
      setActiveUploads(prev => prev.filter(task => task.id !== id));
    }, 3000);
  }, []);

  const fileToBase64 = (file: Blob | File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = error => reject(error);
    });
  };

  const compressImage = async (file: File): Promise<string> => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (e) => {
        const img = new Image();
        img.src = e.target?.result as string;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;
          const MAX_DIM = 800; // Fast WhatsApp-like size
          if (width > height && width > MAX_DIM) {
            height *= MAX_DIM / width;
            width = MAX_DIM;
          } else if (height > MAX_DIM) {
            width *= MAX_DIM / height;
            height = MAX_DIM;
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, width, height);
          const base64 = canvas.toDataURL('image/jpeg', 0.6); // 60% quality for very fast upload
          resolve(base64);
        };
        img.onerror = () => resolve('');
      };
      reader.onerror = () => resolve('');
    });
  };

  const generateVideoThumbnail = (file: File): Promise<string> => {
    return new Promise((resolve) => {
      const video = document.createElement('video');
      video.playsInline = true;
      video.muted = true;
      video.autoplay = true; // helps on some mobile browsers
      video.src = URL.createObjectURL(file);
      
      let seeked = false;
      const timeToSeek = 0.5; // seek slightly further for a good frame
      
      video.onloadeddata = () => {
        if (!seeked) {
          seeked = true;
          if (video.duration && video.duration >= timeToSeek) {
            video.currentTime = timeToSeek;
          } else {
            video.currentTime = 0;
          }
        }
      };
      
      const captureFrame = () => {
        try {
          const canvas = document.createElement('canvas');
          let width = video.videoWidth || 400;
          let height = video.videoHeight || 400;
          
          const maxDim = 400;
          if (width > height && width > maxDim) {
            height *= maxDim / width;
            width = maxDim;
          } else if (height > maxDim) {
            width *= maxDim / height;
            height = maxDim;
          }
          
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(video, 0, 0, canvas.width, canvas.height);
          URL.revokeObjectURL(video.src);
          resolve(canvas.toDataURL('image/jpeg', 0.6));
        } catch (e) {
          console.error("Thumbnail extraction error:", e);
          URL.revokeObjectURL(video.src);
          resolve('');
        }
      };

      video.onseeked = captureFrame;
      
      // Fallback in case seeked doesn't fire
      setTimeout(() => {
        if (video.readyState >= 2) {
          captureFrame();
        } else {
          URL.revokeObjectURL(video.src);
          resolve('');
        }
      }, 1500);
      
      video.onerror = () => {
         URL.revokeObjectURL(video.src);
         resolve('');
      };
      
      video.load();
    });
  };

  const processImage = async (file: File): Promise<string> => {
    const base64Data = await compressImage(file);
    if (!base64Data) throw new Error('فشل في معالجة الصورة');
    if (base64Data.length > 800000) {
      throw new Error('حجم الصورة كبير جداً بعد الضغط. يرجى اختيار صورة أصغر.');
    }
    return base64Data;
  };

  const uploadStory = async (userId: string, file: File, privacy: 'all' | 'friends', viewers: string[]) => {
    const isVideo = file.type.startsWith('video/');
    const isAudio = file.type.startsWith('audio/');
    const isImage = file.type.startsWith('image/');

    if (file.size > 15 * 1024 * 1024) { 
      showAlert('حجم الملف كبير', 'حجم الملف كبير جداً. الحد الأقصى هو 15 ميجابايت.', 'warning');
      return;
    }

    const id = `story_${Date.now()}`;
    const mediaType = isVideo ? 'video' : isAudio ? 'audio' : 'image';
    const previewUrl = isAudio || isVideo ? '' : URL.createObjectURL(file);
    const newTask: UploadTask = { id, fileName: file.name, progress: 0, status: 'compressing', type: 'story', mediaType, userId, previewUrl };
    setActiveUploads(prev => [...prev, newTask]);

    if (isVideo) {
      generateVideoThumbnail(file).then(thumb => {
        if (thumb) {
          updateTask(id, { previewUrl: thumb });
        }
      }).catch(e => console.error("Thumb fail", e));
    }

    try {
      if (mediaType === 'image') {
        updateTask(id, { progress: 20 });
        const base64Data = await compressImage(file);

        if (!base64Data) throw new Error('فشل في معالجة الصورة');

        updateTask(id, { status: 'uploading', progress: 60 });

        await addDoc(collection(db, 'stories'), {
          userId,
          mediaUrl: base64Data,
          mediaType,
          privacy,
          viewerIds: viewers,
          viewedBy: [],
          createdAt: serverTimestamp(),
          expiresAt: Timestamp.fromDate(new Date(Date.now() + 24 * 60 * 60 * 1000))
        });

        updateTask(id, { status: 'completed', progress: 100 });
        removeTask(id);
      } else {
        // Video or Audio Upload using Firestore Chunks
        updateTask(id, { status: 'compressing', progress: 10 });
        const base64Data = await fileToBase64(file);
        if (!base64Data) throw new Error('فشل في معالجة الملف');

        updateTask(id, { status: 'uploading', progress: 20 });
        
        const chunkSize = 700000; // 700KB per chunk
        const totalChunks = Math.ceil(base64Data.length / chunkSize);
        const mediaId = `media_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

        for (let i = 0; i < totalChunks; i++) {
          const chunkData = base64Data.substring(i * chunkSize, (i + 1) * chunkSize);
          await setDoc(doc(db, `mediaChunks/${mediaId}/chunks`, i.toString()), {
            index: i,
            data: chunkData
          });
          updateTask(id, { progress: 20 + ((i + 1) / totalChunks) * 70 });
        }

        updateTask(id, { progress: 95 });

        let thumbnailUrl = null;
        if (mediaType === 'video') {
           thumbnailUrl = await generateVideoThumbnail(file);
        }

        await addDoc(collection(db, 'stories'), {
          userId,
          mediaId: mediaId,
          isChunked: true,
          mediaType,
          thumbnailUrl: thumbnailUrl,
          privacy,
          viewerIds: viewers,
          viewedBy: [],
          createdAt: serverTimestamp(),
          expiresAt: Timestamp.fromDate(new Date(Date.now() + 24 * 60 * 60 * 1000))
        });

        updateTask(id, { status: 'completed', progress: 100 });
        removeTask(id);
      }
    } catch (err: any) {
      console.error('Upload error:', err);
      showAlert('خطأ في الرفع', 'حدث خطأ أثناء رفع الحالة: ' + err.message, 'error');
      updateTask(id, { status: 'error', error: err.message });
      setTimeout(() => removeTask(id), 3000);
    }
  };

  const uploadChatMessage = async (chatId: string, userId: string, file: File, mediaType: 'image' | 'video' | 'audio', isVoiceRecord: boolean = false) => {
    const isVideo = mediaType === 'video';
    const isAudio = mediaType === 'audio';
    const isImage = mediaType === 'image';

    if (isVideo && file.size > 15 * 1024 * 1024) {
      showAlert('حجم الفيديو كبير', 'حجم الفيديو كبير جداً. الحد الأقصى هو 15 ميجابايت.', 'warning');
      return;
    }
    if (isImage && file.size > 10 * 1024 * 1024) {
      showAlert('حجم الصورة كبير', 'حجم الصورة كبير جداً. الحد الأقصى هو 10 ميجابايت.', 'warning');
      return;
    }
    if (isAudio && file.size > 15 * 1024 * 1024) {
      showAlert('حجم الملف كبير', 'حجم الملف الصوتي كبير جداً. الحد الأقصى هو 15 ميجابايت.', 'warning');
      return;
    }

    const id = `chat_${Date.now()}`;
    const previewUrl = isAudio ? '' : URL.createObjectURL(file);
    const newTask: UploadTask = { id, fileName: file.name, progress: 0, status: 'compressing', type: 'chat', mediaType, chatId, previewUrl };
    setActiveUploads(prev => [...prev, newTask]);

    try {
      if (mediaType === 'image') {
        updateTask(id, { progress: 20 });
        const base64Data = await compressImage(file);

        if (!base64Data) throw new Error('فشل في معالجة الصورة');

        if (base64Data.length > 800000) {
          throw new Error('حجم الصورة كبير جداً بعد الضغط. يرجى اختيار صورة أصغر.');
        }

        updateTask(id, { status: 'uploading', progress: 60 });

        await addDoc(collection(db, `chats/${chatId}/messages`), {
          senderId: userId,
          text: '',
          imageUrl: base64Data, // Store base64 directly
          type: mediaType,
          isVoiceRecord,
          fileName: file.name,
          createdAt: serverTimestamp()
        });

        // also update latest message
        await setDoc(doc(db, 'chats', chatId), {
          lastMessage: '📷 صورة',
          lastMessageAt: serverTimestamp()
        }, { merge: true });

        updateTask(id, { status: 'completed', progress: 100 });
        removeTask(id);
      } else {
        // Video and Audio Upload using Firestore Chunks
        updateTask(id, { status: 'compressing', progress: 10 });
        const base64Data = await fileToBase64(file);
        if (!base64Data) throw new Error(`فشل في معالجة ${isAudio ? 'الملف الصوتي' : 'الفيديو'}`);

        updateTask(id, { status: 'uploading', progress: 20 });
        
        const chunkSize = 700000; // 700KB per chunk
        const totalChunks = Math.ceil(base64Data.length / chunkSize);
        const mediaId = `media_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

        for (let i = 0; i < totalChunks; i++) {
          const chunkData = base64Data.substring(i * chunkSize, (i + 1) * chunkSize);
          await setDoc(doc(db, `mediaChunks/${mediaId}/chunks`, i.toString()), {
            index: i,
            data: chunkData
          });
          updateTask(id, { progress: 20 + ((i + 1) / totalChunks) * 70 });
        }

        updateTask(id, { progress: 95 });

        await addDoc(collection(db, `chats/${chatId}/messages`), {
          senderId: userId,
          text: '',
          mediaId: mediaId,
          isChunked: true,
          type: mediaType,
          isVoiceRecord,
          fileName: file.name,
          createdAt: serverTimestamp()
        });

        // also update latest message
        await setDoc(doc(db, 'chats', chatId), {
          lastMessage: isAudio ? '🎤 رسالة صوتية' : '🎥 فيديو',
          lastMessageAt: serverTimestamp()
        }, { merge: true });

        updateTask(id, { status: 'completed', progress: 100 });
        removeTask(id);
      }
    } catch (err: any) {
      console.error('Upload error:', err);
      showAlert('خطأ في الرفع', 'حدث خطأ أثناء رفع الرسالة: ' + err.message, 'error');
      updateTask(id, { status: 'error', error: err.message });
      setTimeout(() => removeTask(id), 3000);
    }
  };

  return (
    <UploadContext.Provider value={{ activeUploads, uploadStory, uploadChatMessage, processImage }}>
      {children}
    </UploadContext.Provider>
  );
}

export function useUpload() {
  const context = useContext(UploadContext);
  if (context === undefined) {
    throw new Error('useUpload must be used within an UploadProvider');
  }
  return context;
}
