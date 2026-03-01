import React, { useMemo, useLayoutEffect, useRef, useEffect } from 'react';
import { RoundedBox, MeshReflectorMaterial, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { debugAssetResponseOnce, getAssetUrl, preloadModel } from './utils/assetUrl';

// --- Advanced Materials ---
// Wood: polished, slight bumps
const matWood = new THREE.MeshStandardMaterial({
  color: '#5C4033',
  roughness: 0.2,
  metalness: 0.1,
  side: THREE.DoubleSide
});
const matDarkWood = new THREE.MeshStandardMaterial({
  color: '#3E2723',
  roughness: 0.3,
  metalness: 0.1
});

// Fabric: Matte, soft
const matFabric = new THREE.MeshStandardMaterial({
  color: '#708090',
  roughness: 0.9,
  metalness: 0.0,
  flatShading: false
});
const matFabricWarm = new THREE.MeshStandardMaterial({
  color: '#8B4513',
  roughness: 1.0,
  metalness: 0.0
});
const matVelvet = new THREE.MeshStandardMaterial({
  color: '#4a0404',
  roughness: 1.0,
  metalness: 0.1, // Sheen
});

// Metals: Chrome, Gold, Black Metal (Physical for clearcoat)
const matChrome = new THREE.MeshPhysicalMaterial({
  color: '#ffffff',
  roughness: 0.1,
  metalness: 1.0,
  clearcoat: 1.0,
  clearcoatRoughness: 0.1
});
const matGold = new THREE.MeshPhysicalMaterial({
  color: '#FFD700',
  roughness: 0.15,
  metalness: 1.0,
  clearcoat: 1.0,
  clearcoatRoughness: 0.1
});
const matBlackMetal = new THREE.MeshStandardMaterial({
  color: '#111111',
  roughness: 0.4,
  metalness: 0.8
});

const matGlass = new THREE.MeshPhysicalMaterial({
  color: '#ffffff',
  roughness: 0.0,
  metalness: 0.0,
  transmission: 1.0, // Total transparency
  thickness: 0.02, // Thin like window pane (not 0.5m blocks)
  transparent: true,
  opacity: 1.0,
  side: THREE.DoubleSide,
  ior: 1.5 // Glass index of refraction
});
const matMirror = new THREE.MeshStandardMaterial({
  color: '#FFFFFF',
  roughness: 0.0,
  metalness: 1.0
});

// --- Components ---

/**
 * Auto-scales a GLB model to fit within target dimensions.
 * Centers the model and applies scaling to fit width/height/depth best.
 */
function AutoScaledModel({ url, dimensions, position = [0, 0, 0], scaleCorrection = 1.0, castShadow = true, receiveShadow = true }) {
  const resolvedUrl = useMemo(() => getAssetUrl(url), [url]);
  const { scene } = useGLTF(resolvedUrl);
  const clone = useMemo(() => scene.clone(), [scene]);
  const ref = useRef();

  useEffect(() => {
    debugAssetResponseOnce(resolvedUrl);
  }, [resolvedUrl]);

  useLayoutEffect(() => {
    if (!ref.current) return;

    // 1. Reset scale/position validation
    ref.current.position.set(0, 0, 0);
    ref.current.scale.set(1, 1, 1);
    ref.current.rotation.set(0, 0, 0);

    // 2. Compute bounding box
    const box = new THREE.Box3().setFromObject(ref.current);
    const size = new THREE.Vector3();
    box.getSize(size);
    const center = new THREE.Vector3();
    box.getCenter(center);

    // 3. Center the model object itself
    // We offset the children or the primitive so the visual center is at 0,0,0
    // But since we can't easily offset internal geometry without traversing, 
    // we just offset the group position in the opposite direction of the center.
    // However, simpler is to just calculate scale.

    // 4. Calculate Scale
    // We want the object to roughly fit the largest dimension provided, 
    // or fit strictly if all dimensions provided.
    // Let's enable a "Fit to Box" mode where we scale to fit the bounds.

    // If dimensions provided:
    let scale = 1;

    // Logic: Find the dimension that needs the most scaling to fit
    // Or just scale based on max dimension similarity.
    // Let's try to match the WIDTH primarily, then check height/depth.

    if (dimensions && size.x > 0) {
      // desired width / actual width
      const scaleX = dimensions.width / size.x;
      const scaleY = dimensions.height ? dimensions.height / size.y : scaleX;
      const scaleZ = dimensions.depth ? dimensions.depth / size.z : scaleX;

      // Uniform scaling usually looks best to avoid distortion, use the smallest scale factor to fit INSIDE
      // or largest to COVER? Usually we want to set the size approximately.
      // Let's use an average or just width for furniture.

      scale = scaleX;

      // If the difference between x/y/z scales is huge, the model aspect ratio is different from desired.
      // We'll stick to uniform scale based on width for now unless it's way off.
    }

    scale = scale * scaleCorrection; // manual tweak

    ref.current.scale.set(scale, scale, scale);

    // 5. Re-center after scaling
    // The previous center calculation was on unscaled.
    // Let's re-measure or just subtract (center * scale)
    ref.current.position.x = -center.x * scale;
    ref.current.position.y = -box.min.y * scale; // Sit on floor (0y)
    ref.current.position.z = -center.z * scale;

  }, [clone, dimensions, scaleCorrection]);

  return (
    <group position={position}>
      <primitive ref={ref} object={clone} castShadow={castShadow} receiveShadow={receiveShadow} />
    </group>
  );
}

export function Table({ dimensions = { width: 1.5, height: 0.8, depth: 0.8 } }) {
  return (
    <AutoScaledModel
      url="kenney/table.glb"
      dimensions={dimensions}
      position={[0, 0, 0]}
    />
  );
}
preloadModel('kenney/table.glb', useGLTF.preload);

export function Chair({ dimensions = { width: 0.5, height: 0.9, depth: 0.5 } }) {
  return (
    <AutoScaledModel
      url="kenney/chairModernCushion.glb"
      dimensions={{ width: dimensions.width, height: dimensions.height }} // Height priority
    />
  );
}
preloadModel('kenney/chairModernCushion.glb', useGLTF.preload);

export function Wardrobe({ dimensions = { width: 1.2, height: 2.4, depth: 0.6 }, config = {} }) {
  return (
    <AutoScaledModel
      url="kenney/bookcaseOpen.glb"
      dimensions={dimensions}
    />
  );
}
preloadModel('kenney/bookcaseOpen.glb', useGLTF.preload);

export function Bed({ dimensions = { width: 2, height: 0.6, depth: 2.0 } }) {
  return (
    <AutoScaledModel
      url="kenney/bedDouble.glb"
      dimensions={dimensions}
    />
  );
}
preloadModel('kenney/bedDouble.glb', useGLTF.preload);

export function Sofa({ dimensions = { width: 2.2, height: 0.85, depth: 0.95 } }) {
  return (
    <AutoScaledModel
      url="kenney/loungeSofa.glb"
      dimensions={dimensions}
    />
  );
}
preloadModel('kenney/loungeSofa.glb', useGLTF.preload);

export function Bookshelf({ dimensions = { width: 1, height: 2, depth: 0.35 } }) {
  return (
    <AutoScaledModel
      url="kenney/bookcaseClosedWide.glb"
      dimensions={dimensions}
    />
  );
}
preloadModel('kenney/bookcaseClosedWide.glb', useGLTF.preload);

export function Window({ dimensions = { width: 1.5, height: 1.2, floorDistance: 1 } }) {
  return (
    <group position={[0, dimensions.floorDistance + dimensions.height / 2, 0]}>
      <AutoScaledModel
        url="window/picture_window.glb"
        dimensions={{ width: dimensions.width, height: dimensions.height }}
        position={[0, -dimensions.height / 2, 0]} // Center adjustment logic
      />
    </group>
  );
}

export function Door({ dimensions = { width: 0.9, height: 2.1 } }) {
  return (
    <group position={[0, dimensions.height / 2, 0]}>
      <AutoScaledModel url="kenney/doorwayOpen.glb" dimensions={dimensions} position={[0, -dimensions.height / 2, 0]} />
    </group>
  );
}
preloadModel('window/picture_window.glb', useGLTF.preload);
preloadModel('kenney/doorwayOpen.glb', useGLTF.preload);

export function Curtain({ dimensions = { width: 1.6, height: 2.2, depth: 0.15 } }) {
  const { width, height } = dimensions;
  const { scene } = useGLTF(getAssetUrl('curtain/indoor_curtain.glb'));
  const clone = useMemo(() => scene.clone(), [scene]);
  return (
    <primitive object={clone} scale={[1, 1, 1]} position={[0, height / 2, 0]} castShadow receiveShadow />
  );
}
preloadModel('curtain/indoor_curtain.glb', useGLTF.preload);

export function Rug({ dimensions = { width: 2, height: 0.02, depth: 3 } }) {
  return (
    <AutoScaledModel
      url="kenney/rugRectangle.glb"
      dimensions={dimensions}
    />
  );
}
preloadModel('kenney/rugRectangle.glb', useGLTF.preload);

export function Art({ dimensions = { width: 1.0, height: 1.2, depth: 0.05 } }) {
  const { width, height } = dimensions;
  const { scene } = useGLTF(getAssetUrl('art/painting_lowpoly.glb'));
  const clone = useMemo(() => scene.clone(), [scene]);
  return (
    <primitive object={clone} scale={[5, 5, 5]} position={[0, height / 2 + 1, 0]} castShadow receiveShadow />
  );
}
preloadModel('art/painting_lowpoly.glb', useGLTF.preload);

export function Lamp({ dimensions = { width: 0.4, height: 1.6, depth: 0.4 } }) {
  return (
    <group>
      <AutoScaledModel url="kenney/lampRoundFloor.glb" dimensions={dimensions} />
      <pointLight position={[0, 1.4, 0]} intensity={1} distance={5} color="#ffdca8" castShadow />
    </group>
  );
}
preloadModel('kenney/lampRoundFloor.glb', useGLTF.preload);

export function CeilingLight({ dimensions = { width: 0.5, height: 0.15, depth: 0.5 } }) {
  const { width, height } = dimensions;
  return (
    <group>
      {/* Mount */}
      <mesh position={[0, 0.02, 0]} material={matChrome}>
        <cylinderGeometry args={[0.1, 0.1, 0.04]} />
      </mesh>

      {/* Dome Shade (Emissive glass) */}
      <mesh position={[0, -height / 2, 0]} material={new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        roughness: 0.2,
        transmission: 0.9,
        thickness: 0.1,
        emissive: '#fffacd',
        emissiveIntensity: 0.5,
        side: THREE.DoubleSide
      })}>
        <sphereGeometry args={[width / 2, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} rotation={[Math.PI, 0, 0]} />
      </mesh>

      {/* Light Source */}
      <pointLight position={[0, -0.1, 0]} distance={10} intensity={1} color="#ffffff" />
    </group>
  );
}

export function Plant({ dimensions = { width: 0.5, height: 0.8, depth: 0.5 } }) {
  return (
    <AutoScaledModel
      url="kenney/pottedPlant.glb"
      dimensions={dimensions}
    />
  );
}
preloadModel('kenney/pottedPlant.glb', useGLTF.preload);

export function TV({ dimensions = { width: 1.4, height: 0.8, depth: 0.1 } }) {
  return (
    <AutoScaledModel url="kenney/televisionModern.glb" dimensions={dimensions} />
  );
}
preloadModel('kenney/televisionModern.glb', useGLTF.preload);

export function Mirror({ dimensions = { width: 0.8, height: 1.2, depth: 0.05 } }) {
  return (
    <group position={[0, dimensions.height / 2 + 1, 0]}>
      <AutoScaledModel url="kenney/bathroomMirror.glb" dimensions={dimensions} position={[0, -dimensions.height / 2, 0]} />
    </group>
  );
}
preloadModel('kenney/bathroomMirror.glb', useGLTF.preload);

export function Console({ dimensions = { width: 1.2, height: 0.8, depth: 0.4 } }) {
  return (
    <AutoScaledModel
      url="kenney/sideTableDrawers.glb"
      dimensions={dimensions}
    />
  );
}
preloadModel('kenney/sideTableDrawers.glb', useGLTF.preload);

export function Stool({ dimensions = { width: 0.45, height: 0.75, depth: 0.45 } }) {
  return <AutoScaledModel url="kenney/stoolBar.glb" dimensions={dimensions} />;
}
preloadModel('kenney/stoolBar.glb', useGLTF.preload);

export function Bench({ dimensions = { width: 1.2, height: 0.5, depth: 0.5 } }) {
  return <AutoScaledModel url="kenney/benchCushion.glb" dimensions={dimensions} />;
}
preloadModel('kenney/benchCushion.glb', useGLTF.preload);

export function Desk({ dimensions = { width: 1.4, height: 0.78, depth: 0.7 } }) {
  return <AutoScaledModel url="kenney/desk.glb" dimensions={dimensions} />;
}
preloadModel('kenney/desk.glb', useGLTF.preload);

export function Laptop({ dimensions = { width: 0.35, height: 0.04, depth: 0.25 } }) {
  return <AutoScaledModel url="kenney/laptop.glb" dimensions={dimensions} scaleCorrection={0.9} />;
}
preloadModel('kenney/laptop.glb', useGLTF.preload);

export function Ottoman({ dimensions = { width: 0.6, height: 0.45, depth: 0.6 } }) {
  const { width, height } = dimensions;
  return (
    <group>
      <RoundedBox
        args={[width, height, width]}
        position={[0, height / 2 + 0.05, 0]}
        radius={0.2} // Very round
        smoothness={8}
        material={matVelvet}
        castShadow
        receiveShadow
      />
      {/* Button tuft */}
      <mesh position={[0, height + 0.05, 0]} material={matVelvet}>
        <sphereGeometry args={[0.03]} />
      </mesh>
      {/* Feet */}
      <mesh position={[0, 0.025, 0]} material={matGold}>
        <cylinderGeometry args={[width * 0.8, width * 0.8, 0.05]} />
      </mesh>
    </group>
  );
}

export function Nightstand({ dimensions = { width: 0.5, height: 0.6, depth: 0.45 } }) {
  const { width, height, depth } = dimensions;
  return (
    <group>
      {/* Body */}
      <RoundedBox
        args={[width, height * 0.8, depth]}
        position={[0, height * 0.6, 0]}
        radius={0.02}
        material={matWood}
        castShadow
        receiveShadow
      />

      {/* Legs */}
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z], i) => (
        <mesh
          key={i}
          position={[x * (width / 2 - 0.04), height * 0.1, z * (depth / 2 - 0.04)]}
          rotation={[x * 0.1, 0, z * 0.1]} // Splayed legs
          material={matWood}
          castShadow
        >
          <cylinderGeometry args={[0.02, 0.015, height * 0.2, 8]} />
        </mesh>
      ))}

      {/* Drawer Fronts */}
      {[0.75, 0.45].map((y, i) => (
        <group key={i} position={[0, height * y, depth / 2 + 0.01]}>
          <RoundedBox args={[width - 0.04, height * 0.25, 0.02]} radius={0.005} material={matDarkWood} />
          <mesh position={[0, 0, 0.02]} material={matGold}>
            <sphereGeometry args={[0.015]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
