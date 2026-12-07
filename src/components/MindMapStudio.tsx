import { useState, useRef } from 'react'
import { MindMapData, MindMapNode, Subject } from '../types'
import { MindMapIcon, PlusIcon, TrashIcon, ChevronLeftIcon, DownloadIcon } from './Icons'

interface MindMapStudioProps {
  mindMaps: MindMapData[]
  subjects?: Subject[]
  onSaveMindMap: (map: MindMapData) => void
  onDeleteMindMap: (mapId: string) => void
}

const PRESET_COLORS = [
  '#c6ff00', // Electric lime
  '#38bdf8', // Sky blue
  '#ec4899', // Pink
  '#f97316', // Orange
  '#a855f7', // Purple
  '#10b981', // Jade green
  '#f43f5e' // Rose red
]

export function MindMapStudio({ mindMaps, onSaveMindMap, onDeleteMindMap }: MindMapStudioProps) {
  // Currently opened mind map id (null = list view)
  const [activeMapId, setActiveMapId] = useState<string | null>(null)

  // Selected node in editor
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)

  // Canvas zoom & pan
  const [zoom, setZoom] = useState<number>(1)
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 })
  const [isPanning, setIsPanning] = useState<boolean>(false)
  const panStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 })

  // Dragging node state
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null)
  const dragOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 })
  const pinchStartRef = useRef<{ distance: number; zoom: number } | null>(null)

  // Find active map
  const activeMap = mindMaps.find((m) => m.id === activeMapId) || null

  // Create a brand new mind map
  const handleCreateNewMap = () => {
    const newId = `map_${Date.now()}`
    const rootNode: MindMapNode = {
      id: `node_${Date.now()}_root`,
      text: 'Central Topic',
      color: '#c6ff00',
      x: 350,
      y: 260,
      parentId: null
    }

    const newMap: MindMapData = {
      id: newId,
      title: 'Untitled Mind Map',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      nodes: [rootNode]
    }

    onSaveMindMap(newMap)
    setActiveMapId(newId)
    setSelectedNodeId(rootNode.id)
    setZoom(1)
    setPan({ x: 0, y: 0 })
  }

  // Add child node to selected node
  const handleAddChildNode = () => {
    if (!activeMap || !selectedNodeId) return
    const parent = activeMap.nodes.find((n) => n.id === selectedNodeId)
    if (!parent) return

    // Offset position to the right
    const childId = `node_${Date.now()}`
    const siblingCount = activeMap.nodes.filter((n) => n.parentId === parent.id).length
    const offsetY = (siblingCount - 1) * 70

    const childNode: MindMapNode = {
      id: childId,
      text: 'New Branch',
      color: parent.color || '#38bdf8',
      x: parent.x + 220,
      y: parent.y + offsetY,
      parentId: parent.id
    }

    const updated: MindMapData = {
      ...activeMap,
      updatedAt: Date.now(),
      nodes: [...activeMap.nodes, childNode]
    }

    onSaveMindMap(updated)
    setSelectedNodeId(childId)
  }

  // Add sibling node
  const handleAddSiblingNode = () => {
    if (!activeMap || !selectedNodeId) return
    const current = activeMap.nodes.find((n) => n.id === selectedNodeId)
    if (!current || !current.parentId) return // Root node has no sibling

    const siblingId = `node_${Date.now()}`
    const siblingNode: MindMapNode = {
      id: siblingId,
      text: 'Sibling Topic',
      color: current.color || '#38bdf8',
      x: current.x,
      y: current.y + 80,
      parentId: current.parentId
    }

    const updated: MindMapData = {
      ...activeMap,
      updatedAt: Date.now(),
      nodes: [...activeMap.nodes, siblingNode]
    }

    onSaveMindMap(updated)
    setSelectedNodeId(siblingId)
  }

  // Delete node and all its descendants
  const handleDeleteNode = (nodeId: string) => {
    if (!activeMap) return

    // Find all descendant IDs recursively
    const idsToDelete = new Set<string>()
    const collectDescendants = (id: string) => {
      idsToDelete.add(id)
      const children = activeMap.nodes.filter((n) => n.parentId === id)
      children.forEach((c) => collectDescendants(c.id))
    }
    collectDescendants(nodeId)

    const remainingNodes = activeMap.nodes.filter((n) => !idsToDelete.has(n.id))
    if (remainingNodes.length === 0) {
      // Don't leave completely empty, recreate root if all deleted
      const rootNode: MindMapNode = {
        id: `node_${Date.now()}_root`,
        text: 'Central Topic',
        color: '#c6ff00',
        x: 350,
        y: 260,
        parentId: null
      }
      remainingNodes.push(rootNode)
    }

    const updated: MindMapData = {
      ...activeMap,
      updatedAt: Date.now(),
      nodes: remainingNodes
    }

    onSaveMindMap(updated)
    setSelectedNodeId(null)
  }

  // Update node text
  const handleUpdateNodeText = (nodeId: string, text: string) => {
    if (!activeMap) return
    const updatedNodes = activeMap.nodes.map((n) => (n.id === nodeId ? { ...n, text } : n))
    onSaveMindMap({
      ...activeMap,
      updatedAt: Date.now(),
      nodes: updatedNodes
    })
  }

  // Update node color
  const handleUpdateNodeColor = (nodeId: string, color: string) => {
    if (!activeMap) return
    const updatedNodes = activeMap.nodes.map((n) => (n.id === nodeId ? { ...n, color } : n))
    onSaveMindMap({
      ...activeMap,
      updatedAt: Date.now(),
      nodes: updatedNodes
    })
  }

  // Rename map title
  const handleRenameTitle = (newTitle: string) => {
    if (!activeMap) return
    onSaveMindMap({
      ...activeMap,
      title: newTitle || 'Untitled Mind Map',
      updatedAt: Date.now()
    })
  }

  // Dragging node logic
  const handleNodeMouseDown = (e: React.MouseEvent, node: MindMapNode) => {
    e.stopPropagation()
    setSelectedNodeId(node.id)
    setDraggingNodeId(node.id)
    dragOffsetRef.current = {
      x: e.clientX / zoom - node.x,
      y: e.clientY / zoom - node.y
    }
  }

  const handleMouseMove = (e: React.MouseEvent) => {
    if (draggingNodeId && activeMap) {
      const newX = e.clientX / zoom - dragOffsetRef.current.x
      const newY = e.clientY / zoom - dragOffsetRef.current.y
      const updatedNodes = activeMap.nodes.map((n) =>
        n.id === draggingNodeId ? { ...n, x: Math.round(newX), y: Math.round(newY) } : n
      )
      onSaveMindMap({
        ...activeMap,
        nodes: updatedNodes
      })
    } else if (isPanning) {
      setPan({
        x: e.clientX - panStartRef.current.x,
        y: e.clientY - panStartRef.current.y
      })
    }
  }

  const handleMouseUp = () => {
    setDraggingNodeId(null)
    setIsPanning(false)
  }

  // Canvas Pan logic
  const handleCanvasMouseDown = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget || (e.target as HTMLElement).tagName === 'svg') {
      setIsPanning(true)
      panStartRef.current = {
        x: e.clientX - pan.x,
        y: e.clientY - pan.y
      }
      setSelectedNodeId(null)
    }
  }

  // Touch support for phone/tablet pan, pinch-zoom, and node drag
  const handleNodeTouchStart = (e: React.TouchEvent, node: MindMapNode) => {
    if (e.touches.length !== 1) return
    e.stopPropagation()
    const touch = e.touches[0]
    setSelectedNodeId(node.id)
    setDraggingNodeId(node.id)
    dragOffsetRef.current = {
      x: touch.clientX / zoom - node.x,
      y: touch.clientY / zoom - node.y
    }
  }

  const handleCanvasTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX
      const dy = e.touches[0].clientY - e.touches[1].clientY
      pinchStartRef.current = {
        distance: Math.hypot(dx, dy),
        zoom
      }
      setIsPanning(false)
      setDraggingNodeId(null)
      return
    }
    if (e.touches.length === 1) {
      const target = e.target as HTMLElement
      if (target === e.currentTarget || target.tagName === 'svg') {
        const touch = e.touches[0]
        setIsPanning(true)
        panStartRef.current = {
          x: touch.clientX - pan.x,
          y: touch.clientY - pan.y
        }
        setSelectedNodeId(null)
      }
    }
  }

  const handleCanvasTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchStartRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX
      const dy = e.touches[0].clientY - e.touches[1].clientY
      const dist = Math.hypot(dx, dy)
      if (pinchStartRef.current.distance > 0) {
        const nextZoom = Math.min(
          2.5,
          Math.max(0.4, pinchStartRef.current.zoom * (dist / pinchStartRef.current.distance))
        )
        setZoom(nextZoom)
      }
      return
    }
    if (e.touches.length !== 1) return
    const touch = e.touches[0]
    if (draggingNodeId && activeMap) {
      const newX = touch.clientX / zoom - dragOffsetRef.current.x
      const newY = touch.clientY / zoom - dragOffsetRef.current.y
      const updatedNodes = activeMap.nodes.map((n) =>
        n.id === draggingNodeId ? { ...n, x: Math.round(newX), y: Math.round(newY) } : n
      )
      onSaveMindMap({ ...activeMap, nodes: updatedNodes })
    } else if (isPanning) {
      setPan({
        x: touch.clientX - panStartRef.current.x,
        y: touch.clientY - panStartRef.current.y
      })
    }
  }

  const handleCanvasTouchEnd = () => {
    pinchStartRef.current = null
    setDraggingNodeId(null)
    setIsPanning(false)
  }

  const handleExportJSON = async () => {
    if (!activeMap) return
    const content = JSON.stringify(activeMap, null, 2)
    const defaultName = `${activeMap.title.replace(/\s+/g, '_')}_mindmap.json`
    if (window.api?.saveTextFile) {
      await window.api.saveTextFile(defaultName, content)
      return
    }
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(content)
    const dlAnchor = document.createElement('a')
    dlAnchor.setAttribute('href', dataStr)
    dlAnchor.setAttribute('download', defaultName)
    dlAnchor.click()
  }

  return (
    <div className="mindmap-studio-view">
      {/* =========================================================================
          VIEW 1: LIST / GALLERY OF MIND MAPS
          ========================================================================= */}
      {!activeMapId ? (
        <div className="mindmap-gallery-container">
          <div className="mindmap-header-banner">
            <div>
              <h2 className="tasks-hero-title">Mind Maps</h2>
              <p className="tasks-hero-subtitle">
                Organize ideas, concepts, and study outlines on a canvas.
              </p>
            </div>

            <button type="button" className="cinema-pill-btn primary" onClick={handleCreateNewMap}>
              <PlusIcon size={16} />
              <span>Create Mind Map</span>
            </button>
          </div>

          {mindMaps.length === 0 ? (
            <div className="mindmap-empty-state">
              <MindMapIcon size={48} color="var(--text-muted)" />
              <h3>No Mind Maps Created Yet</h3>
              <p>Start building your visual study notes by creating your first mind map.</p>
              <button
                type="button"
                className="cinema-pill-btn primary"
                onClick={handleCreateNewMap}
              >
                <PlusIcon size={16} />
                <span>Create First Mind Map</span>
              </button>
            </div>
          ) : (
            <div className="mindmap-cards-grid">
              {mindMaps.map((map) => (
                <div key={map.id} className="mindmap-card" onClick={() => setActiveMapId(map.id)}>
                  <div className="mm-card-top">
                    <div className="mm-icon-circle">
                      <MindMapIcon size={20} color="var(--accent-primary)" />
                    </div>
                    <button
                      type="button"
                      className="mm-delete-icon-btn"
                      onClick={(e) => {
                        e.stopPropagation()
                        onDeleteMindMap(map.id)
                      }}
                      title="Delete Mind Map"
                    >
                      <TrashIcon size={15} />
                    </button>
                  </div>

                  <h3 className="mm-card-title">{map.title}</h3>
                  <div className="mm-card-meta">
                    <span>
                      {map.nodes.length} {map.nodes.length === 1 ? 'node' : 'nodes'}
                    </span>
                    <span>•</span>
                    <span>Updated {new Date(map.updatedAt).toLocaleDateString()}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* =========================================================================
           VIEW 2: INTERACTIVE MIND MAP EDITOR CANVAS
           ========================================================================= */
        <div
          className="mindmap-canvas-container"
          style={{ touchAction: 'none' }}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseDown={handleCanvasMouseDown}
          onTouchStart={handleCanvasTouchStart}
          onTouchMove={handleCanvasTouchMove}
          onTouchEnd={handleCanvasTouchEnd}
        >
          {/* Top Canvas Bar */}
          <div className="mindmap-editor-bar">
            <div className="bar-left-group">
              <button
                type="button"
                className="cinema-pill-btn secondary"
                onClick={() => setActiveMapId(null)}
                title="Back to mind map gallery"
              >
                <ChevronLeftIcon size={15} />
                <span>Gallery</span>
              </button>

              <input
                type="text"
                value={activeMap?.title || ''}
                onChange={(e) => handleRenameTitle(e.target.value)}
                className="mindmap-title-input"
                placeholder="Mind Map Title..."
              />
            </div>

            <div className="bar-right-group">
              {/* Zoom Controls */}
              <div className="zoom-controls-cluster">
                <button
                  type="button"
                  className="zoom-btn"
                  onClick={() => setZoom((z) => Math.max(0.4, z - 0.15))}
                  title="Zoom out"
                >
                  -
                </button>
                <span className="zoom-label">{Math.round(zoom * 100)}%</span>
                <button
                  type="button"
                  className="zoom-btn"
                  onClick={() => setZoom((z) => Math.min(2.5, z + 0.15))}
                  title="Zoom in"
                >
                  +
                </button>
                <button
                  type="button"
                  className="zoom-btn reset"
                  onClick={() => {
                    setZoom(1)
                    setPan({ x: 0, y: 0 })
                  }}
                  title="Reset view"
                >
                  100%
                </button>
              </div>

              <button
                type="button"
                className="cinema-pill-btn secondary"
                onClick={handleExportJSON}
                title="Export Mind Map JSON"
              >
                <DownloadIcon size={15} />
                <span>Export</span>
              </button>
            </div>
          </div>

          {/* Canvas Viewport with transform */}
          <div
            className="mindmap-svg-viewport"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: '0 0'
            }}
          >
            {/* SVG Connecting Lines between parent and child nodes */}
            <svg className="mindmap-connections-svg">
              {activeMap?.nodes.map((node) => {
                if (!node.parentId) return null
                const parent = activeMap.nodes.find((p) => p.id === node.parentId)
                if (!parent) return null

                // Calculate bezier curve connection
                const startX = parent.x + 120
                const startY = parent.y + 22
                const endX = node.x
                const endY = node.y + 22
                const deltaX = Math.abs(endX - startX) * 0.5
                const pathD = `M ${startX} ${startY} C ${startX + deltaX} ${startY}, ${endX - deltaX} ${endY}, ${endX} ${endY}`

                return (
                  <path
                    key={`edge_${parent.id}_${node.id}`}
                    d={pathD}
                    fill="none"
                    stroke={node.color || '#38bdf8'}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    opacity="0.65"
                  />
                )
              })}
            </svg>

            {/* Draggable HTML Node Cards */}
            {activeMap?.nodes.map((node) => {
              const isSelected = selectedNodeId === node.id

              return (
                <div
                  key={node.id}
                  className={`mindmap-node-card ${isSelected ? 'selected' : ''}`}
                  style={{
                    left: `${node.x}px`,
                    top: `${node.y}px`,
                    borderColor: isSelected
                      ? node.color || 'var(--accent-primary)'
                      : 'rgba(255, 255, 255, 0.15)'
                  }}
                  onMouseDown={(e) => handleNodeMouseDown(e, node)}
                  onTouchStart={(e) => handleNodeTouchStart(e, node)}
                >
                  <span
                    className="node-color-indicator"
                    style={{ backgroundColor: node.color || '#c6ff00' }}
                  />

                  <input
                    type="text"
                    value={node.text}
                    onChange={(e) => handleUpdateNodeText(node.id, e.target.value)}
                    className="node-text-input"
                    placeholder="Topic name..."
                  />

                  {/* Floating Action Bar above selected node */}
                  {isSelected && (
                    <div className="node-floating-toolbar" onMouseDown={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className="node-action-btn"
                        onClick={handleAddChildNode}
                        title="Add Child Branch"
                      >
                        <PlusIcon size={12} />
                        <span>Child</span>
                      </button>

                      {node.parentId && (
                        <button
                          type="button"
                          className="node-action-btn"
                          onClick={handleAddSiblingNode}
                          title="Add Sibling Node"
                        >
                          <PlusIcon size={12} />
                          <span>Sibling</span>
                        </button>
                      )}

                      {/* Color Palette Chips */}
                      <div className="node-color-chips">
                        {PRESET_COLORS.map((color) => (
                          <span
                            key={color}
                            className={`color-dot ${node.color === color ? 'active' : ''}`}
                            style={{ backgroundColor: color }}
                            onClick={() => handleUpdateNodeColor(node.id, color)}
                          />
                        ))}
                      </div>

                      <button
                        type="button"
                        className="node-action-btn delete"
                        onClick={() => handleDeleteNode(node.id)}
                        title="Delete Node"
                      >
                        <TrashIcon size={12} />
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          <div className="canvas-bottom-hint">
            <span>Drag nodes to move · Drag background to pan · Use + / - to zoom</span>
          </div>
        </div>
      )}
    </div>
  )
}
