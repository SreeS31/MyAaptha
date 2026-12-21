enum VoiceLanguage {
  english('en-IN', 'English'),
  telugu('te-IN', 'తెలుగు'),
  hindi('hi-IN', 'हिन्दी');

  const VoiceLanguage(this.locale, this.label);
  final String locale;
  final String label;

  String pick(String en, String te, String hi) => [en, te, hi][index];

  static const phrases = <String, (String, String)>{
    'find a person': ('వ్యక్తిని వెతుకు', 'व्यक्ति खोजो'),
    'search memories': ('జ్ఞాపకాలు వెతుకు', 'यादें खोजो'),
    'add a relation': ('బంధువును జోడించు', 'रिश्तेदार जोड़ो'),
    'add a memory': ('జ్ఞాపకం జోడించు', 'याद जोड़ो'),
    'read memories': ('జ్ఞాపకాలు చదువు', 'यादें पढ़ो'),
    'add a photo': ('ఫోటో జోడించు', 'फोटो जोड़ो'),
    'upcoming birthdays': ('పుట్టినరోజులు', 'जन्मदिन'),
    'open calendar': ('క్యాలెండర్ తెరువు', 'कैलेंडर खोलो'),
    'open messages': ('సందేశాలు తెరువు', 'संदेश खोलो'),
    'open profile': ('ప్రొఫైల్ తెరువు', 'प्रोफ़ाइल खोलो'),
    'open contacts': ('పరిచయాలు తెరువు', 'संपर्क खोलो'),
    'open timeline': ('టైమ్‌లైన్ తెరువు', 'टाइमलाइन खोलो'),
    'open feed': ('ఫీడ్ తెరువు', 'फ़ीड खोलो'),
    'open notifications': ('నోటిఫికేషన్లు తెరువు', 'सूचनाएँ खोलो'),
    'open tree': ('వంశవృక్షం తెరువు', 'परिवार खोलो'),
    'father': ('నాన్న', 'पिता'),
    'mother': ('అమ్మ', 'माँ'),
    'brother': ('సోదరుడు', 'भाई'),
    'sister': ('సోదరి', 'बहन'),
    'wife': ('భార్య', 'पत्नी'),
    'husband': ('భర్త', 'पति'),
    'son': ('కొడుకు', 'बेटा'),
    'daughter': ('కూతురు', 'बेटी'),
    'unknown': ('తెలియదు', 'पता नहीं'),
    'repeat': ('మళ్ళీ చెప్పు', 'दोहराओ'),
    'cancel': ('రద్దు', 'रद्द करो'),
    'confirm': ('నిర్ధారించు', 'पुष्टि करो'),
    'correct': ('సవరించు', 'सुधारो'),
  };

  String phrase(String key) {
    final entry = phrases[key];
    return entry == null ? key : pick(key, entry.$1, entry.$2);
  }

  String normalize(String text) {
    if (this == english) return text;
    for (final key in phrases.keys) {
      if (text == phrase(key)) return key;
    }
    return (this == telugu
            ? const {
                'అన్న': 'brother',
                'అక్క': 'sister',
                'తమ్ముడు': 'brother',
                'చెల్లి': 'sister',
                'తల్లి': 'mother',
                'తండ్రి': 'father',
                'ఆపు': 'cancel',
                'వద్దు': 'cancel',
                'రద్దు చేయి': 'cancel',
                'మళ్లీ చెప్పు': 'repeat',
                'బంధువుని చేర్చు': 'add a relation',
                'ఫోటో చేర్చు': 'add a photo'
              }
            : const {
                'मां': 'mother',
                'माता': 'mother',
                'पापा': 'father',
                'रुको': 'cancel',
                'नहीं': 'cancel',
                'रद्द': 'cancel',
                'यादें पढ़ें': 'read memories',
                'फ़ोटो जोड़ो': 'add a photo'
              })[text] ??
        text;
  }

  String get intro => pick(
      'Say add a relation, add a memory, add a photo, read memories, upcoming birthdays, or open calendar. Say cancel to stop.',
      'బంధువును జోడించు, జ్ఞాపకం జోడించు, ఫోటో జోడించు, జ్ఞాపకాలు చదువు, పుట్టినరోజులు లేదా క్యాలెండర్ తెరువు అని చెప్పండి. ఆపడానికి రద్దు అనండి.',
      'रिश्तेदार जोड़ो, याद जोड़ो, फोटो जोड़ो, यादें पढ़ो, जन्मदिन या कैलेंडर खोलो कहें। रोकने के लिए रद्द करो कहें।');

  String get controls => pick(
      'Say confirm, correct or cancel.',
      'నిర్ధారించు, సవరించు లేదా రద్దు అనండి.',
      'पुष्टि करो, सुधारो या रद्द करो कहें।');
  String get notePrompt => pick('What would you like to remember?',
      'మీ జ్ఞాపకాన్ని చెప్పండి.', 'अपनी याद बताइए।');
  String get namePrompt => pick('What is their full name?',
      'వారి పూర్తి పేరు చెప్పండి.', 'उनका पूरा नाम बताइए।');
}
