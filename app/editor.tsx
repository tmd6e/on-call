"use client"

import React, { useLayoutEffect, useRef } from "react"
import { Annotation, Compartment, EditorState, Prec, StateEffect, Transaction } from "@codemirror/state"
import {
  Decoration,
  EditorView,
  ViewPlugin,
  WidgetType,
  drawSelection,
  dropCursor,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  keymap,
  lineNumbers,
  rectangularSelection,
  type DecorationSet,
  type ViewUpdate,
} from "@codemirror/view"
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentLess,
  indentMore,
  isolateHistory,
  redo,
  undo,
} from "@codemirror/commands"
import {
  HighlightStyle,
  bracketMatching,
  foldGutter,
  foldKeymap,
  indentOnInput,
  indentUnit,
  syntaxHighlighting,
  syntaxTree,
} from "@codemirror/language"
import { javascript } from "@codemirror/lang-javascript"
import { markdown } from "@codemirror/lang-markdown"
import {
  acceptCompletion,
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  closeCompletion,
  completionKeymap,
  completionStatus,
  hasNextSnippetField,
  hasPrevSnippetField,
  nextSnippetField,
  prevSnippetField,
  selectedCompletion,
  snippetCompletion,
  startCompletion,
  type Completion,
  type CompletionContext,
} from "@codemirror/autocomplete"
import { highlightSelectionMatches, openSearchPanel, search, searchKeymap } from "@codemirror/search"
import { linter, lintGutter, lintKeymap, type Diagnostic } from "@codemirror/lint"
import { tags as t } from "@lezer/highlight"
import "./editor.css"

type Callbacks = {
  onChange?: (doc: string) => void
  onCursor?: (cursor: { line: number; column: number }) => void
  onSelection?: (text: string) => void
  onAsk?: (text: string) => void
  onRun?: () => void
  onSave?: () => void
}
export type EditorHandle = {
  goto: (line: number) => void
  insert: (text: string) => void
  undo: () => boolean
  redo: () => boolean
  focus: () => void
  find: () => void
  select: (text: string) => boolean
  suggest: () => void
}
type Props = Callbacks & {
  file: string
  code: string
  readOnly?: boolean
  editorRef?: { current: EditorHandle | null }
}
const external = Annotation.define<boolean>()
const dark = EditorView.theme(
  { "&": { height: "100%", color: "#d5deed", backgroundColor: "#11151e" } },
  { dark: true },
)
const colors = HighlightStyle.define([
  { tag: [t.comment, t.lineComment, t.blockComment], color: "#819589", fontStyle: "italic" },
  { tag: [t.keyword, t.controlKeyword, t.operatorKeyword, t.modifier], color: "#c99cfb" },
  { tag: [t.variableName, t.attributeName], color: "#b7d9ff" },
  { tag: [t.definition(t.variableName)], color: "#86ceff" },
  {
    tag: [t.function(t.variableName), t.function(t.propertyName), t.definition(t.function(t.variableName))],
    color: "#f2d799",
  },
  { tag: [t.typeName, t.className, t.namespace, t.standard(t.variableName)], color: "#62d9ce" },
  { tag: [t.propertyName, t.definition(t.propertyName)], color: "#8bcffd" },
  { tag: [t.bool, t.null, t.number, t.integer, t.float], color: "#edb782" },
  { tag: [t.string, t.regexp, t.special(t.string)], color: "#a8d68b" },
  { tag: [t.operator, t.punctuation], color: "#bec8da" },
  { tag: [t.heading, t.strong], color: "#82d7f0", fontWeight: "700" },
  { tag: [t.link, t.url], color: "#73beff", textDecoration: "underline" },
  { tag: t.monospace, color: "#c9abff" },
  { tag: t.invalid, color: "#ff737e" },
])

const fields: Completion[] = [
  ["quantity", "number", "Units requested by the shopper."],
  ["price", "number", "Unit price in cents, before discounts."],
  ["stock", "number", "Available units before this order."],
  ["attempts", "number", "One on the initial request, then two or more on retries."],
  ["vip", "boolean", "True for a loyalty member."],
  ["latencyMs", "number", "Payment provider response time in milliseconds."],
].map(([label, detail, info], index) => ({ label, detail, info, type: "property", boost: 6 - index }))
const math = ["round", "max", "min", "floor", "ceil", "abs"].map((label, index) => ({
  label,
  type: "function",
  detail: label === "max" || label === "min" ? "(…values) → number" : "(value) → number",
  boost: 6 - index,
}))
const snippets = [
  snippetCompletion("const #{name} = #{value}", {
    label: "const",
    detail: "local constant",
    type: "keyword",
  }),
  snippetCompletion("return #{value}", { label: "return", detail: "return a value", type: "keyword" }),
  snippetCompletion("#{condition} ? #{yes} : #{no}", {
    label: "ternary",
    detail: "conditional expression",
    type: "snippet",
  }),
  snippetCompletion("const subtotal = order.price * order.quantity", {
    label: "subtotal",
    detail: "cart subtotal in cents",
    type: "snippet",
  }),
  snippetCompletion("const retryMs = order.attempts > 1 ? #{400} : 0", {
    label: "retry",
    detail: "extra time for retries",
    type: "snippet",
  }),
  snippetCompletion("order.quantity > 0 && order.quantity <= order.stock", {
    label: "inStock",
    detail: "validate a reservation",
    type: "snippet",
  }),
  snippetCompletion("Math.round(#{value})", { label: "round", detail: "integer cents", type: "snippet" }),
]
const keyword: Completion[] = [
  "true",
  "false",
  "number",
  "boolean",
  "export",
  "function",
  "import",
  "type",
].map((label) => ({ label, type: "keyword" }))
const builtin: Completion[] = [
  { label: "order", detail: "Order", type: "variable", boost: 8 },
  { label: "Math", type: "class" },
  { label: "Order", type: "interface" },
]
function inCommentOrString(state: EditorState, pos: number) {
  const token = syntaxTree(state).resolveInner(pos, -1)
  return /Comment|String|TemplateString|RegExp/.test(token.name)
}
function localComplete(ctx: CompletionContext) {
  const { state, pos, explicit } = ctx
  if (state.readOnly || inCommentOrString(state, pos)) return null
  const member = ctx.matchBefore(/\b(?:order|Math)\.[\w$]*/)
  if (member)
    return {
      from: member.from + member.text.indexOf(".") + 1,
      options: member.text.startsWith("order.") ? fields : math,
      validFor: /^[\w$]*$/,
    }
  const word = ctx.matchBefore(/[\w$]*/)
  if (!explicit && !word?.text) return null
  const from = word?.from ?? pos
  if (state.sliceDoc(Math.max(0, from - 1), from) === ".") return null
  const vars = Array.from(
    state.sliceDoc(0, from).matchAll(/\b(?:const|let|var)\s+([a-zA-Z_$][\w$]*)\b/g),
    (m) => m[1],
  )
  const locals: Completion[] = [...new Set(vars)].map((label) => ({
    label,
    type: "variable",
    detail: "local",
    boost: 15,
  }))
  return {
    from,
    options: [...locals, ...builtin, ...keyword, ...snippets.filter((s) => !vars.includes(s.label))],
    validFor: /^[\w$]*$/,
  }
}

// These predictions use the checkout schema and the current buffer only.
// The widget is presentation-only; its contents never enter a copy or save.
class Ghost extends WidgetType {
  constructor(readonly text: string) {
    super()
  }
  eq(other: Ghost) {
    return other.text === this.text
  }
  toDOM() {
    const el = document.createElement("span")
    el.className = "cm-relayGhost"
    el.dataset.suffix = this.text
    el.setAttribute("aria-hidden", "true")
    return el
  }
}
const hideGhost = StateEffect.define<null>()
function prediction(state: EditorState) {
  const { head, empty } = state.selection.main
  if (state.readOnly || !empty || state.selection.ranges.length > 1 || inCommentOrString(state, head))
    return ""
  const line = state.doc.lineAt(head),
    prefix = state.sliceDoc(line.from, head)
  if (!/^[\s;)}\]]*$/.test(state.sliceDoc(head, line.to))) return ""
  const member = /\b(order|Math)\.(\w*)$/.exec(prefix)
  if (member) {
    const options = member[1] === "order" ? fields : math
    const selected = selectedCompletion(state)?.label
    const next =
      options.find((opt) => opt.label === selected && opt.label.startsWith(member[2])) ||
      options.find((opt) => opt.label.startsWith(member[2]))
    return next?.label.slice(member[2].length) ?? ""
  }
  const text = prefix.trimStart()
  const patterns = [
    "const subtotal = order.price * order.quantity",
    "const retryMs = order.attempts > 1 ? 400 : 0",
    "return order.quantity > 0 && order.quantity <= order.stock",
  ]
  const before = state.sliceDoc(0, line.from)
  if (/\bconst baseMs\b/.test(before) && /\bconst retryMs\b/.test(before))
    patterns.unshift("return baseMs + retryMs")
  if (text.length >= 6) {
    const found = patterns.find((p) => p.startsWith(text))
    if (found) return found.slice(text.length)
  }
  const tail = /\b([a-zA-Z_$][\w$]+)$/.exec(prefix)?.[1]
  if (!tail) return ""
  const picked = selectedCompletion(state)
  if (picked?.label.startsWith(tail) && !picked.apply) return picked.label.slice(tail.length)
  const vars = Array.from(before.matchAll(/\bconst\s+([A-Za-z_$][\w$]*)/g), (m) => m[1])
  return (
    [...vars, "order", "Math", "return", "const"].find((w) => w.startsWith(tail))?.slice(tail.length) ?? ""
  )
}
const ghosts = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet = Decoration.none
    text = ""
    dismissed = false
    constructor(view: EditorView) {
      this.refresh(view)
    }
    update(u: ViewUpdate) {
      if (u.docChanged || u.selectionSet || u.focusChanged) this.dismissed = false
      if (u.transactions.some((tr) => tr.effects.some((e) => e.is(hideGhost)))) this.dismissed = true
      this.refresh(u.view)
    }
    refresh(view: EditorView) {
      this.text = view.hasFocus && !this.dismissed && !view.composing ? prediction(view.state) : ""
      this.decorations = this.text
        ? Decoration.set([
            Decoration.widget({ widget: new Ghost(this.text), side: 1 }).range(
              view.state.selection.main.head,
            ),
          ])
        : Decoration.none
    }
  },
  { decorations: (v) => v.decorations },
)

const files: Record<string, string> = {
  "checkout.ts": "paymentTimeout",
  "inventory.ts": "canReserve",
  "pricing.ts": "orderTotal",
}
function diagnostics(file: string) {
  return linter(
    (view) => {
      const state = view.state,
        doc = state.doc,
        lines: Diagnostic[] = []
      const name = file.split(/[\\/]/).pop() || file
      const spec = Object.hasOwn(files, name) ? files[name] : null
      const add = (from: number, to: number, message: string, severity: Diagnostic["severity"] = "error") => {
        if (lines.length < 35) lines.push({ from, to, message, severity, source: "TypeScript" })
      }
      syntaxTree(state).iterate({
        enter(node) {
          const { from, to, type } = node
          if (type.isError) {
            const fragment = state.sliceDoc(from, Math.min(to, from + 22))
            add(
              from,
              to,
              fragment
                ? "Unexpected token “" + fragment + "”."
                : "Incomplete syntax. Check brackets and missing values.",
            )
          }
          if (!spec) return
          if (type.name === "MemberExpression") {
            const match = /^(order|Math)\.([A-Za-z_$][\w$]*)$/.exec(state.sliceDoc(from, to))
            const choices = match?.[1] === "order" ? fields : math
            const typing =
              match &&
              state.selection.main.head === to &&
              completionStatus(state) &&
              choices.some((f) => f.label.startsWith(match[2]))
            if (match && !typing && !choices.some((f) => f.label === match[2])) {
              add(
                to - match[2].length,
                to,
                match[1] === "order"
                  ? "Unknown Order field. Check order.ts or type order. for suggestions."
                  : "This math function is unavailable in checkout policies.",
              )
            }
          }
          if (
            [
              "ForStatement",
              "WhileStatement",
              "IfStatement",
              "SwitchStatement",
              "TryStatement",
              "ThrowStatement",
              "DoStatement",
            ].includes(type.name)
          )
            add(
              from,
              Math.min(from + 6, to),
              "Checkout policies support const declarations, ternary expressions and a final return.",
            )
          if (type.name === "VariableDeclaration") {
            const text = state.sliceDoc(from, to)
            if (/^(let|var)\b/.test(text)) add(from, from + 3, "Use const for checkout policy values.")
            const match = /^const\s+baseMs\s*=\s*(\d+)\s*;?$/.exec(text)
            if (match && Number(match[1]) < 200)
              add(
                from,
                to,
                "A 200 ms authorization could time out. Replay the carts before submitting.",
                "warning",
              )
          }
        },
      })
      if (spec) {
        const source = doc.toString()
        if (!new RegExp("\\bexport\\s+function\\s+" + spec + "\\s*\\(").test(source))
          add(
            0,
            Math.min(doc.line(1).to, 60),
            "Keep the exported " + spec + " function required by checkout.",
          )
        if (doc.length > 8192) add(8192, doc.length, "Policy files are limited to 8,192 characters.")
      }
      return lines
    },
    { delay: 320, needsRefresh: (u) => completionStatus(u.startState) !== completionStatus(u.state) },
  )
}

function currentSelection(view: EditorView) {
  const { from, to } = view.state.selection.main
  return view.state.sliceDoc(from, to)
}
function access(file: string, readOnly: boolean) {
  return [
    EditorState.readOnly.of(readOnly),
    EditorView.editable.of(!readOnly),
    EditorView.contentAttributes.of({
      "aria-label": file + " source",
      "aria-readonly": String(readOnly),
      tabindex: "0",
      spellcheck: "false",
    }),
  ]
}
function newBuffer(
  file: string,
  code: string,
  readOnly: boolean,
  mode: Compartment,
  callbacks: React.RefObject<Props>,
) {
  const markup = /\.(md|mdx|markdown)$/i.test(file)
  const ask = (view: EditorView) => {
    callbacks.current.onAsk?.(currentSelection(view))
    return true
  }
  const suggest = (view: EditorView) => !view.state.readOnly && !markup && startCompletion(view)
  return EditorState.create({
    doc: code,
    extensions: [
      mode.of(access(file, readOnly)),
      dark,
      history(),
      lineNumbers(),
      highlightActiveLineGutter(),
      highlightSpecialChars(),
      drawSelection(),
      dropCursor(),
      rectangularSelection(),
      highlightActiveLine(),
      highlightSelectionMatches(),
      indentOnInput(),
      indentUnit.of("  "),
      EditorState.tabSize.of(2),
      bracketMatching(),
      closeBrackets(),
      foldGutter(),
      search({ top: true }),
      syntaxHighlighting(colors),
      markup
        ? [markdown(), EditorView.lineWrapping]
        : [
            javascript({ typescript: /\.[cm]?tsx?$/i.test(file), jsx: /\.[jt]sx$/i.test(file) }),
            autocompletion({
              override: [localComplete],
              activateOnTypingDelay: 90,
              defaultKeymap: false,
              maxRenderedOptions: 9,
              interactionDelay: 0,
            }),
            ghosts,
            lintGutter(),
            diagnostics(file),
          ],
      Prec.highest(
        keymap.of([
          { key: "Mod-i", run: ask },
          { key: "Mod-l", run: ask },
          {
            key: "Mod-Enter",
            run: () => {
              callbacks.current.onRun?.()
              return true
            },
          },
          {
            key: "Mod-s",
            run: () => {
              callbacks.current.onSave?.()
              return true
            },
          },
          { key: "Ctrl-Space", run: suggest },
          {
            key: "Escape",
            run: (view) => {
              if (!view.plugin(ghosts)?.text) return false
              closeCompletion(view)
              view.dispatch({ effects: hideGhost.of(null) })
              return true
            },
          },
          {
            key: "Tab",
            run: (view) => {
              if (view.state.readOnly) return false
              if (hasNextSnippetField(view.state)) return nextSnippetField(view)
              if (!view.state.selection.main.empty) return indentMore(view)
              const text = view.plugin(ghosts)?.text
              const picked = selectedCompletion(view.state)
              if (
                completionStatus(view.state) === "active" &&
                picked &&
                (!text || !picked.apply) &&
                acceptCompletion(view)
              )
                return true
              if (text) {
                view.dispatch({
                  ...view.state.replaceSelection(text),
                  userEvent: "input.complete",
                  scrollIntoView: true,
                })
                closeCompletion(view)
                return true
              }
              const cursor = view.state.selection.main.head
              const column = cursor - view.state.doc.lineAt(cursor).from
              view.dispatch({
                ...view.state.replaceSelection(" ".repeat(2 - (column % 2))),
                userEvent: "input.indent",
                scrollIntoView: true,
              })
              return true
            },
            shift: (view) =>
              !view.state.readOnly &&
              (hasPrevSnippetField(view.state) ? prevSnippetField(view) : indentLess(view)),
          },
        ]),
      ),
      keymap.of([
        ...closeBracketsKeymap,
        ...completionKeymap,
        ...searchKeymap,
        ...historyKeymap,
        ...foldKeymap,
        ...lintKeymap,
        ...defaultKeymap,
      ]),
      EditorView.updateListener.of((u) => {
        if (u.docChanged && !u.transactions.some((tr) => tr.annotation(external)))
          callbacks.current.onChange?.(u.state.doc.toString())
        if (u.selectionSet || u.docChanged) report(u.view, callbacks.current)
      }),
    ],
  })
}

function report(view: EditorView, callbacks: Callbacks) {
  const pos = view.state.selection.main.head,
    line = view.state.doc.lineAt(pos)
  callbacks.onSelection?.(currentSelection(view))
  callbacks.onCursor?.({ line: line.number, column: pos - line.from + 1 })
}
function applyChange(view: EditorView, next: string) {
  const previous = view.state.doc.toString()
  if (previous === next) return
  let from = 0,
    end = 0
  const max = Math.min(previous.length, next.length)
  while (from < max && previous[from] === next[from]) from++
  while (end < max - from && previous[previous.length - 1 - end] === next[next.length - 1 - end]) end++
  view.dispatch({
    changes: { from, to: previous.length - end, insert: next.slice(from, next.length - end) },
    annotations: [
      external.of(true),
      isolateHistory.of("full"),
      Transaction.addToHistory.of(!view.state.readOnly),
    ],
  })
}

export function Editor(props: Props) {
  const { file, code, readOnly = false, editorRef } = props
  const host = useRef<HTMLDivElement>(null),
    callbacks = useRef(props)
  const instance = useRef<EditorView | null>(null),
    active = useRef(file),
    mode = useRef(new Compartment())
  const buffers = useRef(new Map<string, { state: EditorState; top: number; left: number }>())
  useLayoutEffect(() => {
    callbacks.current = props
  })
  useLayoutEffect(() => {
    const current = callbacks.current
    const view = new EditorView({
      parent: host.current!,
      state: newBuffer(current.file, current.code, !!current.readOnly, mode.current, callbacks),
    })
    active.current = current.file
    instance.current = view
    report(view, current)
    return () => {
      view.destroy()
      instance.current = null
      buffers.current.clear()
    }
  }, [])
  useLayoutEffect(() => {
    const view = instance.current!
    const changed = active.current !== file
    const buffer = changed ? buffers.current.get(file) : undefined
    if (changed) {
      closeCompletion(view)
      buffers.current.set(active.current, {
        state: view.state,
        top: view.scrollDOM.scrollTop,
        left: view.scrollDOM.scrollLeft,
      })
      active.current = file
      view.setState(buffer?.state || newBuffer(file, code, readOnly, mode.current, callbacks))
    }
    if (view.state.readOnly !== readOnly)
      view.dispatch({ effects: mode.current.reconfigure(access(file, readOnly)) })
    applyChange(view, code)
    if (changed) {
      view.scrollDOM.scrollTop = buffer?.top ?? 0
      view.scrollDOM.scrollLeft = buffer?.left ?? 0
      report(view, callbacks.current)
    }
  }, [file, code, readOnly])
  useLayoutEffect(() => {
    if (!editorRef) return
    const view = instance.current!
    const selectRange = (anchor: number, head = anchor) => {
      view.dispatch({
        selection: { anchor, head },
        effects: EditorView.scrollIntoView(anchor, { y: "center" }),
      })
      view.focus()
    }
    editorRef.current = {
      goto(line) {
        const n = Math.max(1, Math.min(view.state.doc.lines, Math.floor(line) || 1))
        selectRange(view.state.doc.line(n).from)
      },
      insert(text) {
        if (view.state.readOnly) return
        view.dispatch({
          ...view.state.replaceSelection(text),
          scrollIntoView: true,
          userEvent: "input",
          annotations: isolateHistory.of("full"),
        })
        view.focus()
      },
      undo: () => !view.state.readOnly && undo(view),
      redo: () => !view.state.readOnly && redo(view),
      focus: () => view.focus(),
      find: () => {
        openSearchPanel(view)
      },
      select(text) {
        const pos = view.state.doc.toString().indexOf(text)
        if (!text || pos < 0) return false
        selectRange(pos, pos + text.length)
        return true
      },
      suggest() {
        view.focus()
        if (!view.state.readOnly && !/\.md$/i.test(callbacks.current.file)) startCompletion(view)
      },
    }
    return () => {
      editorRef.current = null
    }
  }, [editorRef])
  return <div className="oc-editor" ref={host} />
}
