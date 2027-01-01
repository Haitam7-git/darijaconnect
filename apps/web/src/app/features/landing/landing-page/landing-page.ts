import { Component, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

type LandingLanguage = 'fr' | 'ar' | 'darija';

@Component({
  selector: 'app-landing-page',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './landing-page.html',
})
export class LandingPage {
  readonly language = signal<LandingLanguage>('fr');
  readonly helpOpen = signal(false);
  readonly guideOpen = signal(true);

  private readonly copy = {
    fr: {
      dir: 'ltr', lang: 'fr', navHome: 'Accueil', navFeatures: 'Fonctionnalités', navHow: 'Comment ça marche', langLabel: 'Langue', help: 'Aide',
      promise: "L'administration marocaine, enfin à votre portée.", headline: 'Vos démarches administratives. Enfin plus simples.',
      subtitle: 'Posez vos questions naturellement en darija, en arabe ou en français. DarijaConnect vous guide étape par étape avec des réponses claires et des références consultables.',
      tagline: 'سول بطريقتك، وفهم الإجراءات بسهولة.', primary: 'Poser une question', secondary: 'Comment ça marche ?', reassurance: 'Gratuit · Sans inscription · Darija, arabe et français',
      preview: 'Aperçu de conversation', previewQuestion: 'Quels documents faut-il pour le passeport biométrique ?', previewAnswer: 'DarijaConnect organise les informations et affiche les références renvoyées par le service.', previewSource: 'Références disponibles',
      benefitsEyebrow: 'CLARTÉ & FIABILITÉ', benefitsTitle: 'Conçu pour lever la complexité administrative',
      ben1Title: 'Comprendre', ben1Body: 'Les démarches et les documents sont reformulés dans une langue claire, avec une structure facile à suivre.',
      ben2Title: 'Être orienté', ben2Body: 'Repérez les étapes à effectuer, les pièces à préparer et les points qui dépendent de votre situation.',
      ben3Title: 'Vérifier les sources', ben3Body: 'Consultez les références disponibles et identifiez clairement les informations qui restent à vérifier.',
      langsEyebrow: 'MULTILINGUE PAR NATURE', langsTitle: 'Écrivez comme vous parlez', langsBody: 'DarijaConnect accepte le français administratif, l’arabe et la darija, en caractères arabes ou latins.',
      lang1: 'Darija (alphabet arabe)', lang2: 'Darija (alphabet latin)', lang3: 'Arabe standard', lang4: 'Français & mixte',
      servicesEyebrow: 'PROCÉDURES FRÉQUENTES', servicesTitle: 'Services administratifs couverts', servicesCta: 'Poser une question sur un service',
      service1: 'Acte de naissance', service1Body: 'Extrait, copie intégrale et demande en ligne sur Watiqa.', service2: 'Passeport biométrique', service2Body: 'Première demande, renouvellement et passeport pour enfant.',
      service3: 'Carte Nationale (CNIE)', service3Body: "Renouvellement, perte, changement d'adresse et rendez-vous.", service4: 'Certificats & légalisation', service4Body: 'Certificat de résidence, casier judiciaire et démarches auprès de la moqataa.',
      howEyebrow: 'COMMENT ÇA MARCHE', howTitle: 'Des réponses simples, avec les références à portée de main',
      step1Title: 'Posez votre question', step1Body: 'Écrivez avec vos mots, en darija, en arabe ou en français.', step2Title: 'Consultez la réponse', step2Body: 'Le service recherche les informations disponibles dans le corpus documentaire connecté.', step3Title: 'Vérifiez les références', step3Body: 'Ouvrez les sources proposées et contrôlez les détails importants auprès du portail ou du service compétent.',
      trustEyebrow: 'TRANSPARENCE AVANT TOUT', trustTitle: 'Nous ne devinons pas quand une règle manque de clarté.', trustBody: 'Quand les sources sont insuffisantes ou qu’une vérification locale est nécessaire, DarijaConnect doit le signaler au lieu de présenter une supposition comme un fait.',
      trustCta: 'Essayer l’assistant', footerTagline: "L'administration marocaine, enfin à votre portée.", guideTitle: 'Première visite ? Voici comment commencer :', guide1: 'Choisissez votre langue.', guide2: 'Appuyez sur « Poser une question ».', guide3: 'Lisez la réponse et consultez les sources disponibles.', guideClose: "J'ai compris, fermer", helpTitle: 'Comment utiliser DarijaConnect ?', help1: 'Posez une question sur une démarche administrative.', help2: 'Lisez la réponse et regardez son niveau de fiabilité.', help3: 'Consultez les liens et références affichés à côté.', helpClose: 'Fermer l’aide',
    },
    ar: {
      dir: 'rtl', lang: 'ar', navHome: 'الرئيسية', navFeatures: 'المميزات', navHow: 'كيف يعمل', langLabel: 'اللغة', help: 'مساعدة',
      promise: 'الإدارة المغربية، أقرب إليك.', headline: 'إجراءاتك الإدارية، أخيراً أكثر بساطة ووضوحاً.',
      subtitle: 'اطرح سؤالك بالدارجة المغربية أو العربية أو الفرنسية. يساعدك دارجة كونيكت على فهم الخطوات ويعرض المراجع المتاحة.',
      tagline: 'سول بطريقتك، وفهم الإجراءات بسهولة.', primary: 'اطرح سؤالاً', secondary: 'كيف يعمل؟', reassurance: 'مجاني · بدون تسجيل · الدارجة والعربية والفرنسية',
      preview: 'نموذج محادثة', previewQuestion: 'ما هي الوثائق المطلوبة للحصول على جواز السفر البيومتري؟', previewAnswer: 'ينظم دارجة كونيكت المعلومات ويعرض المراجع التي يوفرها النظام.', previewSource: 'المراجع المتاحة',
      benefitsEyebrow: 'الوضوح والثقة', benefitsTitle: 'مصمم لتبسيط المساطر الإدارية', ben1Title: 'الفهم المبسط', ben1Body: 'شرح واضح للخطوات والوثائق المطلوبة بلغة سهلة.', ben2Title: 'التوجيه', ben2Body: 'تعرف على المراحل والوثائق والنقاط المرتبطة بوضعيتك.', ben3Title: 'التحقق من المصادر', ben3Body: 'اطلع على المراجع المتاحة وتعرف على المعلومات التي تحتاج إلى التحقق.',
      langsEyebrow: 'متعدد اللغات', langsTitle: 'اكتب كما تتحدث', langsBody: 'دارجة كونيكت يقبل الفرنسية الإدارية والعربية والدارجة بالحروف العربية أو اللاتينية.', lang1: 'الدارجة بالحروف العربية', lang2: 'الدارجة بالحروف اللاتينية', lang3: 'العربية الفصحى', lang4: 'الفرنسية والمختلطة',
      servicesEyebrow: 'إجراءات شائعة', servicesTitle: 'الخدمات الإدارية', servicesCta: 'اطرح سؤالاً حول خدمة', service1: 'عقد الازدياد', service1Body: 'موجز ونسخة كاملة والطلب الإلكتروني عبر وثيقة.', service2: 'جواز السفر البيومتري', service2Body: 'طلب أول وتجديد وجواز سفر للأطفال.', service3: 'البطاقة الوطنية (CNIE)', service3Body: 'التجديد والضياع وتغيير العنوان والموعد.', service4: 'الشهادات والمصادقة', service4Body: 'شهادة السكنى والسجل العدلي وإجراءات المقاطعة.',
      howEyebrow: 'كيف يعمل', howTitle: 'أجوبة واضحة مع المراجع', step1Title: 'اطرح سؤالك', step1Body: 'اكتب سؤالك بالدارجة أو العربية أو الفرنسية.', step2Title: 'اقرأ الجواب', step2Body: 'يبحث النظام في المعلومات المتاحة ضمن قاعدة الوثائق المتصلة.', step3Title: 'تحقق من المراجع', step3Body: 'افتح المصادر وتأكد من التفاصيل لدى البوابة أو المصلحة المختصة.',
      trustEyebrow: 'الشفافية أولاً', trustTitle: 'لا نخمن عندما تكون القاعدة غير واضحة.', trustBody: 'عندما لا تكفي المصادر أو يلزم التحقق محلياً، يجب على دارجة كونيكت توضيح ذلك بدل تقديم التخمين كأنه حقيقة.', trustCta: 'جرّب المساعد', footerTagline: 'الإدارة المغربية، أقرب إليك.', guideTitle: 'أول زيارة؟ إليك طريقة البدء:', guide1: 'اختر لغتك.', guide2: 'اضغط على «اطرح سؤالاً».', guide3: 'اقرأ الجواب واطلع على المراجع المتاحة.', guideClose: 'فهمت، إغلاق', helpTitle: 'كيف تستعمل دارجة كونيكت؟', help1: 'اطرح سؤالاً حول إجراء إداري.', help2: 'اقرأ الجواب وانتبه إلى مستوى موثوقيته.', help3: 'راجع الروابط والمراجع المعروضة.', helpClose: 'إغلاق المساعدة',
    },
    darija: {
      dir: 'rtl', lang: 'ar-MA', navHome: 'الرئيسية', navFeatures: 'المميزات', navHow: 'كيفاش كيخدم', langLabel: 'اللغة', help: 'مساعدة',
      promise: 'الإدارة المغربية، أقرب ليك.', headline: 'المساطر الإدارية ديالك، أخيراً ساهلة ومفهومة.',
      subtitle: 'سول بالدارجة، بالعربية ولا بالفرنسية. دارجة كونيكت كيساعدك تفهم المراحل وكيعرض ليك المراجع المتوفرة.',
      tagline: 'سول بطريقتك، وفهم الإجراءات بسهولة.', primary: 'سول دابا', secondary: 'كيفاش كيخدم؟', reassurance: 'فابور · بلا تسجيل · بالدارجة والعربية والفرنسية',
      preview: 'مثال ديال محادثة', previewQuestion: 'شنو خاصني باش ندير الباسبور المغربي؟', previewAnswer: 'دارجة كونيكت كيرتب المعلومات وكيعرض المراجع اللي رجع بها النظام.', previewSource: 'المراجع المتوفرة',
      benefitsEyebrow: 'الوضوح والثقة', benefitsTitle: 'مصاوب باش يسهل عليك المساطر الإدارية', ben1Title: 'تفهم بلا صعوبة', ben1Body: 'شرح واضح للخطوات والوراق بلغة بسيطة.', ben2Title: 'تعرف فين تمشي', ben2Body: 'تعرف المراحل والوثائق والنقط اللي كتعلق بالوضعية ديالك.', ben3Title: 'تتأكد من المصادر', ben3Body: 'شوف المراجع المتوفرة وعرف شنو خاصو يتأكد محلياً.',
      langsEyebrow: 'كيهضر بلغتك', langsTitle: 'كتب كيف ما كتهضر', langsBody: 'دارجة كونيكت كيفهم الفرنسية الإدارية والعربية والدارجة بالحروف العربية ولا اللاتينية.', lang1: 'الدارجة بالحروف العربية', lang2: 'الدارجة بالحروف اللاتينية', lang3: 'العربية الفصحى', lang4: 'الفرنسية والخليط',
      servicesEyebrow: 'المساطر الشائعة', servicesTitle: 'الخدمات الإدارية', servicesCta: 'سول على شي خدمة', service1: 'عقد الازدياد', service1Body: 'نسخة موجزة ولا كاملة والطلب أونلاين فوثيقة.', service2: 'الباسبور البيومتري', service2Body: 'أول طلب، التجديد ولا باسبور الدراري.', service3: 'لاكارط ناسيونال (CNIE)', service3Body: 'التجديد، الضياع، تبدال العنوان والموعد.', service4: 'الشواهد والمصادقة', service4Body: 'شهادة السكنى والسجل العدلي وإجراءات المقاطعة.',
      howEyebrow: 'كيفاش كيخدم', howTitle: 'أجوبة واضحة ومعاها المراجع', step1Title: 'سول سؤالك', step1Body: 'كتب سؤالك بالدارجة ولا العربية ولا الفرنسية.', step2Title: 'قرا الجواب', step2Body: 'النظام كيقلب فالمعلومات المتوفرة فالوثائق المتصلة.', step3Title: 'تأكد من المراجع', step3Body: 'حل المصادر وتأكد من التفاصيل عند البوابة ولا المصلحة المختصة.',
      trustEyebrow: 'الشفافية قبل كلشي', trustTitle: 'ما كنخمّنشو إلا ما كانتش القاعدة واضحة.', trustBody: 'إلى ما كفاوش المصادر ولا خاص التأكد محلياً، دارجة كونيكت خاصو يقولها ليك بصراحة وما يقدمش التخمين بحال إلى كان حقيقة.', trustCta: 'جرّب المساعد', footerTagline: 'الإدارة المغربية، أقرب ليك.', guideTitle: 'أول مرة؟ ها كيفاش تبدا:', guide1: 'ختار اللغة ديالك.', guide2: 'ضغط على «سول دابا».', guide3: 'قرا الجواب وشوف المراجع المتوفرة.', guideClose: 'فهمت، سد', helpTitle: 'كيفاش تستعمل دارجة كونيكت؟', help1: 'سول على شي مسطرة إدارية.', help2: 'قرا الجواب ورد البال لمستوى الموثوقية ديالو.', help3: 'راجع الروابط والمراجع اللي باينين.', helpClose: 'سد المساعدة',
    },
  };

  get t() {
    return this.copy[this.language()];
  }

  setLanguage(language: LandingLanguage): void {
    this.language.set(language);
  }

  toggleHelp(): void {
    this.helpOpen.update((open) => !open);
  }

  openAssistant(): { lang: LandingLanguage } {
    return { lang: this.language() };
  }
}
