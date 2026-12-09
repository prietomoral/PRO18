import type { ExerciseDefinition } from './types'

export const MUSCLE_NAMES: Record<string, string> = {
  chest: 'Pectoral',
  shoulders: 'Hombros',
  arms: 'Brazos / Antebrazos',
  core: 'Core / Abdomen',
  quads: 'Cuádriceps',
  calves: 'Gemelos',
  back: 'Espalda / Dorsal',
  lowerback: 'Zona Lumbar',
  glutes: 'Glúteos',
  hamstrings: 'Isquiotibiales',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  forearms: 'Antebrazos',
}

export const EXERCISE_DB: ExerciseDefinition[] = [
  // --- HALTEROFILIA / FUERZA CON CARGA (W) ---
  { keys: ['power clean', 'clean', 'cargada'], name: 'Power Clean', modality: 'W', defaultReps: 15, weighted: true, kcalBase: 110, muscles: { quads: 3, glutes: 3, back: 2, shoulders: 2, core: 2 } },
  { keys: ['snatch', 'dumbbell snatch', 'db snatch', 'arrancada'], name: 'Snatch', modality: 'W', defaultReps: 30, weighted: true, kcalBase: 105, muscles: { shoulders: 3, glutes: 2, quads: 2, back: 2, core: 2 } },
  { keys: ['deadlift', 'peso muerto'], name: 'Deadlift', modality: 'W', defaultReps: 24, weighted: true, kcalBase: 115, muscles: { hamstrings: 3, glutes: 3, lowerback: 3, back: 2 } },
  { keys: ['thruster', 'thrusters'], name: 'Thrusters', modality: 'W', defaultReps: 45, weighted: true, kcalBase: 115, muscles: { quads: 3, shoulders: 3, chest: 1, core: 2 } },
  { keys: ['front squat', 'back squat', 'squat', 'sentadilla'], name: 'Squat', modality: 'W', defaultReps: 25, weighted: true, kcalBase: 105, muscles: { quads: 3, glutes: 3, core: 2 } },
  { keys: ['bench press', 'press banca', 'shoulder press', 'push press', 'jerk'], name: 'Press con Barra / Mancuerna', modality: 'W', defaultReps: 25, weighted: true, kcalBase: 95, muscles: { chest: 3, shoulders: 3, arms: 2, core: 1 } },
  { keys: ['kettlebell swing', 'kb swing', 'swing'], name: 'Kettlebell Swing', modality: 'W', defaultReps: 50, weighted: true, kcalBase: 100, muscles: { glutes: 3, hamstrings: 3, lowerback: 2, shoulders: 2, core: 2 } },

  // --- HYROX Y METCON CON CARGA (M) ---
  { keys: ['wall ball', 'wall balls'], name: 'Wall Balls', modality: 'M', defaultReps: 60, weighted: true, kcalBase: 95, muscles: { quads: 3, shoulders: 3, glutes: 2, core: 2 } },
  { keys: ['sled push', 'trineo'], name: 'Sled Push', modality: 'M', defaultReps: 4, weighted: true, kcalBase: 130, muscles: { quads: 3, calves: 3, glutes: 3, core: 2 } },
  { keys: ['sled pull'], name: 'Sled Pull', modality: 'M', defaultReps: 4, weighted: true, kcalBase: 120, muscles: { back: 3, arms: 3, hamstrings: 2, core: 2 } },
  { keys: ['farmers carry', 'farmer', 'paseo del granjero'], name: 'Farmers Carry', modality: 'M', defaultReps: 4, weighted: true, kcalBase: 90, muscles: { arms: 3, back: 2, core: 3, calves: 2 } },
  { keys: ['sandbag', 'lunge', 'lunges', 'zancada', 'zancadas'], name: 'Zancadas / Lunges', modality: 'M', defaultReps: 28, weighted: true, kcalBase: 105, muscles: { quads: 3, glutes: 3, hamstrings: 2, core: 2 } },

  // --- CALISTENIA Y GIMNÁSTICOS (G) ---
  { keys: ['muscle up', 'muscle-up'], name: 'Muscle-Ups', modality: 'G', defaultReps: 12, weighted: false, kcalBase: 115, muscles: { back: 3, chest: 3, arms: 3, shoulders: 3, core: 3 } },
  { keys: ['pull up', 'pull-up', 'dominada', 'chin up', 'australian'], name: 'Dominadas / Pull-Ups', modality: 'G', defaultReps: 25, weighted: false, kcalBase: 95, muscles: { back: 3, arms: 3, shoulders: 2, core: 2 } },
  { keys: ['colgado en barra', 'colgarse en barra', 'colgado de la barra', 'dead hang', 'dead hangs', 'hang en barra', 'agarre en barra'], name: 'Dead Hang (Colgado en barra)', modality: 'G', defaultReps: 30, weighted: false, kcalBase: 18, muscles: { arms: 3, back: 2, shoulders: 2, core: 1 } },
  { keys: ['dip', 'dips', 'fondo', 'fondos', 'paralelas'], name: 'Fondos en Paralelas / Dips', modality: 'G', defaultReps: 25, weighted: false, kcalBase: 85, muscles: { chest: 3, arms: 3, shoulders: 3, core: 1 } },
  { keys: ['handstand', 'pino', 'hspu', 'pike push'], name: 'Pino / Handstand Push-Ups', modality: 'G', defaultReps: 20, weighted: false, kcalBase: 95, muscles: { shoulders: 3, arms: 3, core: 3, back: 1 } },
  { keys: ['push up', 'push-up', 'pushups', 'flexion', 'flexiones'], name: 'Flexiones / Push-Ups', modality: 'G', defaultReps: 40, weighted: false, kcalBase: 65, muscles: { chest: 3, shoulders: 2, arms: 2, core: 2 } },
  { keys: ['pistol', 'bulgarian', 'búlgara'], name: 'Sentadilla Unilateral / Pistol', modality: 'G', defaultReps: 24, weighted: false, kcalBase: 85, muscles: { quads: 3, glutes: 3, hamstrings: 2, core: 2, calves: 2 } },
  { keys: ['l-sit', 'l sit', 'front lever', 'back lever', 'planche', 'dragon flag', 'toes to bar', 'hollow'], name: 'Tensión Core / Estáticos Calistenia', modality: 'G', defaultReps: 20, weighted: false, kcalBase: 75, muscles: { core: 3, shoulders: 2, arms: 2, back: 2 } },
  { keys: ['sit up', 'sit-up', 'abdominales', 'plank', 'plancha', 'crunch'], name: 'Core / Abdominales', modality: 'G', defaultReps: 40, weighted: false, kcalBase: 55, muscles: { core: 3 } },
  { keys: ['burpee', 'burpees'], name: 'Burpees', modality: 'G', defaultReps: 40, weighted: false, kcalBase: 115, muscles: { chest: 2, quads: 2, shoulders: 2, core: 2 } },

  // --- RUNNING (R) Y CARDIO ERGÓMETROS (M) ---
  { keys: ['running', 'run', 'correr', 'corriendo', 'carrera', 'trote', 'rodaje', 'fartlek', 'km', '1000m', '800m', '400m', '200m'], name: 'Carrera / Running', modality: 'R', defaultReps: 1, weighted: false, kcalBase: 120, muscles: { quads: 2, hamstrings: 2, calves: 3, glutes: 2, core: 1 } },
  { keys: ['row', 'remo', 'skierg', 'ski', 'erg'], name: 'Remo / SkiErg', modality: 'M', defaultReps: 1, weighted: false, kcalBase: 115, muscles: { back: 3, arms: 2, core: 2, quads: 2 } },
  { keys: ['bici', 'bike', 'assault', 'echo bike', 'ciclismo'], name: 'Bike / Ergómetro', modality: 'M', defaultReps: 1, weighted: false, kcalBase: 110, muscles: { quads: 3, glutes: 2, calves: 2 } },
]