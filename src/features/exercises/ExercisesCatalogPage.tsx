import { useEffect, useMemo, useState } from 'react'
import { useAuthStore } from '@/features/auth/useAuthStore'
import { useExercisesStore, type CatalogExercise } from './useExercisesStore'
import { MUSCLE_NAMES } from '@/domain/exercises'
import { formatSecondsToClock } from '@/domain/workoutCalculator'
import type { Modality, MuscleIntensity, MuscleKey } from '@/domain/types'

const DEFAULT_CATEGORIES = ['Todas', 'Running', 'CrossFit', 'Calistenia', 'Halterofilia', 'Hyrox / Cardio']
const ALL_MUSCLES = Object.keys(MUSCLE_NAMES) as MuscleKey[]

function parseClockToSeconds(raw: string): number | null {
  const clean = raw.trim()
  if (!clean) return null
  const parts = clean.split(':').map((p) => parseInt(p.trim(), 10))
  if (parts.some((n) => Number.isNaN(n) || n < 0)) return null
  if (parts.length === 2) return parts[0] * 60 + parts[1]
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2]
  if (parts.length === 1 && parts[0] > 0) return parts[0] * 60
  return null
}

export function ExercisesCatalogPage() {
  const { user } = useAuthStore()
  const { exercises, userRms, loading, fetchCatalogAndRms, createExercise, upsertUserRm } = useExercisesStore()

  const [search, setSearch] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('Todas')
  const [onlyWithRm, setOnlyWithRm] = useState(false)
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [banner, setBanner] = useState<string | null>(null)

  // Edición rápida de RM / Mejor Tiempo
  const [editingRmId, setEditingRmId] = useState<string | null>(null)
  const [rmWeight, setRmWeight] = useState('')
  const [rmReps, setRmReps] = useState('')
  const [rmTimeClock, setRmTimeClock] = useState('')
  const [rmNotes, setRmNotes] = useState('')
  const [savingRm, setSavingRm] = useState(false)

  // Formulario nuevo ejercicio / modalidad
  const [newName, setNewName] = useState('')
  const [newCategory, setNewCategory] = useState('Running')
  const [customCategory, setCustomCategory] = useState('')
  const [newModality, setNewModality] = useState<Modality>('R')
  const [newSynonyms, setNewSynonyms] = useState('')
  const [newRxMale, setNewRxMale] = useState('')
  const [newRxFemale, setNewRxFemale] = useState('')
  const [newScaled, setNewScaled] = useState('')
  const [newAdaptations, setNewAdaptations] = useState('')
  const [newDescription, setNewDescription] = useState('')
  const [newMuscles, setNewMuscles] = useState<Partial<Record<MuscleKey, MuscleIntensity>>>({})
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    fetchCatalogAndRms(user?.id)
  }, [user?.id, fetchCatalogAndRms])

  function notify(msg: string) {
    setBanner(msg)
    setTimeout(() => setBanner(null), 5000)
  }

  const availableCategories = useMemo(() => {
    const extra = Array.from(new Set(exercises.map((e) => e.category))).filter(
      (c) => !DEFAULT_CATEGORIES.includes(c)
    )
    return [...DEFAULT_CATEGORIES, ...extra]
  }, [exercises])

  const filteredExercises = useMemo(() => {
    const q = search.trim().toLowerCase()
    return exercises.filter((ex) => {
      if (selectedCategory !== 'Todas' && ex.category !== selectedCategory) return false
      if (onlyWithRm && !userRms[ex.id]) return false
      if (!q) return true
      const inName = ex.name.toLowerCase().includes(q)
      const inSynonyms = ex.synonyms.some((s) => s.toLowerCase().includes(q))
      const inAdapt = ex.adaptations.some((a) => a.toLowerCase().includes(q))
      return inName || inSynonyms || inAdapt
    })
  }, [exercises, selectedCategory, onlyWithRm, search, userRms])

  function startEditRm(ex: CatalogExercise) {
    const current = userRms[ex.id]
    setEditingRmId(ex.id)
    setRmWeight(current?.maxWeightKg != null ? String(current.maxWeightKg) : '')
    setRmReps(current?.maxReps != null ? String(current.maxReps) : '')
    setRmTimeClock(current?.bestTimeSec != null ? formatSecondsToClock(current.bestTimeSec) : '')
    setRmNotes(current?.notes ?? '')
  }

  async function handleSaveRm(exerciseId: string) {
    if (!user) return
    setSavingRm(true)
    try {
      const weightVal = rmWeight.trim() ? parseFloat(rmWeight.replace(',', '.')) : null
      const repsVal = rmReps.trim() ? parseInt(rmReps, 10) : null
      const timeSecVal = parseClockToSeconds(rmTimeClock)

      await upsertUserRm({
        userId: user.id,
        exerciseId,
        maxWeightKg: weightVal && !Number.isNaN(weightVal) ? weightVal : null,
        maxReps: repsVal && !Number.isNaN(repsVal) ? repsVal : null,
        bestTimeSec: timeSecVal,
        notes: rmNotes.trim() || null,
      })
      setEditingRmId(null)
      notify('✅ Marca personal actualizada en Supabase')
    } catch (err) {
      notify(`⚠️ ${err instanceof Error ? err.message : 'Error guardando marca'}`)
    } finally {
      setSavingRm(false)
    }
  }

  function toggleMuscle(key: MuscleKey) {
    setNewMuscles((prev) => {
      const curr = prev[key] ?? 0
      const next = ((curr + 1) % 4) as MuscleIntensity
      const copy = { ...prev }
      if (next === 0) delete copy[key]
      else copy[key] = next
      return copy
    })
  }

  async function handleCreateExercise(e: React.FormEvent) {
    e.preventDefault()
    if (!user || !newName.trim()) return
    setCreating(true)
    try {
      const finalCategory = newCategory === '__custom__' ? customCategory.trim() || 'General' : newCategory
      await createExercise(user.id, {
        name: newName,
        category: finalCategory,
        modality: newModality,
        synonyms: newSynonyms.split(',').map((s) => s.trim()),
        rxWeightMale: newRxMale ? parseFloat(newRxMale) : null,
        rxWeightFemale: newRxFemale ? parseFloat(newRxFemale) : null,
        scaledWeight: newScaled ? parseFloat(newScaled) : null,
        adaptations: newAdaptations.split(',').map((s) => s.trim()),
        muscles: newMuscles,
        description: newDescription,
      })

      setNewName('')
      setNewSynonyms('')
      setNewRxMale('')
      setNewRxFemale('')
      setNewScaled('')
      setNewAdaptations('')
      setNewDescription('')
      setNewMuscles({})
      setShowCreateForm(false)
      notify(`✅ Ejercicio "${newName}" añadido al diccionario`)
    } catch (err) {
      notify(`⚠️ ${err instanceof Error ? err.message : 'No se pudo crear el ejercicio'}`)
    } finally {
      setCreating(false)
    }
  }

  return (
    <div>
      {banner && (
        <div
          style={{
            marginBottom: 14,
            padding: '12px 16px',
            borderRadius: 12,
            background: 'var(--surface-2)',
            border: '1px solid var(--accent)',
            fontWeight: 700,
            fontSize: '0.9rem',
          }}
        >
          {banner}
        </div>
      )}

      {/* CABECERA Y BOTÓN AÑADIR */}
      <div className="card" style={{ marginBottom: 16 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
            marginBottom: 14,
          }}
        >
          <div>
            <h2 style={{ marginBottom: 4 }}>📚 Biblioteca de Ejercicios, Running & RMs</h2>
            <p style={{ color: 'var(--muted)', fontSize: '0.86rem', margin: 0 }}>
              Consulta pesos RX/Scaled, distancias de Running y guarda tus máximos (RM o mejor tiempo) para detectar récords automáticamente al entrenar.
            </p>
          </div>
          <button
            type="button"
            className="btn-primary"
            onClick={() => setShowCreateForm((v) => !v)}
          >
            {showCreateForm ? '✕ Cerrar formulario' : '+ Nuevo Ejercicio / Modalidad'}
          </button>
        </div>

        {/* FORMULARIO PARA AÑADIR EJERCICIO O MODALIDAD */}
        {showCreateForm && (
          <form
            onSubmit={handleCreateExercise}
            style={{
              background: 'var(--bg)',
              border: '1px solid var(--accent)',
              borderRadius: 14,
              padding: 16,
              marginBottom: 16,
            }}
          >
            <h3 style={{ marginBottom: 12, fontSize: '1rem' }}>➕ Registrar nuevo movimiento o distancia</h3>

            <div className="grid-2">
              <div>
                <label>Nombre del ejercicio o distancia *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Running 15K, Trail 20K, Front Squat..."
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                />

                <label>Modalidad / Disciplina</label>
                <select
                  value={newCategory}
                  onChange={(e) => {
                    const val = e.target.value
                    setNewCategory(val)
                    if (val === 'Running') setNewModality('R')
                  }}
                >
                  <option value="Running">Running</option>
                  <option value="CrossFit">CrossFit</option>
                  <option value="Calistenia">Calistenia</option>
                  <option value="Halterofilia">Halterofilia</option>
                  <option value="Hyrox / Cardio">Hyrox / Cardio</option>
                  <option value="__custom__">+ Crear nueva modalidad...</option>
                </select>

                {newCategory === '__custom__' && (
                  <input
                    type="text"
                    required
                    placeholder="Nombre de la nueva modalidad (ej: Trail Running, Kettlebell Sport)"
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                  />
                )}

                <label>Tipo de estímulo</label>
                <select value={newModality} onChange={(e) => setNewModality(e.target.value as Modality)}>
                  <option value="R">R · Running / Carrera</option>
                  <option value="W">W · Carga externa / Pesas</option>
                  <option value="G">G · Gimnástico / Peso corporal</option>
                  <option value="M">M · Metabólico / Cardio ergómetro</option>
                </select>

                <label>Sinónimos para voz y texto (separados por comas)</label>
                <input
                  type="text"
                  placeholder="Ej: 15k, 15 km, quince kilometros"
                  value={newSynonyms}
                  onChange={(e) => setNewSynonyms(e.target.value)}
                />
              </div>

              <div>
                {newModality !== 'R' && (
                  <>
                    <label>Pesos estándar de referencia (opcional, en kg)</label>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                      <input
                        type="number"
                        step="0.5"
                        placeholder="RX Hombre"
                        value={newRxMale}
                        onChange={(e) => setNewRxMale(e.target.value)}
                      />
                      <input
                        type="number"
                        step="0.5"
                        placeholder="RX Mujer"
                        value={newRxFemale}
                        onChange={(e) => setNewRxFemale(e.target.value)}
                      />
                      <input
                        type="number"
                        step="0.5"
                        placeholder="Scaled"
                        value={newScaled}
                        onChange={(e) => setNewScaled(e.target.value)}
                      />
                    </div>
                  </>
                )}

                <label>Adaptaciones / Equivalencias (separadas por comas)</label>
                <input
                  type="text"
                  placeholder="Ej: Rodaje suave, Remo equivalente, Con goma..."
                  value={newAdaptations}
                  onChange={(e) => setNewAdaptations(e.target.value)}
                />

                <label>Descripción técnica breve</label>
                <input
                  type="text"
                  placeholder="Puntos clave de ejecución o ritmo..."
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                />

                <label>Músculos implicados (pulsa para cambiar intensidad)</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {ALL_MUSCLES.map((mKey) => {
                    const lvl = newMuscles[mKey] ?? 0
                    const bg =
                      lvl === 3
                        ? 'rgba(239,68,68,0.25)'
                        : lvl === 2
                          ? 'rgba(249,115,22,0.25)'
                          : lvl === 1
                            ? 'rgba(234,179,8,0.2)'
                            : 'var(--surface-2)'
                    return (
                      <button
                        key={mKey}
                        type="button"
                        onClick={() => toggleMuscle(mKey)}
                        style={{
                          padding: '4px 8px',
                          borderRadius: 6,
                          fontSize: '0.75rem',
                          border: '1px solid var(--border)',
                          background: bg,
                          color: 'var(--text)',
                          cursor: 'pointer',
                        }}
                      >
                        {MUSCLE_NAMES[mKey]} {lvl > 0 ? `(${lvl})` : ''}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            <button type="submit" className="btn-primary" disabled={creating} style={{ marginTop: 12 }}>
              {creating ? 'Guardando en Supabase...' : '💾 Guardar en el Catálogo'}
            </button>
          </form>
        )}

        {/* BUSCADOR Y FILTROS */}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            type="text"
            placeholder="🔍 Buscar ejercicio, distancia (5K, 10K...), sinónimo o adaptación..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ flex: 1, minWidth: 240, marginBottom: 0 }}
          />
          <button
            type="button"
            className={`chip-btn ${onlyWithRm ? 'active' : ''}`}
            onClick={() => setOnlyWithRm((v) => !v)}
          >
            🏆 Solo con mi marca ({Object.keys(userRms).length})
          </button>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 12 }}>
          {availableCategories.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`chip-btn ${selectedCategory === cat ? 'active' : ''}`}
              onClick={() => setSelectedCategory(cat)}
            >
              {cat === 'Running' ? '🏃 Running' : cat}
            </button>
          ))}
        </div>
      </div>

      {/* LISTADO DE EJERCICIOS */}
      {loading ? (
        <div className="card" style={{ textAlign: 'center', padding: 32, color: 'var(--muted)' }}>
          Cargando catálogo desde Supabase...
        </div>
      ) : (
        <div className="grid-2">
          {filteredExercises.map((ex) => {
            const rm = userRms[ex.id]
            const isEditing = editingRmId === ex.id
            const isRunning = ex.modality === 'R' || ex.category.toLowerCase() === 'running'
            const muscleEntries = Object.entries(ex.muscles) as [MuscleKey, MuscleIntensity][]
            const hasAnyRecord = Boolean(rm && (rm.maxWeightKg || rm.maxReps || rm.bestTimeSec))

            return (
              <div key={ex.id} className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div>
                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 800,
                          padding: '2px 8px',
                          borderRadius: 6,
                          background: isRunning ? 'rgba(59,130,246,0.16)' : 'rgba(249,115,22,0.16)',
                          color: isRunning ? '#2563eb' : 'var(--accent)',
                        }}
                      >
                        {isRunning ? `🏃 ${ex.category}` : `${ex.category} · ${ex.modality}`}
                      </span>
                      <h3 style={{ marginTop: 6, marginBottom: 4, fontSize: '1.05rem' }}>{ex.name}</h3>
                    </div>

                    {/* BADGE DE RM / MEJOR MARCA */}
                    <div style={{ textAlign: 'right' }}>
                      {hasAnyRecord && rm ? (
                        <div
                          style={{
                            background: 'rgba(34,197,94,0.15)',
                            border: '1px solid rgba(34,197,94,0.4)',
                            color: '#15803d',
                            padding: '4px 10px',
                            borderRadius: 8,
                            fontSize: '0.78rem',
                            fontWeight: 800,
                          }}
                        >
                          {rm.bestTimeSec ? `⏱️ PB: ${formatSecondsToClock(rm.bestTimeSec)}` : ''}
                          {rm.maxWeightKg ? `🏆 RM: ${rm.maxWeightKg} kg` : ''}
                          {rm.maxWeightKg && rm.maxReps ? ' · ' : ''}
                          {rm.maxReps ? `${rm.maxReps} reps` : ''}
                        </div>
                      ) : (
                        <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
                          {isRunning ? 'Sin marca aún' : 'Sin RM aún'}
                        </span>
                      )}
                    </div>
                  </div>

                  {ex.description && (
                    <p style={{ fontSize: '0.83rem', color: 'var(--muted)', margin: '6px 0 10px' }}>
                      {ex.description}
                    </p>
                  )}

                  {/* PESOS ESTÁNDAR RX / SCALED */}
                  {(ex.rxWeightMale || ex.rxWeightFemale || ex.scaledWeight) && (
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                      {ex.rxWeightMale && (
                        <span className="brand-pill" style={{ fontSize: '0.74rem' }}>
                          RX H: {ex.rxWeightMale} kg
                        </span>
                      )}
                      {ex.rxWeightFemale && (
                        <span className="brand-pill" style={{ fontSize: '0.74rem' }}>
                          RX M: {ex.rxWeightFemale} kg
                        </span>
                      )}
                      {ex.scaledWeight && (
                        <span className="brand-pill" style={{ fontSize: '0.74rem' }}>
                          Scaled: {ex.scaledWeight} kg
                        </span>
                      )}
                    </div>
                  )}

                  {/* PORCENTAJES DE TRABAJO SI TIENE RM EN KG */}
                  {rm?.maxWeightKg && rm.maxWeightKg > 0 && (
                    <div
                      style={{
                        background: 'var(--bg)',
                        padding: '6px 10px',
                        borderRadius: 8,
                        fontSize: '0.76rem',
                        color: '#2563eb',
                        marginBottom: 10,
                      }}
                    >
                      📊 Porcentajes: <strong>70%</strong> {(rm.maxWeightKg * 0.7).toFixed(1)}kg ·{' '}
                      <strong>80%</strong> {(rm.maxWeightKg * 0.8).toFixed(1)}kg ·{' '}
                      <strong>90%</strong> {(rm.maxWeightKg * 0.9).toFixed(1)}kg
                    </div>
                  )}

                  {/* ADAPTACIONES Y PROGRESIONES */}
                  {ex.adaptations.length > 0 && (
                    <div style={{ marginBottom: 10 }}>
                      <div style={{ fontSize: '0.74rem', color: 'var(--muted)', fontWeight: 700, marginBottom: 4 }}>
                        🔄 Adaptaciones / Equivalencias:
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                        {ex.adaptations.map((ad) => (
                          <span
                            key={ad}
                            style={{
                              fontSize: '0.74rem',
                              background: 'var(--surface-2)',
                              border: '1px solid var(--border)',
                              padding: '3px 8px',
                              borderRadius: 6,
                            }}
                          >
                            {ad}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* MÚSCULOS */}
                  {muscleEntries.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 12 }}>
                      {muscleEntries.map(([mKey, lvl]) => (
                        <span
                          key={mKey}
                          style={{
                            fontSize: '0.72rem',
                            color: lvl === 3 ? '#dc2626' : 'var(--muted)',
                          }}
                        >
                          • {MUSCLE_NAMES[mKey] || mKey}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* EDITOR DE RM / MARCA PERSONAL */}
                <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10 }}>
                  {isEditing ? (
                    <div>
                      {isRunning ? (
                        <div style={{ marginBottom: 8 }}>
                          <input
                            type="text"
                            placeholder="Mejor tiempo (ej: 21:45 o 1:38:20)"
                            value={rmTimeClock}
                            onChange={(e) => setRmTimeClock(e.target.value)}
                            style={{ marginBottom: 0, fontSize: '0.82rem' }}
                          />
                        </div>
                      ) : (
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 }}>
                          <input
                            type="number"
                            step="0.5"
                            placeholder="Peso máx (kg)"
                            value={rmWeight}
                            onChange={(e) => setRmWeight(e.target.value)}
                            style={{ marginBottom: 0, fontSize: '0.82rem' }}
                          />
                          <input
                            type="number"
                            placeholder="Reps máx (unbroken)"
                            value={rmReps}
                            onChange={(e) => setRmReps(e.target.value)}
                            style={{ marginBottom: 0, fontSize: '0.82rem' }}
                          />
                        </div>
                      )}
                      <input
                        type="text"
                        placeholder={isRunning ? 'Nota (ej: Ritmo 4:21/km, asfalto...)' : 'Nota (ej: Estricto, con cinturón...)'}
                        value={rmNotes}
                        onChange={(e) => setRmNotes(e.target.value)}
                        style={{ marginBottom: 8, fontSize: '0.8rem' }}
                      />
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button
                          type="button"
                          className="btn-primary"
                          disabled={savingRm}
                          onClick={() => handleSaveRm(ex.id)}
                          style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                        >
                          {savingRm ? 'Guardando...' : '💾 Guardar Marca'}
                        </button>
                        <button
                          type="button"
                          className="chip-btn"
                          onClick={() => setEditingRmId(null)}
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
                        {rm?.notes ? `📝 ${rm.notes}` : isRunning ? 'Registra tu mejor tiempo' : 'Registra tu marca personal'}
                      </span>
                      <button
                        type="button"
                        className="chip-btn"
                        onClick={() => startEditRm(ex)}
                        style={{ fontSize: '0.78rem' }}
                      >
                        ✏️ {hasAnyRecord ? 'Editar marca' : 'Añadir marca'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}