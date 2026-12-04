import type { ExerciseDefinition, MuscleKey } from './types'

export const MUSCLE_NAMES: Record<MuscleKey, string> = {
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
}

export const EXERCISE_DB: ExerciseDefinition[] = [
  { keys: ['power clean', 'clean'], name: 'Power Clean', modality: 'W', defaultReps: 15, weighted: true, kcalBase: 110, muscles: { quads: 3, glutes: 3, back: 2, shoulders: 2, core: 2 } },
  { keys: ['snatch', 'dumbbell snatch', 'db snatch'], name: 'Dumbbell Snatch', modality: 'W', defaultReps: 30, weighted: true, kcalBase: 105, muscles: { shoulders: 3, glutes: 2, quads: 2, back: 2, core: 2 } },
  { keys: ['deadlift', 'peso muerto'], name: 'Deadlift', modality: 'W', defaultReps: 24, weighted: true, kcalBase: 115, muscles: { hamstrings: 3, glutes: 3, lowerback: 3, back: 2 } },
  { keys: ['wall ball', 'wall balls'], name: 'Wall Balls', modality: 'M', defaultReps: 60, weighted: true, kcalBase: 95, muscles: { quads: 3, shoulders: 3, glutes: 2, core: 2 } },
  { keys: ['thruster', 'thrusters'], name: 'Thrusters', modality: 'W', defaultReps: 45, weighted: true, kcalBase: 115, muscles: { quads: 3, shoulders: 3, chest: 1, core: 2 } },
  { keys: ['sled push', 'trineo'], name: 'Sled Push', modality: 'M', defaultReps: 4, weighted: true, kcalBase: 130, muscles: { quads: 3, calves: 3, glutes: 3, core: 2 } },
  { keys: ['sled pull'], name: 'Sled Pull', modality: 'M', defaultReps: 4, weighted: true, kcalBase: 120, muscles: { back: 3, arms: 3, hamstrings: 2, core: 2 } },
  { keys: ['farmers carry', 'farmer'], name: 'Farmers Carry', modality: 'M', defaultReps: 4, weighted: true, kcalBase: 90, muscles: { arms: 3, back: 2, core: 3, calves: 2 } },
  { keys: ['sandbag', 'lunges', 'zancadas'], name: 'Sandbag Lunges', modality: 'M', defaultReps: 40, weighted: true, kcalBase: 105, muscles: { quads: 3, glutes: 3, hamstrings: 2, core: 2 } },
  { keys: ['front squat', 'back squat', 'squat', 'sentadilla'], name: 'Squat', modality: 'W', defaultReps: 25, weighted: true, kcalBase: 105, muscles: { quads: 3, glutes: 3, core: 2 } },
  { keys: ['push up', 'push-up', 'pushups', 'flexiones', 'flexion'], name: 'Flexiones / Push Ups', modality: 'G', defaultReps: 20, weighted: false, kcalBase: 45, muscles: { chest: 2, shoulders: 2, arms: 2, core: 1 } },
  { keys: ['sit up', 'sit-up', 'abdominales', 'plank', 'plancha'], name: 'Core / Abdominales', modality: 'G', defaultReps: 30, weighted: false, kcalBase: 40, muscles: { core: 2 } },
  { keys: ['burpee', 'burpees'], name: 'Burpees', modality: 'G', defaultReps: 40, weighted: false, kcalBase: 110, muscles: { chest: 2, quads: 2, shoulders: 2, core: 2 } },
  { keys: ['run', 'carrera', '1000m', '800m', '400m', '200m'], name: 'Carrera / Run', modality: 'M', defaultReps: 1, weighted: false, kcalBase: 120, muscles: { quads: 2, hamstrings: 2, calves: 3 } },
  { keys: ['row', 'remo', 'skierg', 'ski'], name: 'Remo / SkiErg', modality: 'M', defaultReps: 1, weighted: false, kcalBase: 115, muscles: { back: 3, arms: 2, core: 2, quads: 2 } },
  { keys: ['pull up', 'pull-up', 'dominadas', 'toes to bar', 'muscle up', 'handstand'], name: 'Gimnásticos Barra', modality: 'G', defaultReps: 36, weighted: false, kcalBase: 85, muscles: { back: 3, arms: 3, core: 3 } },
]