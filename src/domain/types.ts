export type BiologicalSex = 'male' | 'female' | 'other'
export type ExperienceLevel = 'beginner' | 'intermediate' | 'rx'
export type Modality = 'M' | 'W' | 'G' | 'R'
export type EffortLevel = 'comodo' | 'exigente' | 'duro' | 'limite'

export type ModalityBreakdown = Record<Modality, number>

export type MuscleKey =
  | 'chest'
  | 'shoulders'
  | 'arms'
  | 'core'
  | 'quads'
  | 'calves'
  | 'back'
  | 'lowerback'
  | 'glutes'
  | 'hamstrings'

export type MuscleIntensity = 0 | 1 | 2 | 3

export interface RunningData {
  distanceKm: number
  durationSec: number
  paceSecPerKm: number
  paceFormatted: string
  durationFormatted: string
  elevationGainM?: number
  runType?: 'continuo' | 'series' | 'trail' | 'competicion'
}

export interface UserProfile {
  id: string
  email: string
  fullName: string
  avatarUrl?: string
  weightKg: number
  heightCm: number
  birthDate: string // YYYY-MM-DD
  sex: BiologicalSex
  experienceLevel: ExperienceLevel
  weeklyGoalSessions: number
  onboardingCompleted: boolean
}

export interface ExerciseDefinition {
  keys: string[]
  name: string
  modality: Modality
  defaultReps: number
  weighted: boolean
  kcalBase: number
  muscles: Partial<Record<MuscleKey, 1 | 2 | 3>>
}

export interface ParsedExercise extends ExerciseDefinition {
  estReps: number
  detectedWeightKg?: number
}

export interface WorkoutSession {
  id: string
  userId: string
  userName?: string
  date: string // YYYY-MM-DD
  rawText: string
  weights: Record<string, number>
  repsMap: Record<string, number>
  tonnage: number
  modalities: ModalityBreakdown
  kcal: number
  burgers: number
  beers: number
  muscles: Partial<Record<MuscleKey, MuscleIntensity>>
  runningData?: RunningData | null
  effortLevel?: EffortLevel | null
  rpe?: number | null
  createdAt?: string
}

export type ChallengeType = 'individual_weekly' | 'group_coop'
export type ChallengeMetric = 'sessions' | 'burgers' | 'beers' | 'kcal'

export interface Challenge {
  id: string
  createdBy: string
  title: string
  type: ChallengeType
  metric: ChallengeMetric
  target: number
}