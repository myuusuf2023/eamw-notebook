import { useState, useEffect, useRef } from 'react'

// ── localStorage (notes) ──────────────────────────────────────────────────────
const STORAGE_KEY = 'eamw_saved_notes'
function loadNotes() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [] } catch { return [] }
}
function saveNotesToStorage(notes) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(notes))
}

// ── IndexedDB (documents) ─────────────────────────────────────────────────────
const DB_NAME = 'eamw_notebook_db'
const DOC_STORE = 'documents'

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = e => {
      const db = e.target.result
      if (!db.objectStoreNames.contains(DOC_STORE)) {
        db.createObjectStore(DOC_STORE, { keyPath: 'id' })
      }
    }
    req.onsuccess = e => resolve(e.target.result)
    req.onerror = e => reject(e.target.error)
  })
}
async function dbSaveDoc(doc) {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DOC_STORE, 'readwrite')
    tx.objectStore(DOC_STORE).put(doc)
    tx.oncomplete = resolve
    tx.onerror = e => reject(e.target.error)
  })
}
async function dbGetAllDocs() {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DOC_STORE, 'readonly')
    const req = tx.objectStore(DOC_STORE).getAll()
    req.onsuccess = e => resolve(e.target.result.sort((a, b) => b.id - a.id))
    req.onerror = e => reject(e.target.error)
  })
}
async function dbDeleteDoc(id) {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DOC_STORE, 'readwrite')
    tx.objectStore(DOC_STORE).delete(id)
    tx.oncomplete = resolve
    tx.onerror = e => reject(e.target.error)
  })
}

// ── Checklist sections ────────────────────────────────────────────────────────
const sections = [
  {
    title: 'Meeting Notes', icon: '📝',
    items: ['Date & Time', 'Participants', 'Agenda', 'Key Discussion Points', 'Action Items', 'Deadlines']
  },
  {
    title: 'EAMW Development Tasks', icon: '⚙️',
    items: ['Frontend Updates', 'Backend/API', 'MapViewer Improvements', 'Displacement Forecast', 'Data Integration', 'Bug Fixes']
  },
  {
    title: 'Ideas & Future Features', icon: '💡',
    items: ['Visualization Ideas', 'Dashboard Improvements', 'Forecasting Concepts', 'AI & Analytics', 'User Experience Enhancements']
  },
  {
    title: 'Important Links', icon: '🔗',
    items: ['GitHub Repositories', 'MapServer', 'pg_tileserv', 'ICPAC Systems', 'Datasets', 'API Endpoints']
  }
]

// ── Helpers ───────────────────────────────────────────────────────────────────
function formatDate(date) {
  return new Date(date).toLocaleDateString('en-GB', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
  })
}
function formatTime(date) {
  return new Date(date).toLocaleTimeString('en-GB', {
    hour: '2-digit', minute: '2-digit', second: '2-digit'
  })
}
function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
function fileIcon(type) {
  if (type === 'application/pdf') return '📄'
  if (type.startsWith('image/')) return '🖼️'
  if (type.includes('word') || type.includes('document')) return '📝'
  if (type.includes('sheet') || type.includes('excel')) return '📊'
  if (type.includes('presentation') || type.includes('powerpoint')) return '📊'
  return '📎'
}

// ═════════════════════════════════════════════════════════════════════════════
export default function EAMWDigitalNotebook() {
  const [now, setNow] = useState(new Date())
  const [draft, setDraft] = useState('')
  const [noteTitle, setNoteTitle] = useState('')
  const [noteDate, setNoteDate] = useState(() => new Date().toISOString().split('T')[0])
  const [savedNotes, setSavedNotes] = useState(loadNotes)
  const [activeTab, setActiveTab] = useState('write')
  const [searchQuery, setSearchQuery] = useState('')
  const [saveFlash, setSaveFlash] = useState(false)
  const [expandedNote, setExpandedNote] = useState(null)
  const [deleteConfirm, setDeleteConfirm] = useState(null)
  const [autoSaved, setAutoSaved] = useState(false)
  const autoSaveTimer = useRef(null)

  // Live clock
  useEffect(() => {
    const tick = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(tick)
  }, [])

  // Auto-save draft every 30s
  useEffect(() => {
    if (!draft.trim()) return
    clearTimeout(autoSaveTimer.current)
    autoSaveTimer.current = setTimeout(() => {
      localStorage.setItem('eamw_draft', JSON.stringify({ title: noteTitle, body: draft }))
      setAutoSaved(true)
      setTimeout(() => setAutoSaved(false), 2000)
    }, 30000)
    return () => clearTimeout(autoSaveTimer.current)
  }, [draft, noteTitle])

  // Restore unsaved draft
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('eamw_draft'))
      if (saved?.body) { setDraft(saved.body); setNoteTitle(saved.title || '') }
    } catch {}
  }, [])

  function handleSave() {
    if (!draft.trim()) return
    const today = new Date().toISOString().split('T')[0]
    const note = {
      id: Date.now(),
      title: noteTitle.trim() || `Note — ${formatDate(noteDate)}`,
      body: draft,
      noteDate,
      savedAt: new Date().toISOString(),
      backdated: noteDate < today
    }
    const updated = [note, ...savedNotes]
    setSavedNotes(updated)
    saveNotesToStorage(updated)
    setDraft(''); setNoteTitle('')
    setNoteDate(new Date().toISOString().split('T')[0])
    localStorage.removeItem('eamw_draft')
    setSaveFlash(true)
    setTimeout(() => setSaveFlash(false), 2000)
    setActiveTab('history')
  }

  function handleDeleteNote(id) {
    const updated = savedNotes.filter(n => n.id !== id)
    setSavedNotes(updated)
    saveNotesToStorage(updated)
    setDeleteConfirm(null)
    if (expandedNote === id) setExpandedNote(null)
  }

  const filteredNotes = savedNotes.filter(n =>
    n.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    n.body.toLowerCase().includes(searchQuery.toLowerCase())
  )
  const groupedNotes = filteredNotes
    .slice()
    .sort((a, b) => (b.noteDate || b.savedAt).localeCompare(a.noteDate || a.savedAt))
    .reduce((acc, note) => {
      const day = formatDate(note.noteDate || note.savedAt)
      if (!acc[day]) acc[day] = []
      acc[day].push(note)
      return acc
    }, {})

  return (
    <div className="min-h-screen bg-slate-950 text-white p-6">
      <div className="max-w-7xl mx-auto">

        {/* Header */}
        <div className="bg-gradient-to-r from-cyan-600 to-blue-700 rounded-3xl p-8 shadow-2xl mb-8">
          <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-6">
            <div>
              <h1 className="text-5xl font-bold mb-3 tracking-wide">EAMW Digital Notebook</h1>
              <p className="text-lg text-slate-100 max-w-2xl leading-relaxed">
                Personal workspace for East Africa Mobility Watch — meeting notes, development tasks,
                displacement analysis ideas, and system planning.
              </p>
            </div>
            <div className="bg-white/10 backdrop-blur-sm border border-white/20 rounded-2xl p-5 min-w-[220px] text-right flex-shrink-0">
              <p className="text-xs text-slate-300 uppercase tracking-widest mb-1">Current Date & Time</p>
              <p className="text-3xl font-mono font-bold tabular-nums">{formatTime(now)}</p>
              <p className="text-sm text-slate-200 mt-1">{formatDate(now)}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-8">
            {[
              { label: 'Project', value: 'EAMW' },
              { label: 'Focus', value: 'Displacement' },
              { label: 'Stack', value: 'React + GIS' },
              { label: 'Saved Notes', value: savedNotes.length }
            ].map(({ label, value }) => (
              <div key={label} className="bg-white/10 backdrop-blur-sm rounded-2xl p-4 border border-white/10">
                <h3 className="text-sm text-slate-200">{label}</h3>
                <p className="font-semibold text-lg">{value}</p>
              </div>
            ))}
          </div>
        </div>

        {/* System Tiers */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold text-slate-100">🏗️ System Development Tiers</h2>
            <span className="text-xs text-slate-500">2 tiers · 1 active</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">

            {/* Tier 1 — Monitoring */}
            <div className="relative bg-slate-900 border border-cyan-500/30 rounded-3xl p-6 shadow-2xl overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-br from-cyan-500/8 via-transparent to-transparent rounded-3xl pointer-events-none" />
              <div className="absolute -top-10 -right-10 w-40 h-40 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
              <div className="relative">
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <span className="text-xs font-semibold text-cyan-500 uppercase tracking-widest">Tier 1</span>
                    <div className="flex items-center gap-2.5 mt-1.5">
                      <span className="relative flex h-2.5 w-2.5 flex-shrink-0">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-green-500" />
                      </span>
                      <h3 className="text-2xl font-black text-white tracking-tight">Monitoring</h3>
                    </div>
                  </div>
                  <span className="text-4xl">📡</span>
                </div>
                <p className="text-sm text-slate-400 leading-relaxed mb-6">
                  Real-time displacement tracking, data ingestion, MapViewer &amp; dashboards
                </p>
                <div className="flex items-end gap-1.5 mb-4">
                  <span className="text-6xl font-black text-cyan-400 leading-none tabular-nums">90</span>
                  <span className="text-2xl font-bold text-cyan-500 mb-1">%</span>
                  <span className="text-sm text-slate-400 mb-1.5 ml-1">complete</span>
                </div>
                <div className="w-full bg-slate-800 rounded-full h-3 overflow-hidden">
                  <div className="h-3 rounded-full w-[90%] bg-gradient-to-r from-cyan-500 to-teal-400 relative">
                    <div className="absolute inset-0 bg-white/20 rounded-full animate-pulse" />
                  </div>
                </div>
                <div className="flex items-center gap-2 mt-4">
                  <span className="bg-green-500/15 text-green-400 text-xs font-semibold px-3 py-1 rounded-full border border-green-500/20">
                    ● In Progress
                  </span>
                  <span className="bg-cyan-500/10 text-cyan-400 text-xs px-3 py-1 rounded-full border border-cyan-500/20">
                    Active
                  </span>
                </div>
              </div>
            </div>

            {/* Tier 2 — Forecasting */}
            <div className="relative bg-slate-900 border border-purple-500/20 rounded-3xl p-6 shadow-2xl overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-br from-purple-500/5 via-transparent to-transparent rounded-3xl pointer-events-none" />
              <div className="absolute -top-10 -right-10 w-40 h-40 bg-purple-500/8 rounded-full blur-3xl pointer-events-none" />
              <div className="relative">
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <span className="text-xs font-semibold text-purple-400 uppercase tracking-widest">Tier 2</span>
                    <div className="flex items-center gap-2.5 mt-1.5">
                      <span className="relative flex h-2.5 w-2.5 flex-shrink-0">
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-slate-600" />
                      </span>
                      <h3 className="text-2xl font-black text-slate-400 tracking-tight">Forecasting</h3>
                    </div>
                  </div>
                  <span className="text-4xl opacity-40">🔮</span>
                </div>
                <p className="text-sm text-slate-500 leading-relaxed mb-6">
                  Displacement prediction models, climate integration &amp; forecast visualisation
                </p>
                <div className="flex items-end gap-1.5 mb-4">
                  <span className="text-6xl font-black text-slate-700 leading-none tabular-nums">0</span>
                  <span className="text-2xl font-bold text-slate-700 mb-1">%</span>
                  <span className="text-sm text-slate-600 mb-1.5 ml-1">complete</span>
                </div>
                <div className="w-full bg-slate-800 rounded-full h-3 overflow-hidden">
                  <div className="h-3 rounded-full w-0 bg-slate-700" />
                </div>
                <div className="flex items-center gap-2 mt-4">
                  <span className="bg-slate-700/50 text-slate-500 text-xs font-semibold px-3 py-1 rounded-full border border-slate-700">
                    ○ Not Started
                  </span>
                  <span className="bg-purple-500/10 text-purple-400/70 text-xs px-3 py-1 rounded-full border border-purple-500/20">
                    Planned
                  </span>
                </div>
              </div>
            </div>

          </div>
        </div>

        {/* Main Tabbed Panel */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl shadow-xl mb-8 overflow-hidden">
          <div className="flex border-b border-slate-800">
            {[
              { key: 'write', label: '✏️ Write Note' },
              { key: 'history', label: `📚 Saved Notes${savedNotes.length ? ` (${savedNotes.length})` : ''}` },
              { key: 'docs', label: '📁 Documents' }
            ].map(tab => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`flex-1 py-4 text-sm font-semibold tracking-wide transition-colors ${
                  activeTab === tab.key
                    ? 'bg-slate-800 text-cyan-400 border-b-2 border-cyan-500'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* ── Write Tab ── */}
          {activeTab === 'write' && (
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <h2 className="text-2xl font-bold">📌 Quick Notes</h2>
                  {autoSaved && (
                    <span className="text-xs text-green-400 bg-green-400/10 px-2 py-1 rounded-full">
                      Draft auto-saved
                    </span>
                  )}
                </div>
                <span className="text-xs text-slate-500 font-mono">{formatDate(now)}</span>
              </div>
              <div className="flex gap-3 mb-3">
                <input
                  type="text"
                  value={noteTitle}
                  onChange={e => setNoteTitle(e.target.value)}
                  placeholder="Note title (optional)..."
                  className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
                <div className="flex flex-col items-end gap-0.5">
                  <input
                    type="date"
                    value={noteDate}
                    max={new Date().toISOString().split('T')[0]}
                    onChange={e => setNoteDate(e.target.value)}
                    className="bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-cyan-500 cursor-pointer"
                  />
                  {noteDate < new Date().toISOString().split('T')[0] && (
                    <span className="text-xs text-amber-400">backdating to {noteDate}</span>
                  )}
                </div>
              </div>
              <textarea
                value={draft}
                onChange={e => setDraft(e.target.value)}
                className="w-full h-52 bg-slate-950 border border-slate-700 rounded-2xl p-5 text-base focus:outline-none focus:ring-2 focus:ring-cyan-500 resize-none"
                placeholder="Write your meeting notes, ideas, tasks, bugs, discussions, or important EAMW updates here..."
              />
              <div className="flex items-center justify-between mt-4">
                <span className="text-xs text-slate-500">
                  {draft.length} characters{draft.trim() ? ' · Draft auto-saves every 30s' : ''}
                </span>
                <div className="flex gap-3">
                  {draft.trim() && (
                    <button
                      onClick={() => { setDraft(''); setNoteTitle(''); localStorage.removeItem('eamw_draft') }}
                      className="px-4 py-2 text-sm text-slate-400 hover:text-white border border-slate-700 rounded-xl transition-colors"
                    >
                      Clear
                    </button>
                  )}
                  <button
                    onClick={handleSave}
                    disabled={!draft.trim()}
                    className={`px-6 py-2 text-sm font-semibold rounded-xl transition-all ${
                      saveFlash ? 'bg-green-500 text-white'
                        : draft.trim() ? 'bg-cyan-600 hover:bg-cyan-500 text-white'
                        : 'bg-slate-800 text-slate-600 cursor-not-allowed'
                    }`}
                  >
                    {saveFlash ? '✓ Saved!' : '💾 Save Note'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ── History Tab ── */}
          {activeTab === 'history' && (
            <div className="p-6">
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-2xl font-bold">📚 Note History</h2>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search notes..."
                  className="bg-slate-950 border border-slate-700 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500 w-52"
                />
              </div>
              {Object.keys(groupedNotes).length === 0 ? (
                <div className="text-center py-16 text-slate-500">
                  <p className="text-5xl mb-4">📭</p>
                  <p className="text-lg">{searchQuery ? 'No notes match your search.' : 'No saved notes yet.'}</p>
                  {!searchQuery && (
                    <button onClick={() => setActiveTab('write')} className="mt-4 text-cyan-400 hover:underline text-sm">
                      Write your first note →
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-8 max-h-[600px] overflow-y-auto pr-1">
                  {Object.entries(groupedNotes).map(([day, notes]) => (
                    <div key={day}>
                      <p className="text-xs text-cyan-400 font-semibold uppercase tracking-widest mb-3 sticky top-0 bg-slate-900 py-1">
                        {day}
                      </p>
                      <div className="space-y-3">
                        {notes.map(note => (
                          <div key={note.id} className="bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden hover:border-slate-600 transition-colors">
                            <div
                              className="flex items-center justify-between px-5 py-4 cursor-pointer"
                              onClick={() => setExpandedNote(expandedNote === note.id ? null : note.id)}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="text-slate-400 flex-shrink-0">{expandedNote === note.id ? '▾' : '▸'}</span>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <p className="font-semibold text-white truncate">{note.title}</p>
                                    {note.backdated && (
                                      <span className="text-xs bg-amber-500/15 text-amber-400 border border-amber-500/25 px-2 py-0.5 rounded-full flex-shrink-0">backdated</span>
                                    )}
                                  </div>
                                  <p className="text-xs text-slate-500 mt-0.5">Saved at {formatTime(note.savedAt)}</p>
                                </div>
                              </div>
                              <div className="flex items-center gap-2 flex-shrink-0 ml-4">
                                {deleteConfirm === note.id ? (
                                  <>
                                    <button onClick={e => { e.stopPropagation(); handleDeleteNote(note.id) }} className="text-xs px-3 py-1 bg-red-600 hover:bg-red-500 rounded-lg text-white">Confirm</button>
                                    <button onClick={e => { e.stopPropagation(); setDeleteConfirm(null) }} className="text-xs px-3 py-1 bg-slate-700 rounded-lg text-white">Cancel</button>
                                  </>
                                ) : (
                                  <button onClick={e => { e.stopPropagation(); setDeleteConfirm(note.id) }} className="text-slate-600 hover:text-red-400 transition-colors text-xl px-2" title="Delete">×</button>
                                )}
                              </div>
                            </div>
                            {expandedNote === note.id && (
                              <div className="px-5 pb-5 border-t border-slate-800">
                                <pre className="mt-4 text-sm text-slate-300 whitespace-pre-wrap font-sans leading-relaxed">{note.body}</pre>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── Documents Tab ── */}
          {activeTab === 'docs' && <DocumentsTab />}
        </div>

        {/* Checklist Sections */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {sections.map((section, index) => (
            <ChecklistSection key={index} section={section} />
          ))}
        </div>

        {/* Technical Reference */}
        <div className="mt-8 bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl">
          <h2 className="text-3xl font-bold mb-6">🛰️ EAMW Technical Reference</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[
              { title: 'Frontend', items: ['React', 'MapLibre', 'Recharts', 'Tailwind CSS'] },
              { title: 'Backend', items: ['Django', 'PostgreSQL/PostGIS', 'pg_tileserv', 'Docker'] },
              { title: 'Data Sources', items: ['IDMC', 'IOM DTM', 'PRMN Somalia', 'Climate Forecasts'] }
            ].map(({ title, items }) => (
              <div key={title} className="bg-slate-950 border border-slate-800 rounded-2xl p-5">
                <h3 className="text-cyan-400 text-xl font-semibold mb-3">{title}</h3>
                <ul className="space-y-2 text-slate-300 text-sm">
                  {items.map(item => <li key={item}>• {item}</li>)}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-10 text-center text-slate-500 text-sm pb-8">
          Designed for Mohamed Yusuf Ali • ICPAC • East Africa Mobility Watch
        </div>
      </div>
    </div>
  )
}

// ═════════════════════════════════════════════════════════════════════════════
function DocumentsTab() {
  const [docs, setDocs] = useState([])
  const [uploading, setUploading] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [deleteConfirm, setDeleteConfirm] = useState(null)
  const [docSearch, setDocSearch] = useState('')
  const [docNote, setDocNote] = useState({})      // id → description text
  const [editingDesc, setEditingDesc] = useState(null)
  const fileRef = useRef()

  useEffect(() => {
    dbGetAllDocs().then(setDocs).catch(() => {})
  }, [])

  async function handleFiles(files) {
    setUploading(true)
    for (const file of files) {
      const buffer = await file.arrayBuffer()
      const doc = {
        id: Date.now() + Math.random(),
        name: file.name,
        type: file.type || 'application/octet-stream',
        size: file.size,
        uploadedAt: new Date().toISOString(),
        description: '',
        data: buffer
      }
      await dbSaveDoc(doc)
    }
    const updated = await dbGetAllDocs()
    setDocs(updated)
    setUploading(false)
  }

  function onDrop(e) {
    e.preventDefault()
    setDragOver(false)
    const files = Array.from(e.dataTransfer.files)
    if (files.length) handleFiles(files)
  }

  function openDoc(doc) {
    const blob = new Blob([doc.data], { type: doc.type })
    const url = URL.createObjectURL(blob)
    window.open(url, '_blank')
  }

  function downloadDoc(doc) {
    const blob = new Blob([doc.data], { type: doc.type })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = doc.name; a.click()
    URL.revokeObjectURL(url)
  }

  async function handleDelete(id) {
    await dbDeleteDoc(id)
    setDocs(prev => prev.filter(d => d.id !== id))
    setDeleteConfirm(null)
  }

  async function saveDescription(doc) {
    const updated = { ...doc, description: docNote[doc.id] ?? doc.description }
    await dbSaveDoc(updated)
    setDocs(prev => prev.map(d => d.id === doc.id ? updated : d))
    setEditingDesc(null)
  }

  const filtered = docs.filter(d =>
    d.name.toLowerCase().includes(docSearch.toLowerCase()) ||
    (d.description || '').toLowerCase().includes(docSearch.toLowerCase())
  )

  const grouped = filtered.reduce((acc, doc) => {
    const day = formatDate(doc.uploadedAt)
    if (!acc[day]) acc[day] = []
    acc[day].push(doc)
    return acc
  }, {})

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-2xl font-bold">📁 Concept Documents</h2>
        <input
          type="text"
          value={docSearch}
          onChange={e => setDocSearch(e.target.value)}
          placeholder="Search documents..."
          className="bg-slate-950 border border-slate-700 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500 w-52"
        />
      </div>

      {/* Drop Zone */}
      <div
        onDragOver={e => { e.preventDefault(); setDragOver(true) }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        onClick={() => fileRef.current?.click()}
        className={`border-2 border-dashed rounded-2xl p-10 text-center cursor-pointer transition-all mb-6 ${
          dragOver
            ? 'border-cyan-400 bg-cyan-400/10'
            : 'border-slate-700 hover:border-slate-500 bg-slate-950'
        }`}
      >
        <input
          ref={fileRef}
          type="file"
          multiple
          className="hidden"
          accept=".pdf,.png,.jpg,.jpeg,.gif,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.md"
          onChange={e => { if (e.target.files.length) handleFiles(Array.from(e.target.files)) }}
        />
        {uploading ? (
          <p className="text-cyan-400 font-semibold text-lg">Saving document...</p>
        ) : (
          <>
            <p className="text-5xl mb-3">📂</p>
            <p className="text-slate-300 font-semibold text-lg mb-1">
              Drop your PDF or file here, or click to browse
            </p>
            <p className="text-slate-500 text-sm">
              PDF, images, Word, Excel, PowerPoint, text — any file type
            </p>
          </>
        )}
      </div>

      {/* Document List */}
      {Object.keys(grouped).length === 0 ? (
        <div className="text-center py-12 text-slate-500">
          <p className="text-5xl mb-4">📭</p>
          <p>{docSearch ? 'No documents match your search.' : 'No documents uploaded yet.'}</p>
        </div>
      ) : (
        <div className="space-y-8 max-h-[500px] overflow-y-auto pr-1">
          {Object.entries(grouped).map(([day, dayDocs]) => (
            <div key={day}>
              <p className="text-xs text-cyan-400 font-semibold uppercase tracking-widest mb-3 sticky top-0 bg-slate-900 py-1">
                {day}
              </p>
              <div className="space-y-3">
                {dayDocs.map(doc => (
                  <div key={doc.id} className="bg-slate-950 border border-slate-800 rounded-2xl p-5 hover:border-slate-600 transition-colors">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-4 min-w-0">
                        <span className="text-3xl flex-shrink-0 mt-0.5">{fileIcon(doc.type)}</span>
                        <div className="min-w-0">
                          <p className="font-semibold text-white truncate">{doc.name}</p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {formatSize(doc.size)} · uploaded {formatTime(doc.uploadedAt)}
                          </p>
                          {/* Description */}
                          {editingDesc === doc.id ? (
                            <div className="mt-3 flex gap-2">
                              <input
                                autoFocus
                                type="text"
                                defaultValue={doc.description}
                                onChange={e => setDocNote(prev => ({ ...prev, [doc.id]: e.target.value }))}
                                placeholder="Add a note about this document..."
                                className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500"
                              />
                              <button onClick={() => saveDescription(doc)} className="text-xs px-3 py-1.5 bg-cyan-600 hover:bg-cyan-500 rounded-lg text-white">Save</button>
                              <button onClick={() => setEditingDesc(null)} className="text-xs px-3 py-1.5 bg-slate-700 rounded-lg text-white">Cancel</button>
                            </div>
                          ) : (
                            <p
                              onClick={() => { setEditingDesc(doc.id); setDocNote(prev => ({ ...prev, [doc.id]: doc.description })) }}
                              className="mt-2 text-sm text-slate-400 italic cursor-pointer hover:text-slate-200 transition-colors"
                            >
                              {doc.description || '+ Add a description or concept note...'}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-shrink-0">
                        <button
                          onClick={() => openDoc(doc)}
                          className="text-xs px-3 py-1.5 bg-cyan-600 hover:bg-cyan-500 rounded-lg text-white font-medium"
                        >
                          Open
                        </button>
                        <button
                          onClick={() => downloadDoc(doc)}
                          className="text-xs px-3 py-1.5 bg-slate-700 hover:bg-slate-600 rounded-lg text-white"
                        >
                          ↓
                        </button>
                        {deleteConfirm === doc.id ? (
                          <>
                            <button onClick={() => handleDelete(doc.id)} className="text-xs px-3 py-1.5 bg-red-600 hover:bg-red-500 rounded-lg text-white">Confirm</button>
                            <button onClick={() => setDeleteConfirm(null)} className="text-xs px-2 py-1.5 bg-slate-700 rounded-lg text-white">✕</button>
                          </>
                        ) : (
                          <button onClick={() => setDeleteConfirm(doc.id)} className="text-slate-600 hover:text-red-400 transition-colors text-xl px-1">×</button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ═════════════════════════════════════════════════════════════════════════════
function ChecklistSection({ section }) {
  const storageKey = `eamw_checks_${section.title}`
  const [checked, setChecked] = useState(() => {
    try { return JSON.parse(localStorage.getItem(storageKey)) || {} } catch { return {} }
  })

  function toggle(item) {
    const updated = { ...checked, [item]: !checked[item] }
    setChecked(updated)
    localStorage.setItem(storageKey, JSON.stringify(updated))
  }

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl hover:border-cyan-500 transition-all duration-300">
      <div className="flex items-center gap-3 mb-5">
        <div className="text-4xl">{section.icon}</div>
        <h2 className="text-2xl font-bold">{section.title}</h2>
      </div>
      <div className="space-y-3">
        {section.items.map((item, i) => (
          <div
            key={i}
            onClick={() => toggle(item)}
            className="flex items-center gap-3 bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 cursor-pointer hover:border-slate-600 transition-colors select-none"
          >
            <input
              type="checkbox"
              checked={!!checked[item]}
              onChange={() => toggle(item)}
              className="w-5 h-5 accent-cyan-500 flex-shrink-0"
              onClick={e => e.stopPropagation()}
            />
            <span className={`text-slate-200 ${checked[item] ? 'line-through text-slate-500' : ''}`}>
              {item}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
