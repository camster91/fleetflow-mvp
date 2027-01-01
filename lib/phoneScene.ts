/**
 * The 3D phone on the public home page: it turns as the page scrolls and shows the app's own screens, next to
 * parcels and a crate of bread. Loaded on its own, and only there, because it brings three.js with it.
 */
import {
  BoxGeometry,
  CapsuleGeometry,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NoToneMapping,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
  TextureLoader,
  WebGLRenderer,
  type MeshStandardMaterialParameters,
} from 'three'

/** The phone's screen, in the same shape as the 390 by 844 pictures. */
const SCREEN_WIDTH = 1.95
const SCREEN_HEIGHT = 4.22

/** How far along the scroll (0 to 1) the phone has turned, in radians. */
const TURNS: [at: number, angle: number][] = [
  [0, -0.42],
  [0.3, -0.24],
  [0.5, 0.3],
  [0.68, 0.14],
  [1, -0.16],
]
/** When the second and third screens, and each parcel, come in. */
const SCREENS_AT = [0, 0.3, 0.63]
const PARCELS_AT = [0, 0.28, 0.58]

const clamp = (value: number) => Math.min(1, Math.max(0, value))
const mix = (from: number, to: number, by: number) => from + (to - from) * by
const smooth = (value: number) => value * value * (3 - 2 * value)

function roundedRectangle(width: number, height: number, radius: number): Shape {
  const x = width / 2
  const y = height / 2
  const shape = new Shape()
  shape.moveTo(-x + radius, -y)
  shape.lineTo(x - radius, -y)
  shape.absarc(x - radius, -y + radius, radius, -Math.PI / 2, 0)
  shape.lineTo(x, y - radius)
  shape.absarc(x - radius, y - radius, radius, 0, Math.PI / 2)
  shape.lineTo(-x + radius, y)
  shape.absarc(-x + radius, y - radius, radius, Math.PI / 2, Math.PI)
  shape.lineTo(-x, -y + radius)
  shape.absarc(-x + radius, -y + radius, radius, Math.PI, Math.PI * 1.5)
  return shape
}

const paint = (color: string, more: MeshStandardMaterialParameters = {}) =>
  new MeshStandardMaterial({ color, roughness: 0.8, ...more })

function parcel(width: number, height: number, depth: number): Group {
  const group = new Group()
  const box = new Mesh(new BoxGeometry(width, height, depth), paint('#c08a55'))
  box.castShadow = box.receiveShadow = true
  const tape = new Mesh(new BoxGeometry(width + 0.012, height + 0.012, 0.24), paint('#e0bd8c', { roughness: 0.5 }))
  const label = new Mesh(new PlaneGeometry(0.52, 0.36), paint('#fbfbf6'))
  label.position.set(width * 0.2, height * 0.12, depth / 2 + 0.008)
  group.add(box, tape, label)
  for (let line = 0; line < 3; line++) {
    const text = new Mesh(new PlaneGeometry(0.34 - line * 0.07, 0.035), paint('#25332f'))
    text.position.set(width * 0.2 - 0.04 - line * 0.035, height * 0.12 + 0.08 - line * 0.08, depth / 2 + 0.012)
    group.add(text)
  }
  return group
}

function breadCrate(): Group {
  const group = new Group()
  const plastic = paint('#8fb06a')
  const bar = (size: [number, number, number], at: [number, number, number]) => {
    const mesh = new Mesh(new BoxGeometry(...size), plastic)
    mesh.position.set(...at)
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
  }
  bar([1.7, 0.06, 1.15], [0, 0.03, 0])
  for (const side of [-1, 1]) {
    for (const y of [0.16, 0.4, 0.62]) {
      bar([1.7, 0.1, 0.06], [0, y, side * 0.55])
      bar([0.06, 0.1, 1.15], [side * 0.82, y, 0])
    }
    for (const x of [-0.82, -0.28, 0.28, 0.82]) bar([0.08, 0.66, 0.07], [x, 0.34, side * 0.555])
  }
  const crust = paint('#d29a55', { roughness: 0.7 })
  for (const [x, z, turn] of [
    [-0.48, -0.2, 0.2],
    [0.05, 0.12, -0.3],
    [0.52, -0.16, 0.5],
    [-0.25, 0.28, 1.2],
  ]) {
    const loaf = new Mesh(new CapsuleGeometry(0.2, 0.36, 6, 14), crust)
    loaf.position.set(x, 0.55, z)
    loaf.rotation.set(Math.PI / 2, 0, turn)
    loaf.castShadow = true
    group.add(loaf)
  }
  return group
}

/**
 * Draws into `canvas` while it is on screen. `progress` says how far its section has been scrolled, from 0 to 1.
 * Returns what to call when the page is left.
 */
export function startPhoneScene(canvas: HTMLCanvasElement, screens: string[], progress: () => number): () => void {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap
  renderer.toneMapping = NoToneMapping

  const scene = new Scene()
  const camera = new PerspectiveCamera(30, 1, 0.1, 100)
  scene.add(new HemisphereLight('#f2fff6', '#12433a', 1.5))
  const morning = new DirectionalLight('#ffe2b0', 3.2)
  morning.position.set(-5, 9, 7)
  morning.castShadow = true
  morning.shadow.mapSize.set(1024, 1024)
  morning.shadow.radius = 6
  morning.shadow.bias = -0.0008
  Object.assign(morning.shadow.camera, { left: -7, right: 7, top: 8, bottom: -5 })
  const edge = new DirectionalLight('#b8f36b', 1.6)
  edge.position.set(6, 3, -5)
  const floor = new Mesh(new PlaneGeometry(60, 60), new ShadowMaterial({ opacity: 0.32 }))
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  scene.add(morning, edge, floor)

  const phone = new Group()
  const body = new Mesh(
    new ExtrudeGeometry(roundedRectangle(SCREEN_WIDTH + 0.12, SCREEN_HEIGHT + 0.12, 0.33), {
      depth: 0.16,
      bevelEnabled: true,
      bevelSize: 0.05,
      bevelThickness: 0.05,
      bevelSegments: 5,
      curveSegments: 20,
    }),
    paint('#1b2421', { metalness: 0.6, roughness: 0.35 })
  )
  body.position.z = -0.21
  body.castShadow = true
  phone.add(body)

  const glass = new ShapeGeometry(roundedRectangle(SCREEN_WIDTH, SCREEN_HEIGHT, 0.27), 20)
  const corners = glass.attributes.position
  for (let i = 0; i < corners.count; i++)
    glass.attributes.uv.setXY(i, corners.getX(i) / SCREEN_WIDTH + 0.5, corners.getY(i) / SCREEN_HEIGHT + 0.5)
  const loader = new TextureLoader()
  const shown = screens.map((src, index) => {
    const picture = loader.load(src, () => draw())
    picture.colorSpace = SRGBColorSpace
    picture.anisotropy = 8
    const material = new MeshBasicMaterial({ map: picture, transparent: true, opacity: index ? 0 : 1 })
    const screen = new Mesh(glass, material)
    screen.position.z = 0.012 + index * 0.002
    phone.add(screen)
    return material
  })
  scene.add(phone)

  const load = [
    { item: parcel(1.7, 1.15, 1.3), at: [2.05, 1.15 / 2, -0.7], turn: -0.35 },
    { item: breadCrate(), at: [-1.95, 0, 0.15], turn: 0.32 },
    { item: parcel(1.15, 0.8, 0.95), at: [1.95, 1.15 + 0.4, -0.75], turn: 0.15 },
  ]
  for (const { item, at, turn } of load) {
    item.position.set(at[0], at[1], at[2])
    item.rotation.y = turn
    scene.add(item)
  }

  let now = progress()

  function draw() {
    let angle = TURNS[0][1]
    for (let i = 1; i < TURNS.length; i++) {
      const [from, start] = TURNS[i - 1]
      const [to, end] = TURNS[i]
      if (now >= from) angle = mix(start, end, smooth(clamp((now - from) / (to - from))))
    }
    phone.rotation.set(-0.045, angle, 0)
    phone.position.set(0, SCREEN_HEIGHT / 2 + 0.16, 0.35)
    shown.forEach((material, index) => {
      if (index) material.opacity = clamp((now - SCREENS_AT[index]) / 0.06)
    })
    load.forEach(({ item, at }, index) => {
      const fallen = index ? clamp((now - PARCELS_AT[index]) / 0.13) : 1
      item.visible = fallen > 0
      item.position.y = at[1] + (1 - fallen) ** 3 * 7
    })
    renderer.render(scene, camera)
  }

  function fit() {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) return
    const wide = width > 760
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75))
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.position.set(0, wide ? 2.9 : 2.5, wide ? 11 : 15.4)
    camera.lookAt(0, wide ? 2.25 : 1.55, 0)
    // On a wide screen the words are on the left, so the phone stands right of the middle.
    if (wide) camera.setViewOffset(width, height, -width * 0.17, 0, width, height)
    else camera.clearViewOffset()
    camera.updateProjectionMatrix()
    draw()
  }

  let frame = 0
  const step = () => {
    const wanted = progress()
    const next = Math.abs(wanted - now) < 0.0004 ? wanted : mix(now, wanted, 0.16)
    if (next !== now) {
      now = next
      draw()
    }
    frame = requestAnimationFrame(step)
  }
  const onScreen = new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame)
    if (entry.isIntersecting) frame = requestAnimationFrame(step)
  })
  const resized = new ResizeObserver(fit)
  onScreen.observe(canvas)
  resized.observe(canvas)
  fit()

  return () => {
    cancelAnimationFrame(frame)
    onScreen.disconnect()
    resized.disconnect()
    scene.traverse((object) => {
      if (!(object instanceof Mesh)) return
      object.geometry.dispose()
      const material = object.material as MeshBasicMaterial
      material.map?.dispose()
      material.dispose()
    })
    renderer.dispose()
  }
}
