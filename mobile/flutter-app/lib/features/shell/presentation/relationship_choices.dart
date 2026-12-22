const familyRelationshipTypes = <String>[
  'Father',
  'Mother',
  'Brother',
  'Sister',
  'Wife',
  'Husband',
  'Son',
  'Daughter'
];

String relationshipVisibilityLabel(String scope) =>
    const {
      'PRIVATE': 'Private',
      'TREE': 'Tree members',
      'PUBLIC': 'Public',
      'FRIENDS': 'Friends',
      'RELATIVES': 'Relatives',
      'FRIENDS_RELATIVES': 'Friends & relatives',
      'COLLEAGUES': 'Colleagues'
    }[scope] ??
    scope;

const relationshipVisibilityScopes = <String>[
  'TREE',
  'PRIVATE',
  'PUBLIC',
  'FRIENDS',
  'RELATIVES',
  'FRIENDS_RELATIVES',
  'COLLEAGUES'
];
