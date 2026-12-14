const motherTongues = {
  "as": "Assamese",
  "bn": "Bengali",
  "brx": "Bodo",
  "doi": "Dogri",
  "en": "English",
  "gu": "Gujarati",
  "hi": "Hindi",
  "kn": "Kannada",
  "ks": "Kashmiri",
  "kok": "Konkani",
  "mai": "Maithili",
  "ml": "Malayalam",
  "mni": "Manipuri",
  "mr": "Marathi",
  "ne": "Nepali",
  "or": "Odia",
  "pa": "Punjabi",
  "sa": "Sanskrit",
  "sat": "Santali",
  "sd": "Sindhi",
  "ta": "Tamil",
  "te": "Telugu",
  "ur": "Urdu",
  "other": "Other"
};

const kinshipTerms = {
  "bn": [
    "বাবা",
    "মা",
    "ভাই",
    "বোন",
    "স্বামী",
    "স্ত্রী",
    "ছেলে",
    "মেয়ে",
    "ঠাকুমা",
    "দিদিমা"
  ],
  "gu": [
    "પિતા",
    "માતા",
    "ભાઈ",
    "બહેન",
    "પતિ",
    "પત્ની",
    "દીકરો",
    "દીકરી",
    "દાદી",
    "નાની"
  ],
  "hi": [
    "पिता",
    "माँ",
    "भाई",
    "बहन",
    "पति",
    "पत्नी",
    "बेटा",
    "बेटी",
    "दादी",
    "नानी"
  ],
  "kn": [
    "ಅಪ್ಪ",
    "ಅಮ್ಮ",
    "ಸಹೋದರ",
    "ಸಹೋದರಿ",
    "ಗಂಡ",
    "ಹೆಂಡತಿ",
    "ಮಗ",
    "ಮಗಳು",
    "ಅಜ್ಜಿ",
    "ಅಜ್ಜಿ"
  ],
  "ml": [
    "അച്ഛൻ",
    "അമ്മ",
    "സഹോദരൻ",
    "സഹോദരി",
    "ഭർത്താവ്",
    "ഭാര്യ",
    "മകൻ",
    "മകൾ",
    "മുത്തശ്ശി",
    "മുത്തശ്ശി"
  ],
  "mr": [
    "वडील",
    "आई",
    "भाऊ",
    "बहीण",
    "पती",
    "पत्नी",
    "मुलगा",
    "मुलगी",
    "आजी",
    "आजी"
  ],
  "or": [
    "ବାପା",
    "ମାଆ",
    "ଭାଇ",
    "ଭଉଣୀ",
    "ସ୍ୱାମୀ",
    "ସ୍ତ୍ରୀ",
    "ପୁଅ",
    "ଝିଅ",
    "ଜେଜେମା",
    "ଆଈ"
  ],
  "pa": [
    "ਪਿਤਾ",
    "ਮਾਂ",
    "ਭਰਾ",
    "ਭੈਣ",
    "ਪਤੀ",
    "ਪਤਨੀ",
    "ਪੁੱਤਰ",
    "ਧੀ",
    "ਦਾਦੀ",
    "ਨਾਨੀ"
  ],
  "ta": [
    "அப்பா",
    "அம்மா",
    "சகோதரன்",
    "சகோதரி",
    "கணவன்",
    "மனைவி",
    "மகன்",
    "மகள்",
    "பாட்டி",
    "பாட்டி"
  ],
  "te": [
    "నాన్న",
    "అమ్మ",
    "సోదరుడు",
    "సోదరి",
    "భర్త",
    "భార్య",
    "కొడుకు",
    "కూతురు",
    "నాన్నమ్మ",
    "అమ్మమ్మ"
  ],
  "ur": [
    "والد",
    "والدہ",
    "بھائی",
    "بہن",
    "شوہر",
    "بیوی",
    "بیٹا",
    "بیٹی",
    "دادی",
    "نانی"
  ],
  "as": ["দেউতা", "মা", "ভাই", "ভনী", "স্বামী", "পত্নী", "পুত্ৰ", "জীয়ৰী"],
  "ne": ["बुबा", "आमा", "भाइ", "बहिनी", "श्रीमान्", "श्रीमती", "छोरा", "छोरी"],
  "sa": ["पिता", "माता", "भ्राता", "भगिनी", "पतिः", "पत्नी", "पुत्रः", "पुत्री"]
};

Map<int, String> localizeFamilyLabels(
    String language, Map<int, String> english, Map<int, String> evidence) {
  final terms = kinshipTerms[language];
  if (terms == null) return english;
  const direct = [
    'Father',
    'Mother',
    'Brother',
    'Sister',
    'Husband',
    'Wife',
    'Son',
    'Daughter'
  ];
  return english.map((id, label) {
    final specific = evidence[id];
    final index = specific == 'Nannamma' && terms.length > 8
        ? 8
        : specific == 'Ammamma' && terms.length > 9
            ? 9
            : direct.indexWhere(
                (term) => term.toLowerCase() == label.toLowerCase());
    if (index >= 8) return MapEntry(id, terms[index]);
    const telugu = {
      'Nanna': 'నాన్న',
      'Amma': 'అమ్మ',
      'Attamma': 'అత్తమ్మ',
      'Mamaiah': 'మామయ్య',
      'Pedda Nanna': 'పెద్ద నాన్న',
      'Chinna Nanna': 'చిన్న నాన్న',
    };
    if (language == 'te' && telugu.containsKey(specific)) {
      return MapEntry(id, telugu[specific]!);
    }
    return MapEntry(id, index < 0 ? label : terms[index]);
  });
}
