import React, { createContext, useContext, useState, useEffect } from 'react';
import { auth, db } from './firebase';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';

export type Theme = 'emerald' | 'rose' | 'violet' | 'blue' | 'amber' | 'indigo' | 'cyan' | 'teal' | 'fuchsia' | 'slate' | 'light' | 'dark' | 'neumorphic-light' | 'neumorphic-dark' | 'whatsapp-aero' | 'gb-whatsapp' | 'whatsapp-delta-dark' | 'whatsapp-delta-light' | 'custom-delta' | 'delta-ultra';
export type FontSetting = 'default' | 'cairo' | 'tajawal' | 'almarai' | 'readex' | 'ibm-plex';

export type HomeStyle = 'default' | 'delta-old' | 'delta-new' | 'delta-ultra';
export type HeaderStyle = 'default' | 'ios' | 'floating' | 'rounded' | 'minimal';
export type ChatHeaderStyle = 'default' | 'ios' | 'floating' | 'rounded' | 'minimal';
export type BubbleStyle = 'default' | 'ios' | '3d' | 'rounded';
export type InputStyle = 'default' | 'ios' | 'bubble';
export type StoryStyle = 'whatsapp' | 'instagram' | 'cards' | 'circular';
export type StoryCardStyle = 'default' | 'rounded' | 'glass' | 'floating';
export type TickStyle = 'default' | 'ios' | 'hearts' | 'stars' | 'shields' | 'traffic' | 'pacman' | 'alien';

export interface UIPreferences {
  homeStyle: HomeStyle;
  headerStyle: HeaderStyle;
  chatHeaderStyle: ChatHeaderStyle;
  bubbleStyle: BubbleStyle;
  inputStyle: InputStyle;
  storyStyle: StoryStyle;
  storyCardStyle: StoryCardStyle;
  tickStyle: TickStyle;
}

const defaultUIPreferences: UIPreferences = {
  homeStyle: 'default',
  headerStyle: 'default',
  chatHeaderStyle: 'default',
  bubbleStyle: 'default',
  inputStyle: 'default',
  storyStyle: 'whatsapp',
  storyCardStyle: 'default',
  tickStyle: 'default'
};

interface ThemeContextType {
  theme: Theme;
  font: FontSetting;
  uiPrefs: UIPreferences;
  setTheme: (theme: Theme, customColors?: Record<string, string>) => void;
  setFont: (font: FontSetting) => void;
  setUIPrefs: (prefs: Partial<UIPreferences>) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(() => {
    try {
      const saved = localStorage.getItem('jojo-theme');
      return (saved as Theme) || 'dark';
    } catch (e) {
      return 'dark';
    }
  });

  const [font, setFontState] = useState<FontSetting>(() => {
    try {
      const saved = localStorage.getItem('jojo-font');
      return (saved as FontSetting) || 'default';
    } catch (e) {
      return 'default';
    }
  });

  const [uiPrefs, setUiPrefsState] = useState<UIPreferences>(() => {
    try {
      const saved = localStorage.getItem('jojo-uiprefs');
      if (saved) {
        return { ...defaultUIPreferences, ...JSON.parse(saved) } as UIPreferences;
      }
      return defaultUIPreferences;
    } catch (e) {
      return defaultUIPreferences;
    }
  });

  const [user, setUser] = useState<any>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
    });
    return () => unsubscribe();
  }, [theme]);

  // Inject CSS variables dynamically into the root element for the custom theme
  const applyCustomColors = (colors: Record<string, string>) => {
    const root = document.documentElement;
    // We map Delta XML keys to our app's Tailwind variables
    // You can customize this mapping based on common delta keys
    
    // Backgrounds
    if (colors['ModConBackColor']) root.style.setProperty('--bg-primary', colors['ModConBackColor']);
    if (colors['ModChatEntry']) root.style.setProperty('--bg-secondary', colors['ModChatEntry']);
    if (colors['ModConPickColor']) root.style.setProperty('--bg-tertiary', colors['ModConPickColor']);
    
    // Actions/Brand
    if (colors['ModChaSendBKColor']) {
        root.style.setProperty('--brand-400', colors['ModChaSendBKColor']);
        root.style.setProperty('--brand-500', colors['ModChaSendBKColor']);
    }
    
    // Text
    if (colors['HomeBarText']) root.style.setProperty('--text-primary', colors['HomeBarText']);
    if (colors['ModChatColor']) root.style.setProperty('--text-secondary', colors['ModChatColor']);
  };

  useEffect(() => {
    // Handle Font
    document.body.classList.remove(
      'font-cairo', 'font-tajawal', 'font-almarai', 'font-readex', 'font-ibm-plex'
    );
    if (font !== 'default') {
      document.body.classList.add(`font-${font}`);
    }
    
    try {
      localStorage.setItem('jojo-font', font);
    } catch(e) {}
    
    // Custom theme loading safely over localstorage
    if (theme === 'custom-delta') {
       try {
         const localColors = localStorage.getItem('jojo-custom-colors');
         if (localColors) {
            applyCustomColors(JSON.parse(localColors));
         }
       } catch(e) {}
    }
    // Remove old theme classes
    document.body.classList.remove(
      'theme-emerald', 'theme-rose', 'theme-violet', 'theme-blue', 'theme-amber',
      'theme-indigo', 'theme-cyan', 'theme-teal', 'theme-fuchsia', 'theme-slate',
      'theme-light', 'theme-dark', 'theme-neumorphic-light', 'theme-neumorphic-dark',
      'theme-whatsapp-aero', 'theme-gb-whatsapp', 'theme-whatsapp-delta-dark', 'theme-whatsapp-delta-light', 'theme-custom-delta'
    );
    
    // Clear inline styles if we switch away from custom-delta
    if (theme !== 'custom-delta') {
      document.documentElement.style.removeProperty('--bg-primary');
      document.documentElement.style.removeProperty('--bg-secondary');
      document.documentElement.style.removeProperty('--bg-tertiary');
      document.documentElement.style.removeProperty('--brand-400');
      document.documentElement.style.removeProperty('--brand-500');
      document.documentElement.style.removeProperty('--text-primary');
      document.documentElement.style.removeProperty('--text-secondary');
    }
    
    // Add new theme class if not default
    if (theme !== 'emerald') {
      document.body.classList.add(`theme-${theme}`);
    }
    
    try {
      localStorage.setItem('jojo-theme', theme);
    } catch (e) {
      // Ignored
    }
  }, [theme, font]);

  const setTheme = React.useCallback((newTheme: Theme, customColors?: Record<string, string>) => {
    setThemeState(newTheme);
    if (newTheme === 'custom-delta' && customColors) {
      applyCustomColors(customColors);
    }
  }, []);

  const setFont = React.useCallback((newFont: FontSetting) => {
    setFontState(newFont);
  }, []);

  const setUIPrefs = React.useCallback((prefs: Partial<UIPreferences>) => {
    setUiPrefsState(prev => {
      const newPrefs = { ...prev, ...prefs };
      try {
        localStorage.setItem('jojo-uiprefs', JSON.stringify(newPrefs));
      } catch (e) {}
      return newPrefs;
    });
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, font, uiPrefs, setTheme, setFont, setUIPrefs }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
