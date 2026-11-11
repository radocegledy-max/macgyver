'use client'
/* eslint-disable react-hooks/immutability -- three.js je imperatívny: kamera, textúra, model a stav scény
   (azimut, štítky) sa menia v efektoch a v useFrame, presne tak, ako to React Three Fiber predpokladá. */

/**
 * 3D maketa bytu cez React Three Fiber (Main:1307–1389, rozbor §7). Načítava sa iba dynamicky
 * z MaketaScene (bez SSR, samostatný balík).
 *
 * - model `byt-maketa.glb` (jeden mesh) + textúra zvlášť (`flipY = false`, sRGB, anisotropia 4),
 * - ortografická kamera v izometrii, pomalé samootáčanie, ťahanie myšou/dotykom, pootočenie pri scrolle,
 * - zvýraznenie skupiny = natočenie kamery na azimut skupiny (anime.js na obyčajnom objekte) a farebný
 *   štítok (Sprite s CanvasTexture), nie farbenie modelu (R18),
 * - snímky sa kreslia iba keď je scéna viditeľná, karta aktívna a rozcestník navrchu (`frameloop`),
 * - chyba WebGL, modelu alebo textúry → ostane obrázok.
 *
 * Bez Draco/Meshopt dekodérov a bez drei: model ich nepotrebuje (iba KHR_mesh_quantization) a CSP tak
 * nepotrebuje workery ani WebAssembly. Načítava sa iba `'self'` (GLB cez fetch, textúra ako obrázok).
 */
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber'
import { animate, onScroll, spring, type JSAnimation } from 'animejs'
import {
  Component,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { Box3, CanvasTexture, SRGBColorSpace, Sprite, SpriteMaterial, TextureLoader, Vector3, type Mesh, type MeshStandardMaterial, type OrthographicCamera } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MAKETA } from '@/lib/assety'
import { cielovyAzimut, frustum, pilulkaStitku, polohaKamery, polohaStitku, SCENA, STITOK } from '@/lib/maketa'
import { SKUPINY, skupina as skupinaKatalogu, type Skupina } from '@/lib/moduly'
import type { OvladacMakety } from './MaketaScene'

type Stav3D = {
  az: number
  scrollAz: number
  fokus: Skupina | null
  tahanie: boolean
  posledneX: number
  lookY: number
}

type Stitky = Map<Skupina, Sprite>

export type Maketa3DProps = {
  navrchu: boolean
  ovladac: RefObject<OvladacMakety | null>
  obrazok: RefObject<HTMLImageElement | null>
  onPripravene: () => void
  onChyba: () => void
}

class HranicaChyby extends Component<{ onChyba: () => void; children: ReactNode }, { chyba: boolean }> {
  override state = { chyba: false }
  static getDerivedStateFromError() {
    return { chyba: true }
  }
  override componentDidCatch() {
    this.props.onChyba()
  }
  override render() {
    return this.state.chyba ? null : this.props.children
  }
}

export default function Maketa3D({ navrchu, ovladac, obrazok, onPripravene, onChyba }: Maketa3DProps) {
  const obal = useRef<HTMLDivElement>(null)
  const stav = useRef<Stav3D>({ az: SCENA.azimutStart, scrollAz: 0, fokus: null, tahanie: false, posledneX: 0, lookY: SCENA.lookYStart })
  const stitky = useRef<Stitky>(new Map())
  const [pripravene, setPripravene] = useState(false)
  const [viditelna, setViditelna] = useState(true)
  const [kartaAktivna, setKartaAktivna] = useState(true)

  // vykresľovať iba viditeľnú scénu v aktívnej karte (Main:1345, Main:1370)
  useEffect(() => {
    const el = obal.current
    if (!el) return
    const io = new IntersectionObserver(([z]) => setViditelna(z?.isIntersecting ?? true))
    io.observe(el)
    const karta = () => setKartaAktivna(!document.hidden)
    karta()
    document.addEventListener('visibilitychange', karta)
    return () => {
      io.disconnect()
      document.removeEventListener('visibilitychange', karta)
    }
  }, [])

  // pootočenie pri scrolle (Main:1275)
  useEffect(() => {
    const hero = obal.current?.closest('[data-rz="hero"]')
    if (!hero) return
    const o = onScroll({
      target: hero,
      enter: 'top top',
      leave: 'top bottom',
      sync: true,
      onUpdate: (ob) => {
        stav.current.scrollAz = (ob.progress || 0) * SCENA.scroll
      },
    })
    return () => {
      o.revert()
    }
  }, [])

  // zvýraznenie skupiny pre dlaždice, pás a legendu (Main:1373–1386)
  useEffect(() => {
    let azAnimacia: JSAnimation | null = null
    ovladac.current = {
      zvyrazni: (kluc) => {
        const t = stav.current
        t.fokus = kluc
        if (obal.current) obal.current.dataset.skupina = kluc // stav „zvýraznená skupina“ (aj pre testy)
        azAnimacia?.pause()
        azAnimacia = animate(t, { az: cielovyAzimut(skupinaKatalogu(kluc).azimut, t.az, t.scrollAz), duration: SCENA.natocenie.trvanie, ease: SCENA.natocenie.ease })
        for (const [k, sp] of stitky.current) {
          const zap = k === kluc
          animate(sp.material, { opacity: zap ? 1 : 0, duration: zap ? 260 : 160, ease: 'outCubic' })
          if (zap) animate(sp.userData, { s: [0.7, 1], ease: spring({ bounce: 0.5, duration: 420 }) })
        }
      },
      zrus: () => {
        stav.current.fokus = null
        delete obal.current?.dataset.skupina
        for (const sp of stitky.current.values()) animate(sp.material, { opacity: 0, duration: 200, ease: 'outCubic' })
      },
    }
    return () => {
      azAnimacia?.pause()
      ovladac.current = null
    }
  }, [ovladac])

  // model pripravený: plátno a obrázok sa prelínajú (Main:1350–1355)
  useEffect(() => {
    if (!pripravene) return
    const platno = obal.current
    const img = obrazok.current
    const a = platno ? animate(platno, { opacity: [0, 1], duration: SCENA.prelinanie, ease: 'outCubic' }) : null
    const b = img ? animate(img, { opacity: [1, 0], duration: SCENA.prelinanie, ease: 'outCubic' }) : null
    return () => {
      a?.cancel()
      b?.cancel()
      if (img) img.style.opacity = ''
    }
  }, [pripravene, obrazok])

  const tahajZaciatok = (e: PointerEvent<HTMLDivElement>) => {
    const t = stav.current
    t.tahanie = true
    t.posledneX = e.clientX
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      /* ukazovateľ už neexistuje */
    }
  }
  const tahaj = (e: PointerEvent<HTMLDivElement>) => {
    const t = stav.current
    if (!t.tahanie) return
    t.az -= (e.clientX - t.posledneX) * SCENA.tahanie
    t.posledneX = e.clientX
  }
  const tahajKoniec = () => {
    stav.current.tahanie = false
  }

  const frameloop = pripravene && viditelna && kartaAktivna && navrchu ? 'always' : 'never'

  return (
    <div
      ref={obal}
      data-rz="three"
      aria-hidden="true"
      onPointerDown={tahajZaciatok}
      onPointerMove={tahaj}
      onPointerUp={tahajKoniec}
      onPointerCancel={tahajKoniec}
      className="absolute inset-0 size-full cursor-grab touch-pan-y opacity-0"
    >
      <HranicaChyby onChyba={onChyba}>
        <Canvas
          orthographic
          flat
          shadows="percentage"
          dpr={[1, 2]}
          frameloop={frameloop}
          camera={{ manual: true, near: 0.1, far: 40 }}
          gl={{ antialias: true, alpha: true }}
        >
          <Scena
            stav={stav}
            stitky={stitky}
            onPripravene={() => {
              setPripravene(true)
              onPripravene()
            }}
          />
        </Canvas>
      </HranicaChyby>
    </div>
  )
}

function Scena({ stav, stitky, onPripravene }: { stav: RefObject<Stav3D>; stitky: RefObject<Stitky>; onPripravene: () => void }) {
  const camera = useThree((s) => s.camera) as OrthographicCamera
  const sirka = useThree((s) => s.size.width)
  const vyska = useThree((s) => s.size.height)

  useLayoutEffect(() => {
    Object.assign(camera, frustum(sirka, vyska))
    camera.near = 0.1
    camera.far = 40
    camera.updateProjectionMatrix()
  }, [camera, sirka, vyska])

  useFrame(() => {
    const t = stav.current
    if (!t.tahanie && t.fokus === null) t.az += SCENA.otacanie
    for (const sp of stitky.current.values()) {
      const s = sp.userData.s as number
      sp.scale.set(STITOK.mierka[0] * s, STITOK.mierka[1] * s, 1)
      sp.visible = sp.material.opacity > 0.01
    }
    camera.position.set(...polohaKamery(t.az + t.scrollAz, t.lookY))
    camera.lookAt(0, t.lookY, 0)
  })

  return (
    <>
      <hemisphereLight args={[0xffffff, 0xe9ecf7, 2.15]} />
      <directionalLight
        position={[2.4, 5.4, 2.0]}
        intensity={2.0}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-2.4}
        shadow-camera-right={2.4}
        shadow-camera-top={2.4}
        shadow-camera-bottom={-2.4}
        shadow-camera-near={0.5}
        shadow-camera-far={14}
        shadow-radius={8}
        shadow-bias={-0.0006}
      />
      <directionalLight position={[-3, 2.4, -2.2]} intensity={0.9} />
      <mesh rotation-x={-Math.PI / 2} position-y={-0.002} receiveShadow>
        <circleGeometry args={[2.7, 72]} />
        <shadowMaterial opacity={0.2} />
      </mesh>
      <Suspense fallback={null}>
        <Model stav={stav} onPripravene={onPripravene} />
      </Suspense>
      <StitkySkupin stitky={stitky} />
    </>
  )
}

function Model({ stav, onPripravene }: { stav: RefObject<Stav3D>; onPripravene: () => void }) {
  const gltf = useLoader(GLTFLoader, MAKETA.glb)
  const textura = useLoader(TextureLoader, MAKETA.textura)
  const hotovo = useRef(onPripravene)

  useLayoutEffect(() => {
    hotovo.current = onPripravene
  })

  useLayoutEffect(() => {
    textura.flipY = false
    textura.colorSpace = SRGBColorSpace
    textura.anisotropy = 4
    textura.needsUpdate = true
    const model = gltf.scene
    // vycentrovať v x/z, spodok na y = 0 (Main:1360–1361); opakovane bezpečné (useLoader model ukladá)
    model.position.set(0, 0, 0)
    model.updateMatrixWorld(true)
    const box = new Box3().setFromObject(model)
    const stred = box.getCenter(new Vector3())
    model.position.set(-stred.x, -box.min.y, -stred.z)
    stav.current.lookY = (box.max.y - box.min.y) * SCENA.lookYPomer
    model.traverse((o) => {
      const mesh = o as Mesh
      if (!mesh.isMesh) return
      mesh.castShadow = true
      mesh.receiveShadow = true
      const material = mesh.material as MeshStandardMaterial
      material.map = textura
      material.needsUpdate = true
    })
    hotovo.current()
  }, [gltf, textura, stav])

  return <primitive object={gltf.scene} />
}

/** Farebné 3D štítky skupín (Main:1332–1342): pilulka, stopka, bodka a biely text na plátne 768 × 220. */
function StitkySkupin({ stitky }: { stitky: RefObject<Stitky> }) {
  const scene = useThree((s) => s.scene)

  useEffect(() => {
    let zrusene = false
    const mapa = stitky.current
    const vytvorene: Sprite[] = []
    const texty = SKUPINY.map((s) => s.nazov).join(' ')
    // písmo Inter musí byť načítané skôr, než sa text nakreslí na plátno
    void document.fonts
      .load(STITOK.pismo, texty)
      .catch(() => [])
      .then(() => {
        if (zrusene) return
        for (const g of SKUPINY) {
          const c = document.createElement('canvas')
          c.width = STITOK.sirka
          c.height = STITOK.vyska
          const x = c.getContext('2d')
          if (!x) continue
          x.font = STITOK.pismo
          const p = pilulkaStitku(x.measureText(g.nazov).width)
          x.fillStyle = g.farbaStitku
          x.beginPath()
          x.roundRect(p.x, 8, p.sirka, 92, 46)
          x.fill()
          x.fillRect(381, 100, 6, 78)
          x.beginPath()
          x.arc(384, 190, 16, 0, Math.PI * 2)
          x.fill()
          x.fillStyle = '#FFFFFF'
          x.textAlign = 'center'
          x.textBaseline = 'middle'
          x.fillText(g.nazov, 384, 55)
          const tex = new CanvasTexture(c)
          tex.colorSpace = SRGBColorSpace
          const sp = new Sprite(new SpriteMaterial({ map: tex, transparent: true, opacity: 0, depthTest: false }))
          sp.center.set(0.5, 0.06)
          sp.renderOrder = 10
          sp.position.set(...polohaStitku(g.azimut))
          sp.userData.s = 1
          sp.scale.set(STITOK.mierka[0], STITOK.mierka[1], 1)
          sp.visible = false
          scene.add(sp)
          mapa.set(g.kluc, sp)
          vytvorene.push(sp)
        }
      })
    return () => {
      zrusene = true
      for (const sp of vytvorene) {
        scene.remove(sp)
        sp.material.map?.dispose()
        sp.material.dispose()
      }
      mapa.clear()
    }
  }, [scene, stitky])

  return null
}
