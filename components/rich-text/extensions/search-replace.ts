import { Extension } from "@tiptap/core"
import type { Node as PMNode } from "@tiptap/pm/model"
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state"
import { Decoration, DecorationSet } from "@tiptap/pm/view"

export interface SearchMatch {
  from: number
  to: number
}

export interface SearchReplaceStorage {
  term: string
  caseSensitive: boolean
  matches: SearchMatch[]
  index: number
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    searchReplace: {
      setSearchTerm: (term: string) => ReturnType
      setSearchCaseSensitive: (value: boolean) => ReturnType
      goToMatch: (direction: 1 | -1) => ReturnType
      replaceMatch: (replacement: string) => ReturnType
      replaceAllMatches: (replacement: string) => ReturnType
      clearSearch: () => ReturnType
    }
  }
  interface Storage {
    searchReplace: SearchReplaceStorage
  }
}

const KEY = new PluginKey<DecorationSet>("searchReplace")

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

/**
 * Finds the term in every text block, even when it spans several marks ("Hel**lo**").
 * Inline nodes that aren't text (a hard break) break the match, as in any word processor.
 */
export function findMatches(doc: PMNode, term: string, caseSensitive: boolean): SearchMatch[] {
  if (!term) return []
  const pattern = new RegExp(escapeRegExp(term), caseSensitive ? "g" : "gi")
  const matches: SearchMatch[] = []
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true
    let text = ""
    const positions: number[] = []
    node.forEach((child, offset) => {
      const start = pos + 1 + offset
      if (child.isText && child.text) {
        for (let i = 0; i < child.text.length; i++) positions.push(start + i)
        text += child.text
      } else {
        positions.push(-1)
        text += "\u0000"
      }
    })
    for (const found of text.matchAll(pattern)) {
      const begin = found.index ?? 0
      const end = begin + found[0].length
      if (found[0].includes("\u0000")) continue
      matches.push({ from: positions[begin], to: positions[end - 1] + 1 })
    }
    return false
  })
  return matches
}

export const SearchReplace = Extension.create<Record<string, never>, SearchReplaceStorage>({
  name: "searchReplace",

  addStorage() {
    return { term: "", caseSensitive: false, matches: [], index: 0 }
  },

  addCommands() {
    const refresh = (state: EditorState) => {
      const storage = this.storage
      storage.matches = findMatches(state.doc, storage.term, storage.caseSensitive)
      if (storage.index >= storage.matches.length) storage.index = 0
    }
    const select = (match: SearchMatch | undefined) => {
      if (!match) return
      this.editor.chain().setTextSelection(match).scrollIntoView().run()
    }

    return {
      setSearchTerm:
        (term) =>
        ({ state, tr, dispatch }) => {
          this.storage.term = term
          this.storage.index = 0
          refresh(state)
          if (dispatch) dispatch(tr.setMeta(KEY, true))
          return true
        },
      setSearchCaseSensitive:
        (value) =>
        ({ state, tr, dispatch }) => {
          this.storage.caseSensitive = value
          refresh(state)
          if (dispatch) dispatch(tr.setMeta(KEY, true))
          return true
        },
      goToMatch:
        (direction) =>
        ({ tr, dispatch }) => {
          const { matches } = this.storage
          if (matches.length === 0) return false
          this.storage.index = (this.storage.index + direction + matches.length) % matches.length
          if (dispatch) dispatch(tr.setMeta(KEY, true))
          queueMicrotask(() => select(this.storage.matches[this.storage.index]))
          return true
        },
      replaceMatch:
        (replacement) =>
        ({ tr, dispatch }) => {
          const match = this.storage.matches[this.storage.index]
          if (!match) return false
          if (dispatch) {
            if (replacement) tr.insertText(replacement, match.from, match.to)
            else tr.delete(match.from, match.to)
            dispatch(tr)
          }
          return true
        },
      replaceAllMatches:
        (replacement) =>
        ({ tr, dispatch }) => {
          const { matches } = this.storage
          if (matches.length === 0) return false
          if (dispatch) {
            // From the end, so earlier positions stay valid; one transaction = one undo step
            for (const match of [...matches].reverse()) {
              if (replacement) tr.insertText(replacement, match.from, match.to)
              else tr.delete(match.from, match.to)
            }
            dispatch(tr)
          }
          return true
        },
      clearSearch:
        () =>
        ({ tr, dispatch }) => {
          this.storage.term = ""
          this.storage.matches = []
          this.storage.index = 0
          if (dispatch) dispatch(tr.setMeta(KEY, true))
          return true
        },
    }
  },

  addProseMirrorPlugins() {
    const storage = this.storage
    return [
      new Plugin<DecorationSet>({
        key: KEY,
        state: {
          init: () => DecorationSet.empty,
          apply: (tr, old, _oldState, newState) => {
            if (!tr.docChanged && !tr.getMeta(KEY)) return old.map(tr.mapping, tr.doc)
            if (tr.docChanged) {
              storage.matches = findMatches(newState.doc, storage.term, storage.caseSensitive)
              if (storage.index >= storage.matches.length) storage.index = Math.max(0, storage.matches.length - 1)
            }
            return DecorationSet.create(
              newState.doc,
              storage.matches.map((match, i) =>
                Decoration.inline(match.from, match.to, {
                  class: i === storage.index ? "rte-search-match rte-search-match--current" : "rte-search-match",
                }),
              ),
            )
          },
        },
        props: {
          decorations: (state) => KEY.getState(state),
        },
      }),
    ]
  },
})
