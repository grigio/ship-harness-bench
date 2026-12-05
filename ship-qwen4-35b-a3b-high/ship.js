import * as THREE from 'three';

// A small, stylized sailing/motor ship built from primitives.

export function createShip(scene) {
  const ship = new THREE.Group();

  const hullMat = new THREE.MeshStandardMaterial({ color: 0x7a1f1f, roughness: 0.7, metalness: 0.1 });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0xd9c9a3, roughness: 0.9 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 0.85 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf2f0e8, roughness: 0.6 });
  const darkMat  = new THREE.MeshStandardMaterial({ color: 0x222831, roughness: 0.5 });

  // --- hull ---
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-5.0, 0.0);
  hullShape.lineTo(3.6, 0.0);
  hullShape.quadraticCurveTo(5.6, 0.25, 6.1, 1.5);   // bow
  hullShape.lineTo(-5.4, 1.5);                        // deck
  hullShape.quadraticCurveTo(-5.9, 0.7, -5.0, 0.0);  // stern
  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 3.0, bevelEnabled: true, bevelThickness: 0.7,
    bevelSize: 0.6, bevelSegments: 4, curveSegments: 14,
  });
  // extrusion along +Z; rotate so ship length runs along Z, width along X
  hullGeo.rotateY(-Math.PI / 2);
  hullGeo.translate(1.5, 0, 0);
  const hull = new THREE.Mesh(hullGeo, hullMat);
  hull.castShadow = true;
  ship.add(hull);

  // --- deck ---
  const deck = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.18, 9.6), deckMat);
  deck.position.set(0, 1.55, -0.4);
  ship.add(deck);

  // --- cabin ---
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.7, 3.4), whiteMat);
  cabin.position.set(0, 2.5, -1.6);
  cabin.castShadow = true;
  ship.add(cabin);

  const cabinRoof = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.15, 3.7), woodMat);
  cabinRoof.position.set(0, 3.42, -1.6);
  ship.add(cabinRoof);

  // windows
  const winGeo = new THREE.BoxGeometry(0.55, 0.5, 0.06);
  const winMat = new THREE.MeshStandardMaterial({ color: 0x1a2c3f, roughness: 0.2, metalness: 0.6 });
  for (const [x, z, ry] of [
    [-0.8, -3.32, 0], [0.8, -3.32, 0],
    [1.52, -1.6, Math.PI / 2], [-1.52, -1.6, Math.PI / 2],
  ]) {
    const w = new THREE.Mesh(winGeo, winMat);
    w.position.set(x, 2.7, z);
    w.rotation.y = ry;
    ship.add(w);
  }

  // --- mast with a small flag ---
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 5.2, 8), woodMat);
  mast.position.set(0, 4.2, 1.8);
  ship.add(mast);

  const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6), woodMat);
  crossbar.rotation.z = Math.PI / 2;
  crossbar.position.set(0, 5.6, 1.8);
  ship.add(crossbar);

  const flag = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 0.55),
    new THREE.MeshStandardMaterial({ color: 0xe8b23a, side: THREE.DoubleSide, roughness: 0.8 })
  );
  flag.position.set(0.62, 6.3, 1.8);
  ship.add(flag);

  // --- funnel ---
  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 1.3, 10), darkMat);
  funnel.position.set(0, 3.9, -0.2);
  ship.add(funnel);

  // --- railing posts + bow rail ---
  const postGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.7, 5);
  for (let i = 0; i < 9; i++) {
    const z = -4.6 + i * 1.15;
    for (const x of [-2.15, 2.15]) {
      const p = new THREE.Mesh(postGeo, woodMat);
      p.position.set(x, 1.95, z);
      ship.add(p);
    }
  }
  for (const x of [-2.15, 2.15]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 9.4, 5), woodMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.set(x, 2.28, -0.2);
    ship.add(rail);
  }

  // --- lantern at the bow that glows at night ---
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xfff2c0, emissive: 0x000000, roughness: 0.4,
  });
  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), lanternMat);
  lantern.position.set(0, 2.1, 5.2);
  ship.add(lantern);
  const lanternLight = new THREE.PointLight(0xffdf9e, 0, 22, 2);
  lanternLight.position.copy(lantern.position);
  ship.add(lanternLight);

  scene.add(ship);
  return { ship, flag, lanternMat, lanternLight };
}