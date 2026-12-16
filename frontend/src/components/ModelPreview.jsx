import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import ViewCube from './ViewCube';
import NavigationHint from './NavigationHint';
import { createCameraNavigator } from '../utils/cameraNavigator';
import { stlComponents } from '../utils/stlComponents';
import {
  colourForModelGroup,
  formatModelDimensions,
  inspectStlBuffer,
  matchModelParts,
  MAX_PREVIEW_TRIANGLES,
} from '../utils/modelPreview';

const PREVIEW_HEIGHT = 360;

const disposeScene = (scene) => {
  scene.traverse((object) => {
    if (!object.geometry) return;
    object.geometry?.dispose();
    if (Array.isArray(object.material)) object.material.forEach((material) => material.dispose());
    else object.material?.dispose();
  });
};

const ModelPreview = ({ file, groups, selectedIds, highlightedGroupId, highlightedPartKey, fallback }) => {
  const { t } = useTranslation();
  const hostRef = useRef(null);
  const [status, setStatus] = useState({ kind: 'loading' });
  const [viewNavigator, setViewNavigator] = useState(null);
  const [separated, setSeparated] = useState(false);
  const target = useRef(0);
  const solids = useRef([]);

  useEffect(() => {
    target.current = Number(separated);
  }, [separated]);

  useEffect(() => {
    if (!groups) return;
    for (const { mesh, edges, groupId, key, timber } of solids.current) {
      const visible = highlightedGroupId
        ? groupId === highlightedGroupId && (!highlightedPartKey || key === highlightedPartKey)
        : selectedIds.has(groupId);
      mesh.material.opacity = visible ? 1 : .09;
      mesh.material.color.set(visible && highlightedGroupId ? colourForModelGroup(groupId) : timber);
      mesh.material.depthWrite = visible;
      edges.visible = visible;
    }
  }, [groups, selectedIds, highlightedGroupId, highlightedPartKey, status]);

  useEffect(() => {
    let cancelled = false;
    let renderer;
    let scene;
    let controls;
    let geometry;
    let navigator;
    let animationFrame;
    let resizeObserver;
    let resizeHandler;

    const cleanup = () => {
      cancelled = true;
      solids.current = [];
      if (animationFrame) cancelAnimationFrame(animationFrame);
      navigator?.dispose();
      resizeObserver?.disconnect();
      if (resizeHandler) window.removeEventListener('resize', resizeHandler);
      controls?.dispose();
      if (scene) disposeScene(scene);
      geometry?.dispose();
      renderer?.dispose();
      if (renderer?.domElement?.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
    };

    const load = async () => {
      setStatus({ kind: 'loading' });
      setViewNavigator(null);
      try {
        const buffer = await file.arrayBuffer();
        if (cancelled) return;

        const inspection = inspectStlBuffer(buffer);
        if (!inspection.ok) {
          setStatus({ kind: inspection.reason });
          return;
        }

        geometry = new STLLoader().parse(buffer);
        const triangleCount = geometry.getAttribute('position')?.count / 3;
        if (!Number.isFinite(triangleCount) || triangleCount === 0) {
          throw new Error('empty');
        }
        if (triangleCount > MAX_PREVIEW_TRIANGLES) {
          setStatus({ kind: 'too-complex' });
          geometry.dispose();
          return;
        }

        geometry.computeBoundingBox();
        if (!geometry.boundingBox) throw new Error('no-bounds');
        // Reported as X × Y × Z of the file, whatever way up it is drawn.
        const fileSize = geometry.boundingBox.getSize(new THREE.Vector3());

        // STL and CAD files are Z-up; the scene is Y-up. Without this a
        // bench is drawn lying on its side.
        geometry.rotateX(-Math.PI / 2);
        geometry.computeBoundingBox();
        const bounds = geometry.boundingBox;
        const size = bounds.getSize(new THREE.Vector3());
        const center = bounds.getCenter(new THREE.Vector3());
        geometry.translate(-center.x, -center.y, -center.z);
        const components = stlComponents(geometry.attributes.position.array);
        const boxes = components.map(points => new THREE.Box3().setFromArray(points));
        const matches = groups && matchModelParts(groups, boxes.map(box => box.getSize(new THREE.Vector3()).toArray()));
        if (groups && !matches) {
          geometry.dispose();
          setStatus({ kind: 'unmatched' });
          return;
        }

        const host = hostRef.current;
        if (!host || cancelled) {
          geometry.dispose();
          return;
        }

        scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(35, 1, 1, 1000000);
        const maxDimension = Math.max(size.x, size.y, size.z, 1);
        camera.position.set(1, .9, 1.85).multiplyScalar(maxDimension);
        camera.lookAt(0, 0, 0);

        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.domElement.style.display = 'block';
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        renderer.domElement.tabIndex = 0;
        renderer.domElement.setAttribute('aria-label', t('modelUi.previewCanvasAria'));
        host.replaceChildren(renderer.domElement);

        if (components.length) {
          solids.current = components.map((points, index) => {
            const part = new THREE.BufferGeometry();
            part.setAttribute('position', new THREE.BufferAttribute(points, 3));
            part.computeVertexNormals();
            const delta = boxes[index].getCenter(new THREE.Vector3()).multiplyScalar(.36);
            const timber = delta.y > 0 ? 0xd7a26b : 0xbc844e;
            const mesh = new THREE.Mesh(part, new THREE.MeshStandardMaterial({
              color: timber, roughness: .88, transparent: true,
            }));
            const edges = new THREE.LineSegments(new THREE.EdgesGeometry(part),
              new THREE.LineBasicMaterial({ color: 0x694426, transparent: true, opacity: .6 }));
            mesh.add(edges);
            scene.add(mesh);
            return { mesh, edges, delta, timber, ...matches?.[index] };
          });
        } else {
          scene.add(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0xcf955c, roughness: .82 })));
        }
        scene.add(new THREE.HemisphereLight(0xffffff, 0xdfcbbb, 1.9));
        const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
        keyLight.position.set(maxDimension, maxDimension * 2, maxDimension);
        scene.add(keyLight);

        const gridSize = Math.max(maxDimension * 2.4, 100);
        const grid = new THREE.GridHelper(gridSize, 12, 0xb1aa99, 0xd6d2c2);
        grid.position.y = -size.y / 2;
        grid.material.transparent = true;
        grid.material.opacity = .4;
        scene.add(grid);

        controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.minDistance = Math.max(maxDimension * 0.2, 0.1);
        controls.maxDistance = maxDimension * 10;
        controls.target.set(0, 0, 0);
        controls.listenToKeyEvents(renderer.domElement);
        controls.update();
        navigator = createCameraNavigator({
          camera,
          controls,
          panBindings: { mouse: THREE.MOUSE.PAN, touch: THREE.TOUCH.PAN },
        });
        setViewNavigator(navigator);

        const resize = () => {
          if (!renderer || !host) return;
          const width = Math.max(host.clientWidth, 1);
          const height = Math.max(host.clientHeight, 1);
          camera.aspect = width / height;
          camera.zoom = Math.min(1, camera.aspect * .8);
          camera.setViewOffset(width, height, width > 485 ? width * .045 : 0, width > 485 ? 0 : -height * .09, width, height);
          camera.updateProjectionMatrix();
          renderer.setSize(width, height, false);
        };
        resize();
        if (typeof ResizeObserver === 'function') {
          resizeObserver = new ResizeObserver(resize);
          resizeObserver.observe(host);
        } else {
          resizeHandler = resize;
          window.addEventListener('resize', resizeHandler);
        }

        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
        let progress = 0;
        const render = () => {
          if (cancelled) return;
          if (progress !== target.current) {
            const diff = target.current - progress;
            progress = reduced.matches || Math.abs(diff) < .001 ? target.current : progress + diff * .15;
            for (const { mesh, delta } of solids.current) mesh.position.copy(delta).multiplyScalar(progress);
          }
          controls.update();
          renderer.render(scene, camera);
          animationFrame = requestAnimationFrame(render);
        };
        render();
        setStatus({ kind: 'ready', dimensions: formatModelDimensions(fileSize), separable: !!components.length });
      } catch {
        if (!cancelled) {
          cleanup();
          setViewNavigator(null);
          setStatus({ kind: 'unavailable' });
        }
      }
    };

    load();
    return cleanup;
  }, [file, groups, t]);

  const statusMessage = {
    loading: t('modelUi.previewLoading'),
    'too-large': t('modelUi.previewTooLarge'),
    'too-complex': t('modelUi.previewTooComplex'),
    malformed: t('modelUi.previewUnavailable'),
    unsupported: t('modelUi.previewUnavailable'),
    unavailable: t('modelUi.previewUnavailable'),
  }[status.kind];

  if (fallback && !['ready', 'loading'].includes(status.kind)) return fallback;
  return (
    <section className="assembly-preview" aria-label={t('modelUi.previewTitle')}>
      <div className="assembly-tools">
        <p className="synthetic" role="status">
          {status.kind === 'ready' ? t('modelUi.previewDimensions', { dimensions: status.dimensions }) : statusMessage}
        </p>
        {status.separable && <button type="button" className="btn-text" onClick={() => setSeparated(value => !value)}>
          {t(separated ? 'workbench.assemble' : 'workbench.separate')}
        </button>}
      </div>
      <div style={{ position: 'relative' }}>
        <div
          ref={hostRef}
          role="img"
          aria-label={status.kind === 'ready'
            ? t('modelUi.previewCanvasWithDimensions', { dimensions: status.dimensions })
            : t('modelUi.previewCanvasAria')}
          style={{
            height: `${PREVIEW_HEIGHT}px`,
            border: '1px solid var(--ink-4)',
            borderRadius: '14px',
            overflow: 'hidden',
            background: 'var(--ground-2)',
          }}
        />
        <ViewCube navigator={viewNavigator} />
      </div>
      {status.kind === 'ready' && <NavigationHint />}
    </section>
  );
};

export default ModelPreview;
