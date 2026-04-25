import React, { useState, useRef, useEffect } from "react";
import { Play, Pause, Mic } from "lucide-react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface CustomAudioPlayerProps {
  src?: string;
  className?: string;
  autoPlay?: boolean;
  isMe?: boolean;
  avatarUrl?: string;
  hideAvatar?: boolean;
}

export default function CustomAudioPlayer({
  src,
  className,
  autoPlay,
  isMe = false,
  avatarUrl,
  hideAvatar = false,
}: CustomAudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isPlaying, setIsPlaying] = useState(autoPlay || false);
  const [progress, setProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState("0:00");
  const [duration, setDuration] = useState("0:00");
  const [playCount, setPlayCount] = useState(0);
  const [inView, setInView] = useState(false);

  const waveformHeights = [
    25, 45, 30, 60, 85, 55, 40, 75, 95, 60, 45, 35, 50, 80, 40, 25, 40, 30, 65, 85, 50, 40, 75, 90, 60, 40, 35, 55, 75, 40
  ];

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px" }
    );
    if (containerRef.current) observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let interval: any;
    if (isPlaying) {
      interval = setInterval(() => {
        setPlayCount(c => c + 1);
      }, 150);
    }
    return () => clearInterval(interval);
  }, [isPlaying]);

  useEffect(() => {
    if (autoPlay && inView && audioRef.current) {
      audioRef.current.play().catch(() => setIsPlaying(false));
    }
  }, [autoPlay, src, inView]);

  const togglePlay = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
      } else {
        audioRef.current.play();
      }
      setIsPlaying(!isPlaying);
    }
  };

  const formatTime = (time: number) => {
    if (isNaN(time) || !isFinite(time)) return "0:00";
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    return `${minutes}:${seconds.toString().padStart(2, "0")}`;
  };

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      const current = audioRef.current.currentTime;
      const dur = audioRef.current.duration;
      if (!isNaN(dur) && isFinite(dur)) {
        setProgress((current / dur) * 100);
        setCurrentTime(formatTime(current));
        setDuration(formatTime(dur));
      }
    }
  };

  const handleLoadedMetadata = () => {
    if (audioRef.current) {
      const dur = audioRef.current.duration;
      if (!isNaN(dur) && isFinite(dur)) {
        setDuration(formatTime(dur));
      }
    }
  };

  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (audioRef.current) {
      const rect = e.currentTarget.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const percentage = Math.max(0, Math.min(100, (x / rect.width) * 100));
      audioRef.current.currentTime = (percentage / 100) * audioRef.current.duration;
      setProgress(percentage);
    }
  };

  const finalAvatarUrl = avatarUrl || (isMe 
    ? "https://api.dicebear.com/7.x/notionists/svg?seed=Me&backgroundColor=c0aede"
    : "https://api.dicebear.com/7.x/notionists/svg?seed=Other&backgroundColor=d1d5db");

  return (
    <div
      ref={containerRef}
      className={cn(
        "flex w-full min-w-[160px] max-w-[200px] flex-col gap-1 p-1",
        className
      )}
      dir="ltr"
    >
      {inView && (
        <audio
          ref={audioRef}
          src={src || undefined}
          preload="metadata"
          onTimeUpdate={handleTimeUpdate}
          onLoadedMetadata={handleLoadedMetadata}
          onEnded={() => setIsPlaying(false)}
        />
      )}

      <div className="flex items-center gap-2 relative z-10 w-full" dir="rtl">
        {!hideAvatar && (
          <div className="relative flex-shrink-0">
            <img 
              src={finalAvatarUrl} 
              alt="Avatar" 
              className="w-8 h-8 rounded-full object-cover shadow-sm bg-white"
              referrerPolicy="no-referrer"
              loading="lazy"
            />
            <div className="absolute -bottom-0.5 -left-0.5 bg-[var(--bg-primary)] rounded-full p-[3px]">
              <Mic className={cn("w-2.5 h-2.5", isMe ? "text-[var(--color-brand-500)]" : "text-gray-400")} fill="currentColor" />
            </div>
          </div>
        )}

        <button
          onClick={togglePlay}
          className={cn(
            "w-8 h-8 min-w-[32px] rounded-full flex items-center justify-center transition-transform hover:scale-105 active:scale-95 shadow-sm",
            isMe ? "bg-white text-[var(--color-brand-600)]" : "bg-[var(--color-brand-500)] text-white"
          )}
        >
          {isPlaying ? (
            <Pause className="w-3.5 h-3.5 fill-current" />
          ) : (
            <Play className="w-3.5 h-3.5 ml-0.5 fill-current" />
          )}
        </button>

        <div className="flex flex-col flex-1 justify-center min-w-0 pr-1">
          <div 
            className="w-full h-6 flex items-center justify-between cursor-pointer group/progress relative overflow-visible"
            onClick={handleProgressClick}
            dir="ltr"
          >
            <div className="flex items-center gap-[1.5px] w-full h-full">
              {waveformHeights.map((baseHeight, i) => {
                const isPlayed = (i / waveformHeights.length) * 100 <= progress;
                const dynamicHeight = (isPlaying && isPlayed) 
                  ? Math.min(100, Math.max(20, baseHeight + (Math.sin(playCount + i) * 15))) 
                  : baseHeight;

                return (
                  <div
                    key={i}
                    className={cn(
                      "flex-1 rounded-full transition-all duration-300 ease-in-out",
                      isPlayed 
                        ? (isMe ? "bg-white shadow-[0_0_2px_rgba(255,255,255,0.4)]" : "bg-[var(--color-brand-500)] shadow-[0_0_2px_rgba(var(--color-brand-500),0.4)]")
                        : (isMe ? "bg-white/40" : "bg-gray-300 dark:bg-gray-600")
                    )}
                    style={{ height: `${dynamicHeight}%` }}
                  />
                );
              })}
            </div>

            <div
              className={cn(
                "absolute top-1/2 -translate-y-1/2 w-3 h-3 border-[1.5px] rounded-full shadow-md z-20 pointer-events-none transition-transform scale-0 group-hover/progress:scale-100",
                isMe ? "bg-white border-[var(--color-brand-500)]" : "bg-[var(--color-brand-500)] border-white"
              )}
              style={{ left: `max(0px, calc(${progress}% - 6px))` }}
            />
          </div>

          <div className="flex items-center justify-between mt-0.5" dir="ltr">
            <span className={cn("text-[10px] sm:text-[11px] tracking-wider font-bold", isMe ? "text-white drop-shadow-md" : "text-gray-800 dark:text-gray-100 font-bold")}>
              {progress > 0 ? currentTime : duration}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

