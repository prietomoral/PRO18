import { useEffect, useRef, useState } from 'react'

interface SpeechRecognitionAlternative {
  transcript: string
}

interface SpeechRecognitionResult {
  isFinal: boolean
  0: SpeechRecognitionAlternative
}

interface SpeechRecognitionEvent extends Event {
  resultIndex: number
  results: {
    length: number
    [index: number]: SpeechRecognitionResult
  }
}

interface SpeechRecognitionErrorEvent extends Event {
  error: string
}

interface BrowserSpeechRecognition extends EventTarget {
  lang: string
  continuous: boolean
  interimResults: boolean
  onstart: (() => void) | null
  onresult: ((event: SpeechRecognitionEvent) => void) | null
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

type SpeechRecognitionConstructor = new () => BrowserSpeechRecognition

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor
    webkitSpeechRecognition?: SpeechRecognitionConstructor
  }
  return w.SpeechRecognition || w.webkitSpeechRecognition || null
}

export function useVoiceInput(onTranscriptAppend: (finalText: string) => void) {
  const [isSupported] = useState(() => Boolean(getSpeechRecognitionCtor()))
  const [isListening, setIsListening] = useState(false)
  const [interimText, setInterimText] = useState('')
  const [voiceError, setVoiceError] = useState<string | null>(null)

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null)
  const callbackRef = useRef(onTranscriptAppend)
  callbackRef.current = onTranscriptAppend

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop()
    }
  }, [])

  function startListening() {
    const Ctor = getSpeechRecognitionCtor()
    if (!Ctor) {
      setVoiceError('Tu navegador no soporta dictado por voz. Prueba con Chrome o Safari.')
      return
    }

    setVoiceError(null)
    setInterimText('')

    const recognition = new Ctor()
    recognition.lang = 'es-ES'
    recognition.continuous = true
    recognition.interimResults = true

    recognition.onstart = () => {
      setIsListening(true)
    }

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      let interim = ''
      let finalChunk = ''

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript
        if (event.results[i].isFinal) {
          finalChunk += transcript
        } else {
          interim += transcript
        }
      }

      setInterimText(interim)
      if (finalChunk.trim()) {
        callbackRef.current(finalChunk.trim())
      }
    }

    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      if (event.error === 'not-allowed') {
        setVoiceError('Permiso de micrófono denegado. Actívalo en el icono del candado del navegador.')
      } else if (event.error === 'no-speech') {
        setVoiceError('No se detectó voz. Acércate al micrófono e inténtalo de nuevo.')
      } else if (event.error !== 'aborted') {
        setVoiceError(`Error de micrófono (${event.error}).`)
      }
      setIsListening(false)
    }

    recognition.onend = () => {
      setIsListening(false)
      setInterimText('')
    }

    recognitionRef.current = recognition
    recognition.start()
  }

  function stopListening() {
    recognitionRef.current?.stop()
    setIsListening(false)
    setInterimText('')
  }

  function toggleListening() {
    if (isListening) {
      stopListening()
    } else {
      startListening()
    }
  }

  return {
    isSupported,
    isListening,
    interimText,
    voiceError,
    toggleListening,
    stopListening,
  }
}