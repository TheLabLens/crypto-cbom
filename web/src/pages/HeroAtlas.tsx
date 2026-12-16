import { useMemo } from 'react'
import { useAsync } from '../components/ui'
import { loadAtlas } from '../data'
import { GraphCanvas } from '../graph/GraphCanvas'
import { atlasGraph } from '../graph/atlas'
import { useStore } from '../store'
import { palette } from '../theme'

/** Decorative, slowly rotating atlas behind the home hero. */
export default function HeroAtlas() {
  const { data } = useAsync(loadAtlas, [])
  const theme = useStore((s) => s.theme)
  const graph = useMemo(() => (data ? atlasGraph(data, palette(theme), ['', '', '', '']) : null), [data, theme])
  if (!graph) return null
  return <GraphCanvas graph={graph} ambient ticks={120} quality="hero" />
}
