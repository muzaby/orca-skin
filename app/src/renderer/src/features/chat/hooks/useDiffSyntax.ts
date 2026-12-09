import { createContext } from 'react'
import type { DiffSyntaxTokens } from '../lib/diffSyntax'

type HighlightedLines = DiffSyntaxTokens
const EMPTY: HighlightedLines = new Map()
export const DiffSyntaxContext = createContext<HighlightedLines>(EMPTY)
