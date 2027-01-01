export type ChatLanguage = 'fr' | 'ar' | 'darija';

export interface ChatTranslations {
  title: string;
  subtitle: string;
  welcome: string;
  placeholder: string;
  send: string;
  loading: string;
  error: string;
  sources: string;
  answered: string;
  clarificationNeeded: string;
  insufficientSources: string;
  newConversation: string;
  examples: string;
  categories: string;
  help: string;
  guideTitle: string;
  guideText: string;
  guideClose: string;
  emptyTitle: string;
  emptyText: string;
  sourcePanelTitle: string;
  sourcePanelEmpty: string;
  sourcePanelNote: string;
  sourceCount: string;
  inputHint: string;
  exampleBirth: string;
  examplePassport: string;
  examplePlace: string;
  exampleCnie: string;
  exampleBirthTitle: string;
  examplePassportTitle: string;
  examplePlaceTitle: string;
  exampleCnieTitle: string;
  categoryCivil: string;
  categoryTravel: string;
  categoryIdentity: string;
  promptLabel: string;
  youLabel: string;
  sourceKicker: string;
  openSource: string;
  reopenGuide: string;
  closeLabel: string;
}

export const CHAT_TRANSLATIONS: Record<ChatLanguage, ChatTranslations> = {
  fr: {
    title: 'DarijaConnect',
    subtitle: "Assistant d'orientation administrative",
    welcome: 'Bonjour ! Je suis DarijaConnect. Comment puis-je vous aider ?',
    placeholder: 'Ex : Quels papiers faut-il pour renouveler ma carte nationale ?',
    send: 'Envoyer',
    loading: 'DarijaConnect prépare une réponse...',
    error: 'Une erreur est survenue. Veuillez réessayer.',
    sources: 'Sources :',
    answered: 'Réponse disponible',
    clarificationNeeded: 'Précisions nécessaires',
    insufficientSources: 'Sources fiables insuffisantes',
    newConversation: 'Nouvelle conversation',
    examples: 'Exemples',
    categories: 'Catégories',
    help: 'Aide',
    guideTitle: 'Première visite ? Comment ça marche en 3 étapes :',
    guideText: 'Écrivez votre question en bas · Appuyez sur « Envoyer » · Consultez les sources affichées à droite.',
    guideClose: "J'ai compris, fermer",
    emptyTitle: 'Salam ! مرحبا بك',
    emptyText: 'Posez votre question avec vos propres mots, ou choisissez un exemple pour commencer.',
    sourcePanelTitle: 'Sources disponibles',
    sourcePanelEmpty: 'Les références renvoyées par le service apparaîtront ici après votre question.',
    sourcePanelNote: 'Les liens affichés sont ceux renvoyés par l’API. Vérifiez les détails auprès du portail ou du service compétent.',
    sourceCount: 'sources',
    inputHint: 'Darija, arabe ou français acceptés',
    exampleBirth: 'Comment obtenir mon acte de naissance ?',
    examplePassport: 'Quels documents faut-il pour un passeport biométrique ?',
    examplePlace: 'Où effectuer une démarche administrative ?',
    exampleCnie: "Comment renouveler ma carte nationale d'identité ?",
    exampleBirthTitle: 'Acte de naissance',
    examplePassportTitle: 'Passeport biométrique',
    examplePlaceTitle: 'Lieu de dépôt',
    exampleCnieTitle: 'Carte nationale (CNIE)',
    categoryCivil: 'État civil',
    categoryTravel: 'Voyage',
    categoryIdentity: 'Identité',
    promptLabel: 'Écrivez votre question avec vos propres mots :',
    youLabel: 'Vous',
    sourceKicker: 'Référence disponible',
    openSource: 'Ouvrir la référence',
    reopenGuide: 'Revoir le guide',
    closeLabel: 'Fermer',
  },
  ar: {
    title: 'DarijaConnect',
    subtitle: 'المساعد الإداري',
    welcome: 'السلام عليكم، مرحبا بك! كيفاش نقدر نعاونك؟',
    placeholder: 'مثال: شنو الوثائق المطلوبة لتجديد البطاقة الوطنية؟',
    send: 'إرسال',
    loading: 'دارجة كونيكت كيوجد الجواب...',
    error: 'وقع مشكل. عاود حاول من فضلك.',
    sources: 'المصادر:',
    answered: 'الجواب متوفر',
    clarificationNeeded: 'نحتاج إلى توضيحات إضافية',
    insufficientSources: 'المصادر الموثوقة غير كافية',
    newConversation: 'محادثة جديدة',
    examples: 'أمثلة توضيحية',
    categories: 'التصنيفات',
    help: 'مساعدة',
    guideTitle: 'أول زيارة؟ ثلاث خطوات بسيطة:',
    guideText: 'اكتب سؤالك في الأسفل · اضغط على «إرسال» · راجع المصادر المعروضة على اليسار.',
    guideClose: 'فهمت، إغلاق',
    emptyTitle: 'السلام عليكم، مرحبا بك',
    emptyText: 'اكتب سؤالك بطريقتك أو اختر مثالاً للبدء.',
    sourcePanelTitle: 'المصادر المتاحة',
    sourcePanelEmpty: 'ستظهر هنا المراجع التي يعرضها النظام بعد طرح سؤالك.',
    sourcePanelNote: 'الروابط المعروضة هي التي أرجعتها واجهة API. تحقق من التفاصيل لدى البوابة أو المصلحة المختصة.',
    sourceCount: 'مصادر',
    inputHint: 'يمكنك الكتابة بالدارجة أو العربية أو الفرنسية',
    exampleBirth: 'كيفاش نحصل على عقد الازدياد ديالي؟',
    examplePassport: 'شنو خاصني باش ندير الباسبور المغربي؟',
    examplePlace: 'فين خاصني نمشي باش نقضي الغرض الإداري؟',
    exampleCnie: 'كيفاش نجدد البطاقة الوطنية للتعريف؟',
    exampleBirthTitle: 'عقد الازدياد',
    examplePassportTitle: 'جواز السفر البيومتري',
    examplePlaceTitle: 'مكان إيداع الطلب',
    exampleCnieTitle: 'البطاقة الوطنية (CNIE)',
    categoryCivil: 'الحالة المدنية',
    categoryTravel: 'السفر',
    categoryIdentity: 'الهوية',
    promptLabel: 'اكتب سؤالك بطريقتك:',
    youLabel: 'أنت',
    sourceKicker: 'مرجع متاح',
    openSource: 'فتح المرجع',
    reopenGuide: 'إعادة عرض الدليل',
    closeLabel: 'إغلاق',
  },
  darija: {
    title: 'DarijaConnect',
    subtitle: 'المساعد الإداري',
    welcome: 'سلام! مرحبا بيك، كيفاش نقدر نعاونك؟',
    placeholder: 'مثال: شنو الوراق اللي خاصني باش نجدد لاكارط؟',
    send: 'صيفط',
    loading: 'دارجة كونيكت كيوجد الجواب...',
    error: 'وقع مشكل. عاود حاول من فضلك.',
    sources: 'المصادر:',
    answered: 'الجواب متوفر',
    clarificationNeeded: 'خاصنا توضيحات كثر',
    insufficientSources: 'المصادر الموثوقة ما كافياش',
    newConversation: 'محادثة جديدة',
    examples: 'أمثلة',
    categories: 'التصنيفات',
    help: 'مساعدة',
    guideTitle: 'أول مرة؟ ها الطريقة فـ 3 خطوات:',
    guideText: 'كتب سؤالك لتحت · ضغط على «صيفط» · شوف المصادر اللي باينين على اليسار.',
    guideClose: 'فهمت، سد',
    emptyTitle: 'سلام! مرحبا بيك',
    emptyText: 'سول بكلماتك ولا اختار شي مثال باش تبدا.',
    sourcePanelTitle: 'المصادر المتوفرة',
    sourcePanelEmpty: 'المراجع اللي رجع بها النظام غادي يبانوا هنا من بعد السؤال.',
    sourcePanelNote: 'الروابط المعروضة هي اللي رجعات بها API. تأكد من التفاصيل عند البوابة ولا المصلحة المختصة.',
    sourceCount: 'مصادر',
    inputHint: 'تقدر تكتب بالدارجة ولا العربية ولا الفرنسية',
    exampleBirth: 'كيفاش نحصل على عقد الازدياد ديالي؟',
    examplePassport: 'شنو خاصني باش ندير الباسبور المغربي؟',
    examplePlace: 'فين خاصني نمشي باش نقضي الغرض الإداري؟',
    exampleCnie: 'كيفاش نجدد لاكارط ناسيونال؟',
    exampleBirthTitle: 'عقد الازدياد',
    examplePassportTitle: 'الباسبور البيومتري',
    examplePlaceTitle: 'فين تدفع الطلب',
    exampleCnieTitle: 'لاكارط ناسيونال (CNIE)',
    categoryCivil: 'الحالة المدنية',
    categoryTravel: 'السفر',
    categoryIdentity: 'الهوية',
    promptLabel: 'كتب سؤالك بطريقتك:',
    youLabel: 'نتا',
    sourceKicker: 'مرجع متوفر',
    openSource: 'حل المرجع',
    reopenGuide: 'عاود شوف الدليل',
    closeLabel: 'سد',
  },
};
