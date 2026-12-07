export function Footer() {
  return (
    <footer
      style={{
        marginTop: 40,
        padding: '18px 16px 28px',
        borderTop: '1px solid var(--border)',
        textAlign: 'center',
        fontSize: '0.78rem',
        color: 'var(--muted)',
        lineHeight: 1.5,
        width: '100%',
      }}
    >
      Idea original y desarrollo inicial:{' '}
      <strong style={{ color: 'var(--text)' }}>Jorge Centeno Blanco</strong> |
      Desarrollo y perfeccionamiento / Arquitectura:{' '}
      <strong style={{ color: 'var(--text)' }}>Luis Javier Prieto Moral</strong> —{' '}
      <span style={{ color: 'var(--accent)', fontWeight: 700 }}>
        Diciembre 2026
      </span>
    </footer>
  )
}