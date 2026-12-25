import { useState, type CSSProperties } from 'react'
import { backing, logos } from '../lib/logos'

type ProjectLogoProps = {
  id: string
  name: string
  size?: 16 | 18 | 20 | 24 | 40
  variant?: 'plain' | 'ring' | 'hero'
  className?: string
}

export function ProjectLogo({
  id, name, variant = 'plain', size = variant === 'hero' ? 40 : 20, className = '',
}: ProjectLogoProps) {
  const [failed, setFailed] = useState<string>()
  const style = { '--s': `${size}px` } as CSSProperties
  if (!Object.hasOwn(logos, id) || failed === id) {
    const initial = Array.from(name.trim() || id.trim())[0]?.toUpperCase() ?? '?'
    return <span aria-hidden="true" className={`project-logo mono ${className}`} style={style}>{initial}</span>
  }

  return (
    <img key={id} className={`project-logo ${className}`} data-variant={variant} style={style} data-backing={backing[id] ?? 'neutral'}
      src={`${import.meta.env.BASE_URL}${logos[id]}`} width={size} height={size}
      alt="" aria-hidden="true" loading="lazy" decoding="async" onError={() => setFailed(id)} />
  )
}

const nameSizes = { plain: 18, ring: 24, hero: 40 } as const

/** Keep only the text truncatable in narrow cells and compact links. */
export function ProjectName({
  id, name, variant = 'plain', size = nameSizes[variant], className = '',
}: ProjectLogoProps) {
  return (
    <span className={`project-name ${className}`} title={name}>
      <ProjectLogo id={id} name={name} size={size} variant={variant} />
      <span className="ellipsis">{name}</span>
    </span>
  )
}
