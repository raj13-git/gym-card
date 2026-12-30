// Exercises, muscles and starter plans.

// Muscles, from the top of the body down.
export const MUS = [
  'chest',
  'shoulders',
  'triceps',
  'biceps',
  'forearms',
  'back',
  'abs',
  'quads',
  'hamstrings',
  'glutes',
  'calves',
];

// Every known exercise, A to Z, with its muscles, main one first. A trailing "t" means it is timed in seconds.
// It has no prototype, so an exercise named like a built-in key cannot clash.
export const EX = Object.assign(Object.create(null), {
  'Arnold press': 'shoulders triceps',
  'Back extension': 'back glutes',
  'Back squat': 'quads glutes',
  'Barbell curl': 'biceps forearms',
  'Barbell RDL': 'hamstrings glutes',
  'Barbell row': 'back biceps',
  'Bench press': 'chest triceps',
  'Biceps cable curl': 'biceps forearms',
  'Bodyweight squat': 'quads glutes',
  'Bulgarian split squat': 'quads glutes',
  'Cable crunch': 'abs',
  'Cable fly': 'chest',
  'Cable lateral raise': 'shoulders',
  'Cable mid row': 'back biceps',
  'Calf raise': 'calves',
  'Chair dips': 'triceps',
  'Chest dips': 'chest triceps',
  'Chin-ups': 'back biceps',
  'Close-grip bench press': 'triceps chest',
  'Crunches': 'abs',
  'DB biceps curl': 'biceps forearms',
  'DB chest push back': 'chest triceps',
  'DB fly': 'chest',
  'DB lateral raise': 'shoulders',
  'DB lunges': 'quads glutes',
  'DB row': 'back biceps',
  'DB shoulder press': 'shoulders triceps',
  'DB shrug': 'back',
  'Deadlift': 'back hamstrings glutes',
  'Face pull': 'shoulders back',
  'Flat bench press': 'chest triceps',
  'Flat DB press': 'chest triceps',
  'Flat press': 'chest triceps',
  'Front cable raise': 'shoulders',
  'Front DB raise': 'shoulders',
  'Front squat': 'quads glutes',
  'Glute bridge': 'glutes hamstrings',
  'Glute machine': 'glutes',
  'Goblet squat': 'quads glutes',
  'Hack squat': 'quads glutes',
  'Hammer curl': 'biceps forearms',
  'Hanging leg raise': 'abs',
  'Hip thrust': 'glutes hamstrings',
  'Incline barbell press': 'chest shoulders',
  'Incline DB curl': 'biceps forearms',
  'Incline DB press': 'chest shoulders',
  'Incline machine press': 'chest shoulders',
  'Incline push-ups': 'chest triceps',
  'Knee push-ups': 'chest triceps',
  'Lat pulldown close grip': 'back biceps',
  'Lat pulldown': 'back biceps',
  'Lateral raise': 'shoulders',
  'Leg curl': 'hamstrings',
  'Leg extension': 'quads',
  'Leg press hamstring focus': 'hamstrings glutes',
  'Leg press': 'quads glutes',
  'Low to high cable fly': 'chest',
  'Lying leg curl': 'hamstrings',
  'Machine shoulder press': 'shoulders triceps',
  'Overhead press': 'shoulders triceps',
  'Overhead triceps extension': 'triceps',
  'Pec fly': 'chest',
  'Pike push-ups': 'shoulders triceps',
  'Plank': 'abs t',
  'Preacher curl': 'biceps forearms',
  'Pull-ups': 'back biceps',
  'Push-ups': 'chest triceps',
  'RDL': 'hamstrings glutes',
  'Rear delt cable': 'shoulders back',
  'Reverse pec fly': 'shoulders back',
  'Romanian deadlift': 'hamstrings glutes',
  'Seated cable row': 'back biceps',
  'Seated calf raise': 'calves',
  'Seated leg curl': 'hamstrings',
  'Side plank': 'abs t',
  'Single-arm cable face pull': 'shoulders back',
  'Single-arm cable pushdown': 'triceps',
  'Single-arm DB row': 'back biceps',
  'Single-arm machine face pull': 'shoulders back',
  'Single-arm machine row': 'back biceps',
  'Single-leg RDL': 'hamstrings glutes',
  'Sit-ups': 'abs',
  'Skullcrusher': 'triceps',
  'Smith machine push': 'shoulders triceps',
  'Smith machine row': 'back biceps',
  'Smith shoulder press': 'shoulders triceps',
  'Smith shrug': 'back',
  'Smith squat': 'quads glutes',
  'Squat': 'quads glutes',
  'Squats': 'quads glutes',
  'Standing calf raise': 'calves',
  'Step-ups': 'quads glutes',
  'Straight-arm pulldown': 'back',
  'Superman': 'back glutes t',
  'Table rows': 'back biceps',
  'Towel curls': 'biceps',
  'Triceps DB': 'triceps',
  'Triceps pushdown': 'triceps',
  'Walking lunges': 'quads glutes',
});

// Ready-made plans: the sessions as exercise:sets, the week from Sunday, and who the plan suits.
const PPL = {
  'Push': 'Bench press:3,Incline DB press:3,Overhead press:3,Lateral raise:3,Triceps pushdown:3',
  'Pull': 'Barbell row:3,Lat pulldown:3,Seated cable row:3,Face pull:3,Barbell curl:3',
  'Legs': 'Back squat:3,Romanian deadlift:3,Leg press:3,Leg curl:3,Calf raise:3',
};
const UPPER_LOWER = {
  'Upper': 'Bench press:3,Barbell row:3,Overhead press:3,Lat pulldown:3,Barbell curl:3,Triceps pushdown:3',
  'Lower': 'Back squat:3,Romanian deadlift:3,Leg press:3,Leg curl:3,Calf raise:3',
};
const SHOULDERS = 'Overhead press:4,Lateral raise:4,Rear delt cable:3,Face pull:3,DB shrug:3';
const ARMS = 'Barbell curl:3,Skullcrusher:3,Hammer curl:3,Triceps pushdown:3,Incline DB curl:3,' +
  'Overhead triceps extension:3';

export const STARTERS = {
  'Full body': [
    {
      'Full body A': 'Back squat:3,Bench press:3,Seated cable row:3,Lateral raise:3,Plank:3',
      'Full body B': 'Romanian deadlift:3,Overhead press:3,Lat pulldown:3,Leg press:3,Barbell curl:3',
    },
    ['', 'Full body A', '', 'Full body B', '', 'Full body A', ''],
    'Good for beginners or a busy week.',
  ],
  'Upper and lower': [
    UPPER_LOWER,
    ['', 'Upper', 'Lower', '', 'Upper', 'Lower', ''],
    'Works each muscle twice a week.',
  ],
  'Strength and size (PHUL)': [
    {
      'Upper power':
        'Bench press:4,Barbell row:4,Overhead press:3,Lat pulldown:3,Barbell curl:3,Skullcrusher:3',
      'Lower power': 'Back squat:4,Deadlift:3,Leg press:3,Leg curl:3,Calf raise:4',
      'Upper size': 'Incline DB press:3,Cable fly:3,Seated cable row:3,Single-arm DB row:3,Lateral raise:3,' +
        'Incline DB curl:3,Triceps pushdown:3',
      'Lower size': 'Front squat:3,Walking lunges:3,Leg extension:3,Leg curl:3,Seated calf raise:4',
    },
    ['', 'Upper power', 'Lower power', '', 'Upper size', 'Lower size', ''],
    'Heavy on the first two days, 3 to 5 reps on the big lifts. Lighter on the last two, 8 to 12 reps. ' +
    'Not for beginners.',
  ],
  'Push, pull, legs (3 days)': [
    PPL,
    ['', 'Push', '', 'Pull', '', 'Legs', ''],
    'Works each muscle once a week.',
  ],
  'Push, pull, legs': [
    PPL,
    ['', 'Push', 'Pull', 'Legs', 'Push', 'Pull', 'Legs'],
    'Works each muscle twice a week. Not for beginners.',
  ],
  'Push, pull, legs, upper, lower': [
    { ...PPL, ...UPPER_LOWER },
    ['', 'Push', 'Pull', 'Legs', 'Upper', 'Lower', ''],
    'Works each muscle twice a week, with the weekend off. Not for beginners.',
  ],
  'Push, pull, legs, upper, lower, shoulders': [
    { ...PPL, ...UPPER_LOWER, 'Shoulders': SHOULDERS },
    ['', 'Push', 'Pull', 'Legs', 'Upper', 'Lower', 'Shoulders'],
    'Extra work for the shoulders. Not for beginners.',
  ],
  'Bro split': [
    {
      'Chest': 'Bench press:4,Incline DB press:3,Cable fly:3,Pec fly:3',
      'Back': 'Deadlift:3,Lat pulldown:4,Barbell row:3,Seated cable row:3,Straight-arm pulldown:3',
      'Shoulders': SHOULDERS,
      'Legs': 'Back squat:4,Leg press:3,Romanian deadlift:3,Leg curl:3,Leg extension:3,Calf raise:4',
      'Arms': ARMS,
    },
    ['', 'Chest', 'Back', 'Shoulders', 'Legs', 'Arms', ''],
    'One muscle group a day, once a week. If you miss a day, that muscle waits a week.',
  ],
  'Arnold split': [
    {
      'Chest and back':
        'Bench press:4,Pull-ups:4,Incline DB press:3,Barbell row:3,Cable fly:3,Seated cable row:3',
      'Shoulders and arms':
        'Arnold press:4,Lateral raise:3,Face pull:3,Barbell curl:3,Close-grip bench press:3,' +
        'Incline DB curl:3,Triceps pushdown:3',
      'Legs': 'Back squat:4,Romanian deadlift:3,Leg press:3,Leg curl:3,Calf raise:4,Hanging leg raise:3',
    },
    ['', 'Chest and back', 'Shoulders and arms', 'Legs', 'Chest and back', 'Shoulders and arms', 'Legs'],
    'Works each muscle twice a week in long sessions. Not for beginners.',
  ],
  'Home, no gym': [
    {
      'Home push': 'Push-ups:4,Pike push-ups:3,Chair dips:3',
      'Home pull': 'Table rows:4,Towel curls:3,Plank:3',
      'Home legs': 'Bulgarian split squat:4,Single-leg RDL:3,Squats:3,Calf raise:4',
    },
    ['', 'Home push', '', 'Home pull', '', 'Home legs', ''],
    'No equipment needed.',
  ],
  'My own plan, start empty': [{}, ['', '', '', '', '', '', ''], ''],
};
