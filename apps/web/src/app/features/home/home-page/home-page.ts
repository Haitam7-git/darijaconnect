import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

type UiLanguage = 'fr' | 'ar' | 'darija';

const COPY = {
  fr: {
    home: 'Accueil', features: 'Fonctionnalités', how: 'Comment ça marche', help: 'Aide', ask: 'Poser une question',
    firstTitle: 'Première visite ? Voici comment faire en 3 étapes simples :',
    firstSteps: ['Choisissez votre langue (Français, العربية, Darija)', 'Appuyez sur « Poser une question »', 'Consultez les références et vérifiez les informations sur les portails officiels'],
    close: "J'ai compris, fermer", kicker: "L'administration marocaine, enfin à votre portée.",
    title: 'Vos démarches administratives. Enfin plus simples.',
    subtitle: 'Posez vos questions en darija, en arabe ou en français. DarijaConnect est un prototype conçu pour vous orienter vers des réponses claires et des sources de référence.',
    arabicTag: 'سول بطريقتك، وفهم الإجراءات بسهولة.',
    free: 'Gratuit • Aucune inscription demandée • Répond en darija, arabe ou français',
    preview: 'Aperçu illustratif : les pièces affichées ne sont pas une vérification documentaire.',
    learn: 'Clarté & Fiabilité', learnTitle: 'Conçu pour lever la complexité administrative',
    serviceTitle: 'Procédures fréquentes', serviceSubtitle: 'Services administratifs à explorer',
    multilingual: 'Multilingue par nature', multilingualTitle: 'Écrivez comme vous parlez',
    multilingualDesc: 'DarijaConnect accepte les questions en darija, en caractères arabes ou latins, et en français administratif.',
    howTitle: 'Des réponses guidées par des sources de référence',
    disclaimer: 'Prototype académique indépendant : aucune affiliation à une administration. Les exemples de procédures et de pièces sont illustratifs et ne constituent pas des informations officielles.',
    steps: [
      { title: 'Posez votre question', text: 'Écrivez avec vos propres mots en darija, arabe ou français.' },
      { title: 'Consultation des références', text: 'Le service recherche les sources approuvées actuellement disponibles.' },
      { title: 'Réponse claire, ou abstention', text: 'Les sources sont affichées quand elles existent ; sinon, l’assistant signale ses limites.' },
    ],
    featuresCards: [
      { icon: 'translate', title: 'Comprendre', text: 'Des explications claires et structurées dans votre langue du quotidien.' },
      { icon: 'alt_route', title: 'Être orienté', text: 'Décrire la démarche recherchée et découvrir les références disponibles.' },
      { icon: 'policy', title: 'Vérifier les sources', text: 'Distinguer documents approuvés, portails et informations à confirmer.' },
    ],
    services: [
      { icon: 'description', title: 'Acte de naissance', desc: 'Extrait, copie intégrale, démarches en ligne.', question: 'Comment obtenir un acte de naissance au Maroc ?' },
      { icon: 'flight_takeoff', title: 'Passeport biométrique', desc: 'Première demande et renouvellement.', question: 'Quels documents faut-il pour un passeport biométrique marocain ?' },
      { icon: 'badge', title: 'Carte Nationale (CNIE)', desc: "Renouvellement et changement d'adresse.", question: 'Comment renouveler ma carte nationale ?' },
      { icon: 'account_balance', title: 'Certificats et légalisation', desc: 'Résidence, casier judiciaire, commune.', question: 'Comment obtenir un certificat de résidence ?' },
    ],
    helpTitle: 'Comment utiliser DarijaConnect ?', helpLines: [
      'Choisissez votre langue.', 'Ouvrez le chat et décrivez votre démarche.',
      'Consultez les références, lorsqu’elles sont disponibles. Le prototype ne dépose aucune demande administrative.',
    ],
  },
  ar: {
    home: 'الرئيسية', features: 'المميزات', how: 'كيفاش كيخدم', help: 'مساعدة', ask: 'طرح سؤال',
    firstTitle: 'أول زيارة؟ 3 خطوات بسيطة:',
    firstSteps: ['اختار اللغة', 'اضغط على طرح سؤال', 'تحقق من المصادر الرسمية المتاحة'],
    close: 'فهمت، إغلاق', kicker: 'الإدارة المغربية، أقرب إليك.',
    title: 'الإجراءات الإدارية. ولات أسهل.',
    subtitle: 'سول بالدارجة أو العربية أو الفرنسية. دارجة كونيكت نموذج أولي كيساعدك تفهم المساطر ويتعامل بحذر مع المصادر.',
    arabicTag: 'سول بطريقتك، وفهم الإجراءات بسهولة.',
    free: 'مجاني • بلا تسجيل • بالدارجة والعربية والفرنسية',
    preview: 'هاد المثال توضيحي فقط، ماشي لائحة رسمية للوثائق.',
    learn: 'الوضوح والمصداقية', learnTitle: 'معلومات إدارية بطريقة مفهومة',
    serviceTitle: 'إجراءات متداولة', serviceSubtitle: 'اختار موضوع السؤال',
    multilingual: 'بعدة لغات', multilingualTitle: 'سول بطريقتك',
    multilingualDesc: 'كتقدر تسول بالدارجة بالحروف العربية أو اللاتينية، وبالعربية أو الفرنسية.',
    howTitle: 'الأجوبة حسب المصادر المتوفرة',
    disclaimer: 'مشروع جامعي مستقل، ما تابع حتى لإدارة حكومية. الأمثلة غير توضيحية وماشي إرشادات رسمية.',
    steps: [
      { title: 'طرح سؤالك', text: 'اكتب بطريقتك وباللغة اللي كتفضل.' },
      { title: 'البحث عن المصادر', text: 'الخدمة كتبحث فالمراجع المصادق عليها المتوفرة.' },
      { title: 'جواب أو توضيح النقص', text: 'كتبان المراجع المتوفرة، وإلا ما كافياش المعلومات كيصرح المساعد بذلك.' },
    ],
    featuresCards: [
      { icon: 'translate', title: 'الفهم', text: 'شرح واضح بلغتك اليومية.' },
      { icon: 'alt_route', title: 'التوجيه', text: 'طرح السؤال والاطلاع على المراجع المتوفرة.' },
      { icon: 'policy', title: 'التحقق', text: 'التمييز بين الوثائق الموثوقة والمعلومات التي تحتاج تحققاً.' },
    ],
    services: [
      { icon: 'description', title: 'عقد الازدياد', desc: 'طلب النسخ والإجراءات.', question: 'كيفاش نحصل على عقد الازدياد؟' },
      { icon: 'flight_takeoff', title: 'جواز السفر', desc: 'الطلب والتجديد.', question: 'شنو خاصني باش ندير الباسبور المغربي؟' },
      { icon: 'badge', title: 'البطاقة الوطنية', desc: 'التجديد وتغيير العنوان.', question: 'كيفاش نجدد البطاقة الوطنية؟' },
      { icon: 'account_balance', title: 'الشواهد', desc: 'السكنى وبعض الوثائق الإدارية.', question: 'كيفاش نخرج شهادة السكنى؟' },
    ],
    helpTitle: 'كيفاش تستعمل دارجة كونيكت؟', helpLines: [
      'اختار اللغة.', 'دخل للشات وسول على الإجراء.', 'تحقق من المصادر إلا كانت متوفرة. الموقع ما كيديرش طلبات إدارية.',
    ],
  },
  darija: {
    home: 'الرئيسية', features: 'المميزات', how: 'كيفاش كيخدم', help: 'مساعدة', ask: 'سول دابا',
    firstTitle: 'أول مرة؟ ساهلة فـ3 خطوات:',
    firstSteps: ['اختار لغتك', 'كليكي على سول دابا', 'تأكد من المصادر الموثوقة'],
    close: 'فهمت، سد', kicker: 'الإدارة المغربية، أقرب ليك.',
    title: 'الإجراءات الإدارية. ولات مفهومة.',
    subtitle: 'سول بطريقتك فالدارجة أو العربية أو الفرنسية. هاد الخدمة مشروع تجريبي للتوجيه وفهم المعلومات.',
    arabicTag: 'سول بطريقتك، وفهم الإجراءات بسهولة.',
    free: 'مجاني • بلا حساب • بالدارجة والعربية والفرنسية',
    preview: 'المثال غير توضيحي، ماشي معلومات إدارية مصادق عليها.',
    learn: 'الوضوح والمصادر', learnTitle: 'فهم المساطر بلا تعقيد',
    serviceTitle: 'شنو بغيتي تعرف؟', serviceSubtitle: 'اختار الموضوع',
    multilingual: 'بكل اللغات', multilingualTitle: 'سول كيف ما كتدوي',
    multilingualDesc: 'بالدارجة، بالعربية، بالحروف اللاتينية أو بالفرنسية.',
    howTitle: 'المراجع أولا',
    disclaimer: 'مشروع جامعي مستقل وماشي موقع حكومي. الأمثلة غير للتوضيح.',
    steps: [
      { title: 'سول', text: 'كتب السؤال اللي عندك.' },
      { title: 'البحث', text: 'كنقلبو فالمراجع المتوفرة.' },
      { title: 'جواب أو اعتذار', text: 'إلا ما كاينش دليل كافي كنقولوها ليك.' },
    ],
    featuresCards: [
      { icon: 'translate', title: 'فهم', text: 'شرح مبسط.' },
      { icon: 'alt_route', title: 'توجيه', text: 'عرف شنو تقدر تسول.' },
      { icon: 'policy', title: 'توثيق', text: 'شوف المصادر الموثوقة.' },
    ],
    services: [
      { icon: 'description', title: 'عقد الازدياد', desc: 'طلب الوثائق.', question: 'كيفاش نحصل على عقد الازدياد ديالي؟' },
      { icon: 'flight_takeoff', title: 'الباسبور', desc: 'الطلب والتجديد.', question: 'شنو خاصني باش ندير الباسبور المغربي؟' },
      { icon: 'badge', title: 'البطاقة', desc: 'التجديد.', question: 'كيفاش نجدد البطاقة الوطنية؟' },
      { icon: 'account_balance', title: 'الشواهد', desc: 'شواهد إدارية.', question: 'شنو خاصني لشهادة السكنى؟' },
    ],
    helpTitle: 'كيفاش تخدم بالمساعد؟', helpLines: [
      'ختار اللغة.', 'دخل للشات وكتب سؤالك.', 'شوف المصادر إلا توفرو؛ هادشي ماشي موقع رسمي.',
    ],
  },
} as const;

@Component({
  selector: 'app-home-page',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './home-page.html',
  styleUrl: './home-page.scss',
})
export class HomePage {
  private readonly router = inject(Router);
  readonly language = signal<UiLanguage>('fr');
  readonly guideVisible = signal(true);
  readonly helpOpen = signal(false);

  get t() {
    return COPY[this.language()];
  }
  get direction(): 'ltr' | 'rtl' {
    return this.language() === 'fr' ? 'ltr' : 'rtl';
  }

  setLanguage(language: UiLanguage): void {
    this.language.set(language);
  }

  openChat(question?: string): void {
    void this.router.navigate(['/chat'], {
      queryParams: {
        lang: this.language(),
        ...(question ? { question } : {}),
      },
    });
  }
}
