import { useEffect, useRef, useState } from 'react'
import {
  AmbientLight, BoxGeometry, BufferGeometry, CanvasTexture, Color, DirectionalLight, EdgesGeometry, GridHelper,
  InstancedMesh, Line, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  Object3D, OrthographicCamera, Raycaster, Scene, SphereGeometry, Sprite, SpriteMaterial, Spherical, SRGBColorSpace,
  Vector2, Vector3, WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { extent, layerCodes, type Cell, type Tensor } from './cnn.ts'

const stops = [-8.1, -4.2, 0, 4.1, 8.2]
const background = '#f5f7fa'
const palette = {
  zero: new Color('#dce4e9'), green: new Color('#08776d'), warm: new Color('#c14a21'),
  ink: new Color('#182837'), white: new Color('#f7fafc'),
}

export function tensorColor(value: number, max: number, monochrome = false) {
  if (monochrome) return palette.white.clone().lerp(palette.ink, Math.min(1, Math.max(0, value)))
  return palette.zero.clone().lerp(value < 0 ? palette.warm : palette.green, Math.min(1, Math.abs(value) / max) ** .48)
}

function nameplate(code: string, shape: string) {
  const paper = document.createElement('canvas')
  paper.width = 400
  paper.height = 132
  const ctx = paper.getContext('2d')!
  ctx.textAlign = 'center'
  ctx.fillStyle = '#263e4c'
  ctx.font = '700 35px system-ui'
  ctx.fillText(code, 200, 53)
  ctx.fillStyle = '#486173'
  ctx.font = '28px Consolas, monospace'
  ctx.fillText(shape, 200, 100)
  const map = new CanvasTexture(paper)
  map.colorSpace = SRGBColorSpace
  const label = new Sprite(new SpriteMaterial({ map, depthTest: false, toneMapped: false }))
  label.scale.set(3, .99, 1)
  return label
}

function createViewer(host: HTMLDivElement, onPick: (cell: Cell) => void) {
  const renderer = new WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio))
  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', 'CNN 三维网格，拖动旋转，滚轮缩放，点击查看格子；键盘方向键旋转')
  host.appendChild(canvas)
  const scene = new Scene()
  scene.background = new Color(background)
  const camera = new OrthographicCamera(-12, 12, 5, -5, .1, 180)
  const orbit = new OrbitControls(camera, canvas)
  orbit.enablePan = false
  orbit.minZoom = .73
  orbit.maxZoom = 3.8
  orbit.minPolarAngle = .45
  orbit.maxPolarAngle = Math.PI / 2.02
  scene.add(new AmbientLight('#ffffff', 1.15))
  const light = new DirectionalLight('#ffffff', 1.15)
  light.position.set(3, 9, 10)
  scene.add(light)
  const floor = new GridHelper(35, 35, '#adbfcb', '#dce5ec')
  floor.position.set(0, -1.54, 7)
  scene.add(floor)
  const box = new BoxGeometry()
  const surface = new MeshLambertMaterial({ color: '#ffffff' })
  const edges = new EdgesGeometry(box)
  const activeOutline = new LineSegments(edges, new LineBasicMaterial({ color: '#b44817' }))
  activeOutline.visible = false
  scene.add(activeOutline)
  const sourceMaterial = new LineBasicMaterial({ color: '#1b6745' })
  const sourceOutlines = Array.from({ length: 9 }, () => {
    const outline = new LineSegments(edges, sourceMaterial)
    outline.visible = false
    scene.add(outline)
    return outline
  })
  const stageMaterial = new MeshLambertMaterial({ color: '#ccd8e2' })
  const activeStageMaterial = new MeshLambertMaterial({ color: '#64a89c' })
  const bases = stops.map(x => {
    const base = new Mesh(box, stageMaterial)
    base.position.set(x, -1.47, .25)
    base.scale.set(3.35, .14, 2.05)
    scene.add(base)
    return base
  })
  const flow = new Line(new BufferGeometry().setFromPoints(stops.map(x => new Vector3(x, -1.31, 0))),
    new LineBasicMaterial({ color: '#7b9e8a' }))
  scene.add(flow)
  const baton = new Mesh(new SphereGeometry(.11, 16, 12), new MeshBasicMaterial({ color: '#c26436' }))
  scene.add(baton)
  let previous = -1
  let frame = 0
  let meshes: InstancedMesh[] = []
  const labels: Sprite[] = []
  const transform = new Object3D()
  const render = () => renderer.render(scene, camera)
  const resize = () => {
    const { clientWidth: width, clientHeight: height } = host
    if (!width || !height) return
    const halfHeight = Math.max(3.85, 11.65 * height / width)
    camera.left = -halfHeight * width / height; camera.right = -camera.left
    camera.top = halfHeight; camera.bottom = -halfHeight
    camera.updateProjectionMatrix()
    renderer.setSize(width, height)
    render()
  }
  const view = (layer?: number) => {
    const x = layer === undefined ? 0 : stops[layer]
    orbit.target.set(x, 0, 0)
    camera.position.set(x + 5.1, 7.2, 24.7)
    camera.zoom = layer === undefined ? 1 : 3
    camera.updateProjectionMatrix()
    orbit.update()
    render()
  }
  const zoom = (scale: number) => {
    camera.zoom = Math.max(orbit.minZoom, Math.min(orbit.maxZoom, camera.zoom * scale))
    camera.updateProjectionMatrix()
    render()
  }
  const nudge = (horizontal: number, vertical: number) => {
    const spherical = new Spherical().setFromVector3(camera.position.clone().sub(orbit.target))
    spherical.theta += horizontal
    spherical.phi = Math.max(orbit.minPolarAngle, Math.min(orbit.maxPolarAngle, spherical.phi + vertical))
    camera.position.copy(orbit.target).add(new Vector3().setFromSpherical(spherical))
    orbit.update()
    render()
  }
  const keyboard = (event: KeyboardEvent) => {
    const turns: Record<string, [number, number]> = {
      ArrowLeft: [-.13, 0], ArrowRight: [.13, 0], ArrowUp: [0, -.08], ArrowDown: [0, .08],
    }
    if (turns[event.key]) nudge(...turns[event.key])
    else if (event.key === '+' || event.key === '=') zoom(1.15)
    else if (event.key === '-') zoom(1 / 1.15)
    else if (event.key === 'Home') view()
    else return
    event.preventDefault()
  }
  const ray = new Raycaster()
  let down = { x: 0, y: 0, id: -1 }
  const chooseStart = (event: PointerEvent) => { down = { x: event.clientX, y: event.clientY, id: event.pointerId } }
  const chooseEnd = (event: PointerEvent) => {
    if (event.pointerId !== down.id || Math.hypot(event.clientX - down.x, event.clientY - down.y) > 6) return
    const rect = canvas.getBoundingClientRect()
    ray.setFromCamera(new Vector2(2 * (event.clientX - rect.left) / rect.width - 1,
      1 - 2 * (event.clientY - rect.top) / rect.height), camera)
    const [hit] = ray.intersectObjects(meshes, false)
    if (hit?.instanceId !== undefined) onPick({ ...hit.object.userData as { layer: number; channel: number }, index: hit.instanceId })
  }
  orbit.addEventListener('change', render)
  canvas.addEventListener('keydown', keyboard)
  canvas.addEventListener('pointerdown', chooseStart)
  canvas.addEventListener('pointerup', chooseEnd)
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  view()
  resize()

  function clearContent() {
    meshes.forEach(mesh => { scene.remove(mesh); mesh.dispose() })
    meshes = []
  }

  const update = (layers: Tensor[], cell: Cell, reverse: boolean, sources: Cell[]) => {
    clearContent()
    activeOutline.visible = false
    sourceOutlines.forEach(outline => { outline.visible = false })
    const sourceGroup = sources[0]
    const outlineByIndex = new Map(sources.map(({ index }, i) => [index, sourceOutlines[i]]))
    layers.forEach((layer, layerIndex) => {
      const focused = layerIndex === cell.layer
      const sourceLayer = sourceGroup?.layer === layerIndex
      const output = layerIndex === layers.length - 1
      const x = stops[layerIndex]
      const scale = layer.width > 4 ? .342 : .49
      const max = extent(layer)
      const foremost = focused ? cell.channel : sourceLayer ? sourceGroup.channel : undefined
      const channels = layer.planes.map((_, i) => i).filter(i => i !== foremost)
      if (foremost !== undefined) channels.push(foremost)
      channels.forEach((channel, order) => {
        const plane = layer.planes[channel]
        const distance = order - (channels.length - 1)
        const mesh = new InstancedMesh(box, surface, plane.length)
        mesh.userData = { layer: layerIndex, channel }
        plane.forEach((value, index) => {
          if (output) {
            const bar = .08 + Math.abs(value) * 2.5
            transform.position.set(x + (index - 4.5) * .30, -1.39 + bar / 2, .5)
            transform.scale.set(.24, bar, .40)
          } else {
            const column = index % layer.width - (layer.width - 1) / 2
            const row = (layer.height - 1) / 2 - Math.floor(index / layer.width)
            transform.position.set(x + column * scale + .10 * distance, row * scale - .11 * distance, .8 + .33 * distance)
            transform.scale.set(scale * .91, scale * .91, .13)
          }
          transform.updateMatrix()
          mesh.setMatrixAt(index, transform.matrix)
          mesh.setColorAt(index, tensorColor(value, output ? 1 : max, !reverse && layerIndex === 0))
          const outline = focused && channel === cell.channel && index === cell.index ? activeOutline
            : sourceLayer && channel === sourceGroup.channel ? outlineByIndex.get(index) : undefined
          if (outline) {
            outline.visible = true
            outline.position.copy(transform.position)
            outline.scale.copy(transform.scale).multiplyScalar(1.08)
          }
        })
        mesh.instanceMatrix.needsUpdate = true
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
        scene.add(mesh)
        meshes.push(mesh)
      })
      if (!labels[layerIndex]) {
        const label = nameplate(layerCodes[layerIndex], layer.planes.length + ' × ' + layer.height + ' × ' + layer.width)
        label.position.set(x, 2.75, .5)
        scene.add(label)
        labels.push(label)
      }
    })
    bases.forEach((base, i) => { base.material = i === cell.layer ? activeStageMaterial : stageMaterial })
    const target = stops[cell.layer]
    const start = previous < 0 ? target : stops[previous]
    previous = cell.layer
    cancelAnimationFrame(frame)
    if (start !== target && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const time = performance.now()
      const move = (now: number) => {
        const t = Math.min(1, (now - time) / 520)
        baton.position.set(start + (target - start) * (1 - (1 - t) ** 2), -1.11, .8)
        render()
        if (t < 1) frame = requestAnimationFrame(move)
      }
      frame = requestAnimationFrame(move)
    } else {
      baton.position.set(target, -1.11, .8)
      render()
    }
  }

  return {
    update, view, zoom, nudge,
    dispose() {
      cancelAnimationFrame(frame)
      observer.disconnect()
      orbit.dispose()
      canvas.removeEventListener('keydown', keyboard)
      canvas.removeEventListener('pointerdown', chooseStart)
      canvas.removeEventListener('pointerup', chooseEnd)
      clearContent()
      labels.forEach(label => { label.material.map?.dispose(); label.material.dispose() })
      box.dispose(); surface.dispose(); stageMaterial.dispose(); activeStageMaterial.dispose()
      floor.geometry.dispose(); (floor.material as LineBasicMaterial).dispose()
      edges.dispose(); activeOutline.material.dispose(); sourceMaterial.dispose()
      flow.geometry.dispose(); flow.material.dispose()
      baton.geometry.dispose(); baton.material.dispose()
      renderer.dispose()
      canvas.remove()
    },
  }
}

export function CnnScene({ layers, cell, backward, sources, onPick }: {
  layers: Tensor[]; cell: Cell; backward: boolean; sources: Cell[]; onPick: (cell: Cell) => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const viewer = useRef<ReturnType<typeof createViewer> | undefined>(undefined)
  const pick = useRef(onPick)
  const [unavailable, setUnavailable] = useState(false)
  useEffect(() => { pick.current = onPick }, [onPick])
  useEffect(() => {
    try {
      viewer.current = createViewer(host.current!, next => pick.current(next))
    } catch {
      setUnavailable(true)
    }
    return () => { viewer.current?.dispose(); viewer.current = undefined }
  }, [])
  useEffect(() => { viewer.current?.update(layers, cell, backward, sources) }, [layers, cell, backward, sources])
  return <section className="cnn-viewport" aria-label="三维 CNN 场景">
    {!unavailable && <div className="scene-toolbar">
      <span>拖动旋转 · 滚轮或双指缩放 · 点击任意格</span>
      <div className="actions" role="group" aria-label="三维视角">
        <button aria-label="向左旋转" onClick={() => viewer.current?.nudge(-.25, 0)}>左旋</button>
        <button aria-label="向右旋转" onClick={() => viewer.current?.nudge(.25, 0)}>右旋</button>
        <button onClick={() => viewer.current?.zoom(1.18)}>放大</button>
        <button onClick={() => viewer.current?.zoom(1 / 1.18)}>缩小</button>
        <button onClick={() => viewer.current?.view(cell.layer)}>聚焦当前层</button>
        <button onClick={() => viewer.current?.view()}>复位视角</button>
      </div>
    </div>}
    <div className="scene-host" ref={host} data-webgl={unavailable ? 'unavailable' : 'enabled'}>
      {unavailable && <p role="status">当前浏览器的 WebGL 不可用。下方二维数值表仍可查看实际计算结果。</p>}
    </div>
  </section>
}
