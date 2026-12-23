import { useLanguage } from '../context/LanguageContext';

export function LanguagePicker() {
  const { language, setLanguage, t } = useLanguage();

  return (
    <label className="language-picker">
      <span>{t('Language')}</span>
      <select
        value={language}
        onChange={event => setLanguage(event.target.value)}
        aria-label={t('Language')}
      >
        <option value="en">English</option>
        <option value="hi">हिन्दी</option>
        <option value="kn">ಕನ್ನಡ</option>
      </select>
    </label>
  );
}
