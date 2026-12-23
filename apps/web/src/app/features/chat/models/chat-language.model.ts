export type ChatLanguage = 'fr' | 'ar';

export interface ChatTranslations {
  title: string;
  subtitle: string;
  welcome: string;
  placeholder: string;
  send: string;
  loading: string;
  error: string;
  sources: string;

  // Response status translations
  answered: string;
  clarificationNeeded: string;
  insufficientSources: string;
}

export const CHAT_TRANSLATIONS: Record<ChatLanguage, ChatTranslations> = {
  fr: {
    title: 'DarijaConnect',
    subtitle: "Assistant d'orientation administrative",
    welcome: 'Bonjour ! Je suis DarijaConnect. Comment puis-je vous aider ?',
    placeholder: 'Posez votre question...',
    send: 'Envoyer',
    loading: 'DarijaConnect prépare une réponse...',
    error: 'Une erreur est survenue. Veuillez réessayer.',
    sources: 'Sources :',

    answered: 'Réponse disponible',
    clarificationNeeded: 'Précisions nécessaires',
    insufficientSources: 'Sources fiables insuffisantes',
  },

  ar: {
    title: 'DarijaConnect',
    subtitle: 'مساعد للإرشاد الإداري',
    welcome: 'السلام عليكم! أنا DarijaConnect. كيفاش نقدر نعاونك؟',
    placeholder: 'كتب السؤال ديالك...',
    send: 'إرسال',
    loading: 'DarijaConnect كيوجد الجواب...',
    error: 'وقع مشكل. عاود حاول من فضلك.',
    sources: 'المصادر:',

    answered: 'الجواب متوفر',
    clarificationNeeded: 'نحتاج إلى توضيحات إضافية',
    insufficientSources: 'المصادر الموثوقة غير كافية',
  },
};
