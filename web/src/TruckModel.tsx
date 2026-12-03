import { useMemo } from 'react'
import { Edges, Text } from '@react-three/drei'
import * as THREE from 'three'

import { HAIRLINE, INK_MUTED } from './palette'

const WHEEL_RADIUS = 0.48
const WHEEL_WIDTH = 0.28
const DECK_THICKNESS = 0.08
const CHASSIS_TOP = -DECK_THICKNESS
const ROAD_Y = -1.22
const AXLE_Y = ROAD_Y + WHEEL_RADIUS

let cachedTireGeo: THREE.LatheGeometry | null = null
function getTireGeometry(): THREE.LatheGeometry {
  if (cachedTireGeo) return cachedTireGeo
  const hw = WHEEL_WIDTH / 2
  const rOut = WHEEL_RADIUS
  const rIn = WHEEL_RADIUS * 0.56
  // Rounded tire sidewall & shoulder profile revolved around Y axis
  const pts = [
    new THREE.Vector2(rIn, -hw * 0.88),
    new THREE.Vector2(rOut * 0.86, -hw),
    new THREE.Vector2(rOut * 0.97, -hw * 0.92),
    new THREE.Vector2(rOut, -hw * 0.72),
    new THREE.Vector2(rOut, hw * 0.72),
    new THREE.Vector2(rOut * 0.97, hw * 0.92),
    new THREE.Vector2(rOut * 0.86, hw),
    new THREE.Vector2(rIn, hw * 0.88),
  ]
  cachedTireGeo = new THREE.LatheGeometry(pts, 28)
  return cachedTireGeo
}

/** Heavy-duty wheel with sculpted rubber tire, deep alloy dish and lug hub. */
function Wheel({ position }: { position: [number, number, number] }) {
  const tireGeo = useMemo(() => getTireGeometry(), [])
  return (
    <group position={position} rotation={[Math.PI / 2, 0, 0]}>
      <mesh geometry={tireGeo}>
        <meshStandardMaterial color="#181e29" roughness={0.86} metalness={0.08} />
      </mesh>
      <mesh>
        <cylinderGeometry args={[WHEEL_RADIUS * 0.57, WHEEL_RADIUS * 0.57, WHEEL_WIDTH * 0.78, 22]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.28} metalness={0.78} />
      </mesh>
      <mesh>
        <cylinderGeometry args={[WHEEL_RADIUS * 0.45, WHEEL_RADIUS * 0.45, WHEEL_WIDTH * 0.86, 18]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.35} metalness={0.68} />
      </mesh>
      <mesh>
        <cylinderGeometry args={[WHEEL_RADIUS * 0.2, WHEEL_RADIUS * 0.2, WHEEL_WIDTH * 0.96, 14]} />
        <meshStandardMaterial color="#334155" roughness={0.4} metalness={0.7} />
      </mesh>
    </group>
  )
}

/** Pair of dual or single wheels on a shared axle spanning across vehicle width. */
function Axle({
  x,
  width,
  dual = false,
}: {
  x: number
  width: number
  dual?: boolean
}) {
  const halfTrack = width / 2 - WHEEL_WIDTH / 2 - 0.04
  return (
    <group position={[x, AXLE_Y, width / 2]}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.075, 0.075, width - 0.18, 12]} />
        <meshStandardMaterial color="#334155" roughness={0.6} metalness={0.5} />
      </mesh>
      <Wheel position={[0, 0, halfTrack]} />
      <Wheel position={[0, 0, -halfTrack]} />
      {dual && (
        <>
          <Wheel position={[0, 0, halfTrack - WHEEL_WIDTH - 0.03]} />
          <Wheel position={[0, 0, -halfTrack + WHEEL_WIDTH + 0.03]} />
        </>
      )}
    </group>
  )
}

/** Curved wheel-arch fender extruded cleanly over an axle. */
function WheelArch({
  x,
  y,
  z,
  radius,
  depth,
}: {
  x: number
  y: number
  z: number
  radius: number
  depth: number
}) {
  const geo = useMemo(() => {
    const outer = radius + 0.09
    const inner = radius + 0.03
    const shape = new THREE.Shape()
    shape.absarc(0, 0, outer, Math.PI * 0.08, Math.PI * 0.92, false)
    shape.absarc(0, 0, inner, Math.PI * 0.92, Math.PI * 0.08, true)
    shape.closePath()
    const g = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    })
    g.translate(0, 0, -depth / 2)
    return g
  }, [radius, depth])

  return (
    <mesh geometry={geo} position={[x, y, z]}>
      <meshStandardMaterial color="#1e293b" roughness={0.65} metalness={0.2} />
    </mesh>
  )
}

/** Sculpted modern Euro cab-over-engine semi-truck tractor (Scania/Volvo style). */
function TractorUnit({ width, roofY }: { width: number; roofY: number }) {
  const centerZ = width / 2
  const cabWidth = Math.min(width * 0.98, 2.48)
  const bevel = 0.08
  const innerDepth = cabWidth - bevel * 2
  const cabFrontX = -4.22
  const cabLen = 2.18
  const cabBottomY = -0.58
  const cabTopH = Math.min(Math.max(roofY - cabBottomY - 0.14, 2.1), 2.95)
  const driveAxleX = -1.32
  const steerAxleX = -3.38

  // Main cab body with raked windshield, curved nose and aerodynamic roof crown
  const cabGeometry = useMemo(() => {
    const h = cabTopH - bevel * 2
    const l = cabLen - bevel * 2
    const shape = new THREE.Shape()
    shape.moveTo(0.06, 0.08)
    shape.lineTo(0.01, h * 0.42)
    shape.quadraticCurveTo(0.0, h * 0.48, 0.04, h * 0.53)
    // Raked aerodynamic windshield slope
    shape.lineTo(0.36, h * 0.92)
    shape.quadraticCurveTo(0.42, h, 0.58, h)
    // High-roof aerodynamic crown tapering slightly toward rear
    shape.lineTo(l - 0.16, h)
    shape.quadraticCurveTo(l, h, l, h - 0.14)
    shape.lineTo(l, 0.04)
    shape.lineTo(l - 0.05, 0)
    shape.lineTo(0.12, 0)
    shape.closePath()

    const g = new THREE.ExtrudeGeometry(shape, {
      depth: innerDepth,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 4,
      curveSegments: 10,
    })
    g.translate(cabFrontX + bevel, cabBottomY + bevel, centerZ - innerDepth / 2)
    return g
  }, [cabTopH, cabLen, innerDepth, cabFrontX, cabBottomY, centerZ])

  // Sculpted front bumper & lower air dam
  const bumperGeometry = useMemo(() => {
    const shape = new THREE.Shape()
    shape.moveTo(0.02, 0.02)
    shape.lineTo(0.0, 0.3)
    shape.lineTo(0.38, 0.32)
    shape.lineTo(0.42, 0.02)
    shape.closePath()
    const d = cabWidth - 0.08
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: d,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 3,
    })
    g.translate(cabFrontX - 0.03, cabBottomY - 0.34, centerZ - d / 2)
    return g
  }, [cabWidth, cabFrontX, cabBottomY, centerZ])

  // Swept aerodynamic roof spoiler bridging cab roof to trailer roof
  const spoilerGeometry = useMemo(() => {
    const topGap = Math.max(0.18, roofY - (cabBottomY + cabTopH) + 0.18)
    const shape = new THREE.Shape()
    shape.moveTo(0, 0)
    shape.lineTo(0.95, 0)
    shape.lineTo(0.95, Math.min(0.55, topGap))
    shape.quadraticCurveTo(0.45, Math.min(0.36, topGap * 0.72), 0, 0.04)
    shape.closePath()
    const d = cabWidth * 0.86
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: d,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 3,
    })
    g.translate(cabFrontX + cabLen - 0.88, cabBottomY + cabTopH - 0.05, centerZ - d / 2)
    return g
  }, [roofY, cabBottomY, cabTopH, cabWidth, cabFrontX, cabLen, centerZ])

  // Raked front windshield geometry aligned flush to the beveled cab slope
  const hInner = cabTopH - bevel * 2
  const wsDx = 0.32
  const wsDy = hInner * 0.39
  const wsLen = Math.hypot(wsDx, wsDy)
  const windshieldAngle = -Math.atan2(wsDx, wsDy)
  const windshieldMidX = cabFrontX + bevel + 0.2 + (-wsDy / wsLen) * bevel
  const windshieldMidY = cabBottomY + bevel + hInner * 0.725 + (wsDx / wsLen) * bevel
  const windshieldLen = wsLen * 0.86

  // Coiled air/Suzie hoses connecting cab rear bulkhead to trailer nose
  const airHoseGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cabFrontX + cabLen - 0.02, cabBottomY + 0.82, centerZ - 0.18),
      new THREE.Vector3(cabFrontX + cabLen + 0.45, cabBottomY + 0.48, centerZ - 0.12),
      new THREE.Vector3(-0.65, -0.18, centerZ - 0.08),
      new THREE.Vector3(-0.08, 0.15, centerZ - 0.12),
    ])
    return new THREE.TubeGeometry(curve, 20, 0.024, 8, false)
  }, [cabFrontX, cabLen, cabBottomY, centerZ])

  const elecHoseGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cabFrontX + cabLen - 0.02, cabBottomY + 0.82, centerZ + 0.18),
      new THREE.Vector3(cabFrontX + cabLen + 0.5, cabBottomY + 0.42, centerZ + 0.1),
      new THREE.Vector3(-0.62, -0.22, centerZ + 0.08),
      new THREE.Vector3(-0.08, 0.15, centerZ + 0.12),
    ])
    return new THREE.TubeGeometry(curve, 20, 0.022, 8, false)
  }, [cabFrontX, cabLen, cabBottomY, centerZ])

  return (
    <group>
      {/* Heavy steel ladder chassis rails */}
      {[-0.4, 0.4].map((offsetZ) => (
        <mesh key={offsetZ} position={[-2.25, -0.7, centerZ + offsetZ]}>
          <boxGeometry args={[3.9, 0.22, 0.1]} />
          <meshStandardMaterial color="#1e293b" roughness={0.6} metalness={0.55} />
        </mesh>
      ))}

      {/* Aluminum catwalk deck behind cab */}
      <mesh position={[-1.4, -0.58, centerZ]}>
        <boxGeometry args={[1.35, 0.04, 1.05]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.45} metalness={0.65} />
      </mesh>

      {/* Fifth-wheel coupling saddle under trailer nose */}
      <mesh position={[driveAxleX, -0.45, centerZ]}>
        <cylinderGeometry args={[0.42, 0.46, 0.1, 24]} />
        <meshStandardMaterial color="#334155" roughness={0.5} metalness={0.72} />
      </mesh>
      <mesh position={[driveAxleX, -0.32, centerZ]}>
        <cylinderGeometry args={[0.14, 0.14, 0.22, 16]} />
        <meshStandardMaterial color="#475569" roughness={0.4} metalness={0.7} />
      </mesh>

      {/* Aerodynamic side skirts between steer and drive axles */}
      {[cabWidth / 2 - 0.04, -cabWidth / 2 + 0.04].map((offsetZ, i) => (
        <mesh key={i} position={[-2.35, -0.76, centerZ + offsetZ]}>
          <boxGeometry args={[1.15, 0.42, 0.06]} />
          <meshStandardMaterial color="#f1f5f9" roughness={0.35} metalness={0.18} />
          <Edges threshold={25} color="#cbd5e1" />
        </mesh>
      ))}

      {/* Fuel tank & battery box tucked behind side skirts */}
      <mesh position={[-2.35, -0.76, centerZ + cabWidth * 0.28]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.23, 0.23, 0.95, 16]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.3} metalness={0.78} />
      </mesh>

      {/* Steer & dual drive axles + sculpted wheel arches */}
      <Axle x={driveAxleX} width={cabWidth} dual />
      <Axle x={steerAxleX} width={cabWidth} />
      {[cabWidth / 2 - 0.28, -cabWidth / 2 + 0.28].map((offsetZ, i) => (
        <WheelArch
          key={`drive-${i}`}
          x={driveAxleX}
          y={AXLE_Y}
          z={centerZ + offsetZ}
          radius={WHEEL_RADIUS}
          depth={0.58}
        />
      ))}
      {[cabWidth / 2 - 0.16, -cabWidth / 2 + 0.16].map((offsetZ, i) => (
        <WheelArch
          key={`steer-${i}`}
          x={steerAxleX}
          y={AXLE_Y}
          z={centerZ + offsetZ}
          radius={WHEEL_RADIUS}
          depth={0.34}
        />
      ))}

      {/* Sculpted Euro cab & bumper & roof deflector */}
      <mesh geometry={cabGeometry}>
        <meshPhysicalMaterial
          color="#f8fafc"
          roughness={0.28}
          metalness={0.12}
          clearcoat={0.55}
          clearcoatRoughness={0.22}
        />
      </mesh>
      <mesh geometry={bumperGeometry}>
        <meshStandardMaterial color="#1e293b" roughness={0.5} metalness={0.25} />
      </mesh>
      <mesh geometry={spoilerGeometry}>
        <meshPhysicalMaterial
          color="#f1f5f9"
          roughness={0.3}
          metalness={0.12}
          clearcoat={0.45}
        />
      </mesh>

      {/* Cab side extender wings & accent stripe */}
      {[cabWidth / 2 - 0.01, -cabWidth / 2 + 0.01].map((offsetZ, i) => (
        <mesh
          key={`accent-${i}`}
          position={[cabFrontX + cabLen * 0.56, cabBottomY + cabTopH * 0.28, centerZ + offsetZ]}
        >
          <boxGeometry args={[cabLen * 0.84, 0.11, 0.03]} />
          <meshStandardMaterial color="#594ae2" roughness={0.3} metalness={0.25} />
        </mesh>
      ))}

      {/* Recessed front V-grille & chrome slats */}
      <mesh position={[cabFrontX + 0.01, cabBottomY + cabTopH * 0.25, centerZ]}>
        <boxGeometry args={[0.05, cabTopH * 0.34, cabWidth * 0.68]} />
        <meshStandardMaterial color="#0f172a" roughness={0.45} metalness={0.4} />
      </mesh>
      {[-0.18, -0.06, 0.06, 0.18].map((dy, i) => (
        <mesh
          key={i}
          position={[cabFrontX - 0.012, cabBottomY + cabTopH * 0.25 + dy, centerZ]}
        >
          <boxGeometry args={[0.025, 0.032, cabWidth * (0.62 - Math.abs(dy) * 0.35)]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.25} metalness={0.82} />
        </mesh>
      ))}
      {/* Subtle front emblem badge */}
      <mesh position={[cabFrontX - 0.02, cabBottomY + cabTopH * 0.39, centerZ]}>
        <boxGeometry args={[0.025, 0.08, 0.26]} />
        <meshStandardMaterial color="#594ae2" roughness={0.3} metalness={0.5} />
      </mesh>

      {/* Modern swept-back LED headlights + fog lights */}
      {[cabWidth * 0.37, -cabWidth * 0.37].map((offsetZ, idx) => (
        <group key={idx}>
          <mesh
            position={[cabFrontX - 0.005, cabBottomY - 0.12, centerZ + offsetZ]}
            rotation={[offsetZ > 0 ? -0.14 : 0.14, 0, 0]}
          >
            <boxGeometry args={[0.05, 0.13, 0.36]} />
            <meshStandardMaterial
              color="#ffffff"
              emissive="#fef08a"
              emissiveIntensity={0.65}
              roughness={0.15}
            />
          </mesh>
          <mesh position={[cabFrontX - 0.04, cabBottomY - 0.27, centerZ + offsetZ * 0.96]}>
            <boxGeometry args={[0.03, 0.06, 0.16]} />
            <meshStandardMaterial
              color="#fef9c3"
              emissive="#fde047"
              emissiveIntensity={0.45}
            />
          </mesh>
        </group>
      ))}

      {/* Raked panoramic front windshield */}
      <mesh
        position={[windshieldMidX, windshieldMidY, centerZ]}
        rotation={[0, 0, windshieldAngle]}
      >
        <boxGeometry args={[0.03, windshieldLen, cabWidth * 0.84]} />
        <meshPhysicalMaterial
          color="#0f172a"
          roughness={0.08}
          metalness={0.75}
          clearcoat={0.9}
        />
      </mesh>

      {/* Curved sun visor & amber roof marker lamps */}
      <mesh
        position={[cabFrontX + 0.34, cabBottomY + cabTopH - 0.22, centerZ]}
        rotation={[0, 0, 0.35]}
      >
        <boxGeometry args={[0.18, 0.08, cabWidth * 0.88]} />
        <meshStandardMaterial color="#0f172a" roughness={0.35} metalness={0.35} />
      </mesh>
      {[-0.55, 0.55].map((offsetZ, idx) => (
        <mesh
          key={idx}
          position={[cabFrontX + 0.42, cabBottomY + cabTopH - 0.06, centerZ + offsetZ]}
        >
          <boxGeometry args={[0.04, 0.04, 0.12]} />
          <meshStandardMaterial color="#f59e0b" emissive="#f59e0b" emissiveIntensity={0.7} />
        </mesh>
      ))}

      {/* Side cab windows */}
      {[cabWidth / 2 + 0.004, -cabWidth / 2 - 0.004].map((offsetZ, idx) => (
        <mesh
          key={idx}
          position={[cabFrontX + 0.78, cabBottomY + cabTopH * 0.65, centerZ + offsetZ]}
        >
          <boxGeometry args={[0.98, cabTopH * 0.29, 0.02]} />
          <meshPhysicalMaterial
            color="#0f172a"
            roughness={0.08}
            metalness={0.7}
            clearcoat={0.85}
          />
        </mesh>
      ))}

      {/* Aerodynamic wing mirrors on curved arms */}
      {[cabWidth / 2 + 0.16, -cabWidth / 2 - 0.16].map((offsetZ, idx) => {
        const sign = offsetZ > 0 ? 1 : -1
        return (
          <group
            key={idx}
            position={[cabFrontX + 0.38, cabBottomY + cabTopH * 0.64, centerZ + offsetZ]}
          >
            <mesh position={[0.06, 0.14, -sign * 0.09]} rotation={[sign * 0.35, 0, 0]}>
              <cylinderGeometry args={[0.018, 0.018, 0.2, 8]} />
              <meshStandardMaterial color="#334155" metalness={0.5} />
            </mesh>
            <mesh position={[0.06, -0.12, -sign * 0.09]} rotation={[-sign * 0.25, 0, 0]}>
              <cylinderGeometry args={[0.018, 0.018, 0.2, 8]} />
              <meshStandardMaterial color="#334155" metalness={0.5} />
            </mesh>
            <mesh>
              <boxGeometry args={[0.14, 0.42, 0.08]} />
              <meshStandardMaterial color="#1e293b" roughness={0.35} metalness={0.3} />
            </mesh>
          </group>
        )
      })}

      {/* Air & electrical hoses linking tractor to trailer */}
      <mesh geometry={airHoseGeo}>
        <meshStandardMaterial color="#dc2626" roughness={0.6} />
      </mesh>
      <mesh geometry={elecHoseGeo}>
        <meshStandardMaterial color="#eab308" roughness={0.6} />
      </mesh>
    </group>
  )
}

/**
 * Full semi-trailer + Euro tractor rig aligned to the loading space:
 * x in [0, inner.length], y in [0, inner.width], z in [0, inner.height] (floor at Y = 0).
 */
export function TruckModel({
  inner,
  doorLabel,
}: {
  inner: { length: number; width: number; height: number }
  doorLabel: string
}) {
  const L = inner.length * 0.001
  const W = inner.width * 0.001
  const H = inner.height * 0.001
  const centerZ = W / 2

  // Rear tri-axle positions scaled cleanly to trailer length
  const axleEnd = Math.max(L - 1.55, L * 0.62)
  const axleStep = Math.min(1.25, Math.max(0.95, L * 0.1))
  const trailerAxles =
    L >= 8
      ? [axleEnd - axleStep * 2, axleEnd - axleStep, axleEnd]
      : [axleEnd - axleStep * 0.8, axleEnd]

  const landingGearX = Math.min(2.6, L * 0.24)
  const pillarPositions = [0.03, L * 0.34, L * 0.67, L - 0.03]
  const roofRibCount = Math.max(4, Math.round(L / 1.5))

  const boxGeometry = useMemo(() => new THREE.BoxGeometry(L, H, W), [L, H, W])

  return (
    <group>
      {/* Subtle grounded road surface under the entire rig */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[(L - 4.4) / 2, ROAD_Y - 0.005, centerZ]}
      >
        <planeGeometry args={[L + 6.4, W + 2.4]} />
        <meshLambertMaterial color="#e2e8f0" />
      </mesh>

      {/* Euro semi-truck tractor in front of the trailer */}
      <TractorUnit width={W} roofY={H} />

      {/* Trailer cargo floor (top exactly at Y = 0) */}
      <mesh position={[L / 2, -DECK_THICKNESS / 2, centerZ]} receiveShadow>
        <boxGeometry args={[L + 0.1, DECK_THICKNESS, W + 0.08]} />
        <meshStandardMaterial color="#d6d3cb" roughness={0.85} metalness={0.05} />
      </mesh>

      {/* Aluminum side rave rails along deck edge */}
      {[-0.04, W + 0.04].map((zPos, i) => (
        <mesh key={i} position={[L / 2, -DECK_THICKNESS / 2, zPos]}>
          <boxGeometry args={[L + 0.12, DECK_THICKNESS + 0.02, 0.05]} />
          <meshStandardMaterial color="#94a3b8" roughness={0.4} metalness={0.6} />
        </mesh>
      ))}

      {/* Under-trailer steel I-beam chassis */}
      {[-0.45, 0.45].map((offsetZ) => (
        <mesh key={offsetZ} position={[L / 2, CHASSIS_TOP - 0.14, centerZ + offsetZ]}>
          <boxGeometry args={[L - 0.25, 0.26, 0.1]} />
          <meshStandardMaterial color="#334155" roughness={0.65} metalness={0.5} />
        </mesh>
      ))}

      {/* Side underrun protection bars */}
      {[-0.04, W + 0.04].map((zPos, i) => (
        <group key={i} position={[(landingGearX + trailerAxles[0]) / 2, -0.62, zPos]}>
          <mesh position={[0, 0.09, 0]}>
            <boxGeometry args={[Math.max(1.2, trailerAxles[0] - landingGearX - 1.1), 0.07, 0.04]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.4} metalness={0.6} />
          </mesh>
          <mesh position={[0, -0.09, 0]}>
            <boxGeometry args={[Math.max(1.2, trailerAxles[0] - landingGearX - 1.1), 0.07, 0.04]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.4} metalness={0.6} />
          </mesh>
        </group>
      ))}

      {/* Landing gear legs */}
      {[centerZ - 0.55, centerZ + 0.55].map((zPos, i) => (
        <group key={i} position={[landingGearX, -0.58, zPos]}>
          <mesh>
            <boxGeometry args={[0.14, 0.9, 0.14]} />
            <meshStandardMaterial color="#1e293b" roughness={0.6} metalness={0.5} />
          </mesh>
          <mesh position={[0, -0.47, 0]}>
            <boxGeometry args={[0.26, 0.05, 0.22]} />
            <meshStandardMaterial color="#334155" roughness={0.6} metalness={0.5} />
          </mesh>
        </group>
      ))}

      {/* Trailer axles & mudguards */}
      {trailerAxles.map((ax, idx) => (
        <Axle key={idx} x={ax} width={W} />
      ))}
      {[-0.02, W + 0.02].map((zPos, i) => (
        <mesh
          key={i}
          position={[
            (trailerAxles[0] + trailerAxles[trailerAxles.length - 1]) / 2,
            AXLE_Y + WHEEL_RADIUS + 0.08,
            zPos + (i === 0 ? 0.16 : -0.16),
          ]}
        >
          <boxGeometry
            args={[
              trailerAxles[trailerAxles.length - 1] - trailerAxles[0] + 1.25,
              0.06,
              0.42,
            ]}
          />
          <meshStandardMaterial color="#1e293b" roughness={0.75} />
        </mesh>
      ))}

      {/* Rear bumper & tail lights */}
      <mesh position={[L + 0.02, -0.45, centerZ]}>
        <boxGeometry args={[0.1, 0.22, W + 0.08]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.4} metalness={0.2} />
      </mesh>
      {[0.24, W - 0.24].map((zPos, i) => (
        <group key={i} position={[L + 0.075, -0.45, zPos]}>
          <mesh position={[0, 0, i === 0 ? -0.06 : 0.06]}>
            <boxGeometry args={[0.02, 0.1, 0.22]} />
            <meshStandardMaterial
              color="#ef4444"
              emissive="#dc2626"
              emissiveIntensity={0.4}
            />
          </mesh>
          <mesh position={[0, 0, i === 0 ? 0.1 : -0.1]}>
            <boxGeometry args={[0.02, 0.1, 0.08]} />
            <meshStandardMaterial
              color="#f59e0b"
              emissive="#d97706"
              emissiveIntensity={0.35}
            />
          </mesh>
        </group>
      ))}

      {/* Solid front headboard wall behind the tractor */}
      <mesh position={[-0.03, H / 2, centerZ]}>
        <boxGeometry args={[0.06, H + 0.04, W + 0.08]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.45} metalness={0.2} />
        <Edges threshold={20} color="#cbd5e1" />
      </mesh>

      {/* Curtainside corner & intermediate structural posts */}
      {pillarPositions.map((xPos, xi) =>
        [-0.02, W + 0.02].map((zPos, zi) => (
          <mesh key={`${xi}-${zi}`} position={[xPos, H / 2, zPos]}>
            <boxGeometry args={[0.06, H, 0.05]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.4} metalness={0.55} />
          </mesh>
        )),
      )}

      {/* Top roof cant-rails & cross bows */}
      {[-0.02, W + 0.02].map((zPos, i) => (
        <mesh key={i} position={[L / 2, H + 0.02, zPos]}>
          <boxGeometry args={[L + 0.08, 0.06, 0.05]} />
          <meshStandardMaterial color="#94a3b8" roughness={0.4} metalness={0.55} />
        </mesh>
      ))}
      {Array.from({ length: roofRibCount + 1 }, (_, i) => (i * L) / roofRibCount).map(
        (xPos, idx) => (
          <mesh key={idx} position={[xPos, H + 0.02, centerZ]}>
            <boxGeometry args={[0.04, 0.04, W]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.5} metalness={0.4} />
          </mesh>
        ),
      )}

      {/* Translucent roof tarp so cargo remains fully visible from above */}
      <mesh position={[L / 2, H + 0.035, centerZ]}>
        <boxGeometry args={[L, 0.02, W]} />
        <meshStandardMaterial
          color="#ffffff"
          transparent
          opacity={0.22}
          depthWrite={false}
        />
      </mesh>

      {/* Crisp loading-space wireframe boundary */}
      <lineSegments position={[L / 2, H / 2, centerZ]}>
        <edgesGeometry args={[boxGeometry]} />
        <lineBasicMaterial color={HAIRLINE} />
      </lineSegments>

      <Text
        position={[L + 0.45, H / 2, centerZ]}
        rotation={[0, -Math.PI / 2, 0]}
        fontSize={0.22}
        color={INK_MUTED}
        anchorX="center"
      >
        {doorLabel}
      </Text>
    </group>
  )
}
