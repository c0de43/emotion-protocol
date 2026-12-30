// Fixed wording and word banks from the Emotion Protocol.

export const STEPS = ['Stop', 'Locate', 'Name', 'Allow', 'Act'];

export const KIND_LABELS = {
  urge: 'Urge',
  morning: 'Morning',
  midday: 'Midday',
  evening: 'Evening',
  adHoc: 'Check-in',
};

export const BODY_LOCATIONS = ['chest', 'throat', 'jaw', 'gut', 'eyes'];

export const SENSATIONS = ['tight', 'hot', 'hollow', 'heavy', 'pressing', 'buzzing'];

// Start with the six. Then narrow if a sharper word fits.
export const CORE_EMOTIONS = [
  {
    id: 'angry',
    label: 'Angry',
    details: ['resentful', 'disrespected', 'frustrated', 'irritated', 'annoyed', 'jealous', 'bitter', 'critical'],
  },
  {
    id: 'sad',
    label: 'Sad',
    details: ['hurt', 'disappointed', 'let down', 'betrayed', 'guilty', 'empty', 'vulnerable', 'grieving'],
  },
  {
    id: 'afraid',
    label: 'Afraid',
    details: ['anxious', 'worried', 'insecure', 'threatened', 'overwhelmed', 'trapped', 'confused', 'rejected'],
  },
  {
    id: 'ashamed',
    label: 'Ashamed',
    details: ['guilty', 'embarrassed', 'humiliated', 'inadequate', 'exposed', 'judged', 'small', 'flawed'],
  },
  {
    id: 'lonely',
    label: 'Lonely',
    details: ['isolated', 'disconnected', 'unseen', 'unwanted', 'left out', 'excluded', 'alone'],
  },
  {
    id: 'bored',
    label: 'Bored',
    details: ['restless', 'flat', 'numb', 'empty', 'unmotivated', 'listless', 'disengaged'],
  },
];

export const REPLACEMENT_CATEGORIES = [
  { id: 'move', label: 'Move', hint: 'walk, hard session' },
  { id: 'hands', label: 'Hands', hint: 'cook, clean, fix' },
  { id: 'contact', label: 'Contact', hint: 'a real person' },
  { id: 'realWork', label: 'Real work', hint: 'one defined task' },
];

// Editable starter items. Two per category, from the protocol's replacement list.
export const STARTER_REPLACEMENTS = {
  move: ['Go for a walk', 'Hard workout session'],
  hands: ['Cook something', 'Clean or fix something'],
  contact: ['Message someone you trust', 'Call a real person'],
  realWork: ['Five minutes on one defined task', 'Do the next concrete step'],
};

export const SAFETY_NOTE =
  'If what surfaces is overwhelming or traumatic, stop and work through it with a therapist rather than alone.';
