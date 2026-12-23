import { createContext, useContext, useState } from 'react';
import { translations } from '../i18n/translations';

const LANG_KEY = 'cueueCareLanguage';
const SUPPORTED_LANGUAGES = ['en', 'hi', 'kn'];

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(() => {
    const saved = localStorage.getItem(LANG_KEY);
    return SUPPORTED_LANGUAGES.includes(saved) ? saved : 'en';
  });

  function setLanguage(value) {
    const next = SUPPORTED_LANGUAGES.includes(value) ? value : 'en';
    setLanguageState(next);
    localStorage.setItem(LANG_KEY, next);
  }

  function t(text) {
    return translations[language]?.[text] || text;
  }

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
}
