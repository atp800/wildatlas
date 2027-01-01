export type MapPoint = { longitude: number; latitude: number };

export interface MapFrame {
  width: number;
  height: number;
  lon: number;
  lat: number;
  zoom: number;
  /** Pixels per degree of longitude. */
  scale: number;
  /** Pixels per degree of latitude, after the map's vertical stretch. */
  verticalScale: number;
  stretch: number;
  /** Screen y coordinate of the centre latitude. */
  originY: number;
  overview: boolean;
  moving: boolean;
  project(point: MapPoint): { x: number; y: number };
}

export const MAP_STRETCH = 1.15;
export const MIN_MAP_ZOOM = 1;
export const MAX_MAP_ZOOM = 300;
/** Zoom level at which the world view gives way to route/local detail. */
export const OVERVIEW_ZOOM = 2.5;
/** Pixels per degree at which local places and the detailed coastline show. */
export const LOCAL_MAP_SCALE = 24;
export const MAP_SETTLE_DELAY = 140;
export const DRAG_THRESHOLD = 5;
export const WILDLIFE_CLUSTER_MARKER_RADIUS = 14;

export const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));

/** Shared label offset for wildlife pins so both maps place labels the same way. */
export function wildlifeLabelRadius(hasImage: boolean, scale: number) {
  return hasImage ? (scale >= LOCAL_MAP_SCALE ? 22 : 14) : 14;
}

/** Both maps show the simple coast while moving and the detailed coast once settled. */
export function shouldShowDetailedCoast(frame: MapFrame, hasRoute = false) {
  return !frame.moving && (frame.scale >= LOCAL_MAP_SCALE || (hasRoute && frame.zoom >= OVERVIEW_ZOOM));
}

export interface MapControllerOptions {
  fitScale: (width: number, height: number, stretch: number) => number;
  stretch?: () => number;
  originY?: (frame: { width: number; height: number; scale: number; zoom: number }) => number;
  onRender: (frame: MapFrame) => void;
  onSettle?: (frame: MapFrame) => void;
  /** Desktop only: reaching the world view through a gesture resets the route selection. */
  onReachedMinZoom?: () => void;
  onRelease?: () => void;
  settleDelay?: number;
  maxZoom?: number;
}

export interface MapAttachOptions {
  pointerTarget: HTMLElement;
  wheelTarget?: EventTarget | null;
  ignoreSelector?: string;
  onTap?: (event: PointerEvent) => void;
}

export interface MapController {
  readonly frame: MapFrame;
  readonly fitScale: number;
  readonly moving: boolean;
  readonly isPointerDown: boolean;
  readonly atMinZoom: boolean;
  readonly wasDragged: boolean;
  setViewport(width: number, height: number): MapFrame;
  setCamera(camera: Partial<{ lon: number; lat: number; zoom: number }>): MapFrame;
  getCamera(): { lon: number; lat: number; zoom: number };
  zoomBy(factor: number, x?: number, y?: number): boolean;
  /** Draw a moving frame now and do the full settled render when movement stops. */
  gesture(): void;
  /** Draw immediately with the settled view and run the settle work. */
  settleNow(): void;
  cancel(): void;
  attach(options: MapAttachOptions): () => void;
}

const ACTION_SELECTOR = 'button, a, input, select, textarea, label';

export function createMapController(options: MapControllerOptions): MapController {
  const settleDelay = options.settleDelay ?? MAP_SETTLE_DELAY;
  const maxZoom = options.maxZoom ?? MAX_MAP_ZOOM;
  let width = 0;
  let height = 0;
  const camera = { lon: 0, lat: 0, zoom: MIN_MAP_ZOOM };
  let frameId = 0;
  let settleTimer: number | undefined;
  let settleFrameId = 0;
  let gestureRequested = false;
  let pendingPanX = 0;
  let pendingPanY = 0;
  let pendingZoom = 1;
  let pendingZoomX = 0;
  let pendingZoomY = 0;
  const pointers = new Map<number, { x: number; y: number }>();
  let tapStart: { id: number; x: number; y: number } | undefined;
  let dragged = false;

  const stretchValue = () => options.stretch?.() ?? MAP_STRETCH;
  const originFor = (scale: number, zoom: number, currentHeight = height) =>
    options.originY ? options.originY({ width, height: currentHeight, scale, zoom }) : currentHeight / 2;

  function fitScale(widthValue = width, heightValue = height, stretch = stretchValue()) {
    return options.fitScale(widthValue, heightValue, stretch);
  }

  function clampCamera() {
    const stretch = stretchValue();
    camera.zoom = Math.max(MIN_MAP_ZOOM, Math.min(maxZoom, camera.zoom));
    const scale = fitScale() * camera.zoom;
    if (!width || !height || !Number.isFinite(scale) || scale <= 0) return;
    camera.lon = clamp(camera.lon, Math.max(0, 180 - width * .45 / scale));
    camera.lat = clamp(camera.lat, Math.max(0, 90 - height * .4 / (scale * stretch)));
  }

  function buildFrame(moving: boolean): MapFrame {
    clampCamera();
    const stretch = stretchValue();
    const scale = fitScale() * camera.zoom;
    const verticalScale = scale * stretch;
    const originY = originFor(scale, camera.zoom);
    const lon = camera.lon;
    const lat = camera.lat;
    return {
      width, height, lon, lat, zoom: camera.zoom, scale, verticalScale, stretch, originY,
      overview: camera.zoom < OVERVIEW_ZOOM,
      moving,
      project: (point: MapPoint) => ({
        x: width / 2 + (point.longitude - lon) * scale,
        y: originY + (lat - point.latitude) * verticalScale,
      }),
    };
  }

  function isMoving() {
    return Boolean(frameId || settleTimer !== undefined || settleFrameId);
  }

  function emit(moving: boolean) {
    if (!width || !height) return;
    const frame = buildFrame(moving);
    options.onRender(frame);
    if (!moving) options.onSettle?.(frame);
  }

  function cancelSettle() {
    if (settleTimer !== undefined) {
      window.clearTimeout(settleTimer);
      settleTimer = undefined;
    }
    if (settleFrameId) {
      cancelAnimationFrame(settleFrameId);
      settleFrameId = 0;
    }
  }

  function cancel() {
    if (frameId) {
      cancelAnimationFrame(frameId);
      frameId = 0;
    }
    cancelSettle();
    gestureRequested = false;
    pendingPanX = pendingPanY = 0;
    pendingZoom = 1;
  }

  function armSettle() {
    cancelSettle();
    settleTimer = window.setTimeout(() => {
      settleTimer = undefined;
      settleFrameId = requestAnimationFrame(() => {
        settleFrameId = 0;
        if (!frameId) emit(false);
      });
    }, settleDelay);
  }

  function zoomAt(factor: number, x: number, y: number) {
    if (!width || !height) return false;
    const stretch = stretchValue();
    const fit = fitScale();
    const oldZoom = camera.zoom;
    const newZoom = Math.max(MIN_MAP_ZOOM, Math.min(maxZoom, oldZoom * factor));
    if (newZoom === oldZoom) return false;
    const oldScale = fit * oldZoom;
    const nextScale = fit * newZoom;
    camera.lon += (x - width / 2) * (1 / oldScale - 1 / nextScale);
    camera.lat += ((y - originFor(nextScale, newZoom)) / nextScale
      - (y - originFor(oldScale, oldZoom)) / oldScale) / stretch;
    camera.zoom = newZoom;
    clampCamera();
    return true;
  }

  function scheduleGesture() {
    if (!width || !height) {
      cancel();
      return;
    }
    if (!frameId) frameId = requestAnimationFrame(flushGesture);
  }

  function flushGesture() {
    frameId = 0;
    if (!width || !height) return;
    const requested = gestureRequested;
    gestureRequested = false;
    const panX = pendingPanX, panY = pendingPanY;
    const zoom = pendingZoom, zoomX = pendingZoomX, zoomY = pendingZoomY;
    pendingPanX = pendingPanY = 0;
    pendingZoom = 1;
    let zoomed = false;
    if (zoom !== 1) zoomed = zoomAt(zoom, zoomX, zoomY);
    if (panX || panY) {
      const stretch = stretchValue();
      const scale = fitScale() * camera.zoom;
      camera.lon -= panX / scale;
      camera.lat += panY / (scale * stretch);
      clampCamera();
    }
    const changed = requested || zoomed || panX !== 0 || panY !== 0;
    if (!changed) return;
    if (zoomed && camera.zoom === MIN_MAP_ZOOM && options.onReachedMinZoom) {
      options.onReachedMinZoom();
      return;
    }
    emit(true);
    armSettle();
  }

  function pointerDistance() {
    const [a, b] = pointers.values();
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function pointerMidpoint() {
    const [a, b] = pointers.values();
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }

  function endPointer(pointerId: number, onTap?: (event: PointerEvent) => void, event?: PointerEvent) {
    const hadPointer = pointers.delete(pointerId);
    if (tapStart?.id === pointerId) {
      tapStart = undefined;
      if (event && onTap && hadPointer && !dragged && pointers.size === 0) onTap(event);
    }
    if (hadPointer && !pointers.size) options.onRelease?.();
  }

  function attach(attachOptions: MapAttachOptions) {
    const { pointerTarget } = attachOptions;
    const wheelTarget = attachOptions.wheelTarget ?? pointerTarget;
    const ignore = attachOptions.ignoreSelector ?? ACTION_SELECTOR;

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0 || !(event.target instanceof Element)) return;
      if (!pointers.size) dragged = false;
      if (event.target.closest(ignore)) return;
      pointerTarget.setPointerCapture?.(event.pointerId);
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      tapStart = pointers.size === 1
        ? { id: event.pointerId, x: event.clientX, y: event.clientY }
        : undefined;
    };

    const onPointerMove = (event: PointerEvent) => {
      const previous = pointers.get(event.pointerId);
      if (!previous) return;
      if (tapStart?.id === event.pointerId
        && Math.hypot(event.clientX - tapStart.x, event.clientY - tapStart.y) > DRAG_THRESHOLD) {
        tapStart = undefined;
        dragged = true;
      }
      const beforeDistance = pointers.size === 2 ? pointerDistance() : 0;
      const beforeMidpoint = pointers.size === 2 ? pointerMidpoint() : undefined;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (beforeDistance && beforeMidpoint) {
        const midpoint = pointerMidpoint();
        const rect = pointerTarget.getBoundingClientRect();
        pendingPanX += midpoint.x - beforeMidpoint.x;
        pendingPanY += midpoint.y - beforeMidpoint.y;
        pendingZoom *= pointerDistance() / beforeDistance;
        pendingZoomX = midpoint.x - rect.left;
        pendingZoomY = midpoint.y - rect.top;
        scheduleGesture();
      } else if (pointers.size === 1) {
        pendingPanX += event.clientX - previous.x;
        pendingPanY += event.clientY - previous.y;
        scheduleGesture();
      }
    };

    const onPointerUp = (event: PointerEvent) => endPointer(event.pointerId, attachOptions.onTap, event);
    const onPointerCancel = (event: PointerEvent) => endPointer(event.pointerId);
    const onLostPointerCapture = (event: PointerEvent) => endPointer(event.pointerId);

    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey || !event.cancelable) return;
      event.preventDefault();
      const rect = pointerTarget.getBoundingClientRect();
      const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
      pendingZoom *= Math.exp(-clamp(event.deltaY * unit, 60) / 100);
      pendingZoomX = event.clientX - rect.left;
      pendingZoomY = event.clientY - rect.top;
      scheduleGesture();
    };

    pointerTarget.addEventListener('pointerdown', onPointerDown);
    pointerTarget.addEventListener('pointermove', onPointerMove);
    pointerTarget.addEventListener('pointerup', onPointerUp);
    pointerTarget.addEventListener('pointercancel', onPointerCancel);
    pointerTarget.addEventListener('lostpointercapture', onLostPointerCapture);
    wheelTarget.addEventListener('wheel', onWheel as EventListener, { passive: false });

    return () => {
      pointerTarget.removeEventListener('pointerdown', onPointerDown);
      pointerTarget.removeEventListener('pointermove', onPointerMove);
      pointerTarget.removeEventListener('pointerup', onPointerUp);
      pointerTarget.removeEventListener('pointercancel', onPointerCancel);
      pointerTarget.removeEventListener('lostpointercapture', onLostPointerCapture);
      wheelTarget.removeEventListener('wheel', onWheel as EventListener);
    };
  }

  return {
    get frame() { return buildFrame(isMoving()); },
    get fitScale() { return fitScale(); },
    get moving() { return isMoving(); },
    get isPointerDown() { return pointers.size > 0; },
    get atMinZoom() { return camera.zoom <= MIN_MAP_ZOOM + 1e-9; },
    get wasDragged() { return dragged; },
    setViewport(widthValue, heightValue) {
      width = Math.max(0, widthValue);
      height = Math.max(0, heightValue);
      return buildFrame(isMoving());
    },
    setCamera(patch) {
      if (patch.lon !== undefined && Number.isFinite(patch.lon)) camera.lon = patch.lon;
      if (patch.lat !== undefined && Number.isFinite(patch.lat)) camera.lat = patch.lat;
      if (patch.zoom !== undefined && Number.isFinite(patch.zoom)) camera.zoom = patch.zoom;
      return buildFrame(isMoving());
    },
    getCamera() { return { ...camera }; },
    zoomBy(factor, x = width / 2, y = height / 2) {
      return zoomAt(factor, x, y);
    },
    gesture() {
      gestureRequested = true;
      scheduleGesture();
    },
    settleNow() {
      cancel();
      emit(false);
    },
    cancel,
    attach,
  };
}
