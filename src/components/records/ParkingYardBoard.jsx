import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CopyPlus, Hand, Layers3, LogOut, Maximize2, MousePointer2, Move, PanelLeftClose, PanelLeftOpen, PenLine, Redo2, RotateCcw, Save, Settings2, Square, Trash2, Undo2, ZoomIn, ZoomOut } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../lib/api.js';
import { ConfirmDialog, InputDialog } from '../ui.jsx';

const empty = { name: 'Main Parking Lot', canvas: { width: 2000, height: 1200, gridSize: 20 }, roads: [] };
const statusColor = { Available: '#22c55e', Occupied: '#ef4444', Reserved: '#f59e0b', Blocked: '#64748b', Maintenance: '#8b5cf6' };
const path = (points = []) => points.length < 2 ? '' : `M ${points.map(([x, y]) => `${x} ${y}`).join(' L ')}`;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const getSvg = (event) => {
  const svg = event.currentTarget instanceof SVGSVGElement ? event.currentTarget : event.currentTarget.ownerSVGElement;
  return svg;
};
const captureSvgPointer = (event) => getSvg(event)?.setPointerCapture?.(event.pointerId);
const getPoint = (event, canvas) => {
  const svg = getSvg(event);
  const transform = svg?.getScreenCTM();
  if (!svg || !transform) return { x: 0, y: 0 };
  const point = svg.createSVGPoint();
  point.x = event.clientX;
  point.y = event.clientY;
  const local = point.matrixTransform(transform.inverse());
  return { x: clamp(local.x, 0, canvas.width), y: clamp(local.y, 0, canvas.height) };
};
const frame = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) });
const pointLineDistance = (point, start, end) => {
  const [x, y] = point; const [x1, y1] = start; const [x2, y2] = end;
  const length = Math.hypot(x2 - x1, y2 - y1);
  return length ? Math.abs((x2 - x1) * (y1 - y) - (x1 - x) * (y2 - y1)) / length : Math.hypot(x - x1, y - y1);
};
const simplifyPath = (points, tolerance = 18) => {
  if (points.length < 3) return points;
  let greatest = tolerance; let splitAt = -1;
  for (let index = 1; index < points.length - 1; index += 1) {
    const distance = pointLineDistance(points[index], points[0], points.at(-1));
    if (distance > greatest) { greatest = distance; splitAt = index; }
  }
  if (splitAt < 0) return [points[0], points.at(-1)];
  return [...simplifyPath(points.slice(0, splitAt + 1), tolerance).slice(0, -1), ...simplifyPath(points.slice(splitAt), tolerance)];
};
const cleanRoad = (rawPoints) => simplifyPath(rawPoints).reduce((result, end, index) => {
  if (!index) return [end];
  const start = result.at(-1); const dx = end[0] - start[0]; const dy = end[1] - start[1];
  if (Math.abs(dx) > Math.abs(dy) * 1.45) return [...result, [end[0], start[1]]];
  if (Math.abs(dy) > Math.abs(dx) * 1.45) return [...result, [start[0], end[1]]];
  return [...result, end];
}, []);
const blockBounds = (slots) => {
  const left = Math.min(...slots.map((slot) => slot.layout.x)); const top = Math.min(...slots.map((slot) => slot.layout.y));
  const right = Math.max(...slots.map((slot) => slot.layout.x + slot.layout.width)); const bottom = Math.max(...slots.map((slot) => slot.layout.y + slot.layout.height));
  return { x: left - 16, y: top - 16, width: right - left + 32, height: bottom - top + 32, center: { x: (left + right) / 2, y: (top + bottom) / 2 } };
};
const resizeBlockGaps = (slots, deltaX, canvasWidth) => {
  if (!slots.length) return [];
  const left = Math.min(...slots.map((slot) => slot.layout.x));
  const right = Math.max(...slots.map((slot) => slot.layout.x + slot.layout.width));
  const width = right - left;
  if (width <= 0) return slots.map((slot) => slot.layout);

  let minimumScale = 0.1;
  slots.forEach((first, firstIndex) => {
    slots.slice(firstIndex + 1).forEach((second) => {
      const verticalOverlap = Math.min(first.layout.y + first.layout.height, second.layout.y + second.layout.height) >
        Math.max(first.layout.y, second.layout.y);
      const centerDistance = Math.abs(
        (first.layout.x + first.layout.width / 2) - (second.layout.x + second.layout.width / 2)
      );
      if (verticalOverlap && centerDistance > 0) {
        minimumScale = Math.max(minimumScale, (first.layout.width + second.layout.width) / (2 * centerDistance));
      }
    });
  });

  const maximumScale = (canvasWidth - left) / width;
  const scale = clamp(1 + deltaX / width, Math.min(minimumScale, maximumScale), maximumScale);
  return slots.map((slot) => ({
    ...slot.layout,
    x: Math.round(left + (slot.layout.x + slot.layout.width / 2 - left) * scale - slot.layout.width / 2),
  }));
};
const rotatedLayout = (layout, center, degrees) => {
  const radians = degrees * Math.PI / 180; const x = layout.x + layout.width / 2; const y = layout.y + layout.height / 2;
  const rotatedX = center.x + (x - center.x) * Math.cos(radians) - (y - center.y) * Math.sin(radians);
  const rotatedY = center.y + (x - center.x) * Math.sin(radians) + (y - center.y) * Math.cos(radians);
  return { ...layout, x: rotatedX - layout.width / 2, y: rotatedY - layout.height / 2, rotation: (layout.rotation || 0) + degrees };
};
const normaliseRotation = (degrees) => ((Number(degrees) % 360) + 360) % 360;

export function ParkingYardBoard({ title, rows, loading, error, onRetry, canConfigure = false }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const routeLotId = searchParams.get('lotId') || '';
  const [tool, setTool] = useState(routeLotId && canConfigure ? 'move' : 'select');
  const [gesture, setGesture] = useState(null);
  const [selected, setSelected] = useState(null);
  const [undo, setUndo] = useState([]);
  const [redo, setRedo] = useState([]);
  const [zoom, setZoom] = useState(1);
  const [viewCenter, setViewCenter] = useState(null);
  const [snap, setSnap] = useState(true);
  const [leftPanelOpen, setLeftPanelOpen] = useState(false);
  const [activeLot, setActiveLot] = useState(routeLotId);
  const [blockOrigin, setBlockOrigin] = useState(null);
  const [blockError, setBlockError] = useState('');
  const [slotError, setSlotError] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deleteConfirmation, setDeleteConfirmation] = useState(null);
  const [resetConfirmation, setResetConfirmation] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetPending, setResetPending] = useState(false);
  const [lotDialogOpen, setLotDialogOpen] = useState(false);
  const [newLotName, setNewLotName] = useState('');
  const [lotDialogError, setLotDialogError] = useState('');
  const [saveFeedback, setSaveFeedback] = useState(null);
  const [blockForm, setBlockForm] = useState({ columns: 2, count: 6, width: 60, height: 110, spacing: 18, columnGap: 30, direction: 'vertical', prefix: 'P-' });
  const rotationActiveRef = useRef(false);
  const finishGestureRef = useRef(null);

  const lots = useQuery({ queryKey: ['parking-lots'], queryFn: () => api.get('/parking/lots').then((r) => r.data), retry: false });
  const lotQuery = activeLot ? `?lotId=${activeLot}` : '';
  const layoutKey = ['parking-layout', activeLot];
  const q = useQuery({ queryKey: layoutKey, queryFn: () => api.get(`/parking/layout${lotQuery}`).then((r) => r.data), retry: false, onSuccess: () => qc.invalidateQueries({ queryKey: ['parking-lots'] }) });
  const data = q.data || {}; const layout = data.layout || empty; const canvas = layout.canvas || empty.canvas;
  const slots = data.slots || rows.filter((row) => row.layout?.x != null);
  const center = viewCenter || { x: canvas.width / 2, y: canvas.height / 2 };
  const viewWidth = canvas.width / zoom;
  const viewHeight = canvas.height / zoom;
  const viewBox = `${center.x - viewWidth / 2} ${center.y - viewHeight / 2} ${viewWidth} ${viewHeight}`;
  const refresh = () => { qc.invalidateQueries({ queryKey: layoutKey }); qc.invalidateQueries({ queryKey: ['parking/slots'] }); qc.invalidateQueries({ queryKey: ['selling-slots'] }); };

  useEffect(() => {
    setZoom(1);
    setViewCenter({ x: canvas.width / 2, y: canvas.height / 2 });
  }, [activeLot, canvas.width, canvas.height]);
  useEffect(() => {
    if (activeLot !== routeLotId) {
      setActiveLot(routeLotId);
      setSelected(null);
      setTool(routeLotId && canConfigure ? 'move' : 'select');
    }
  }, [activeLot, routeLotId, canConfigure]);

  const layoutMutation = useMutation({ mutationFn: (body) => api.put(`/parking/layout${lotQuery}`, body), onError: refresh });
  const createMutation = useMutation({
    mutationFn: (body) => api.post(`/parking/layout/slots${lotQuery}`, body),
    onSuccess: () => { setSlotError(''); refresh(); },
    onError: (error) => {
      setSlotError(error.response?.data?.error?.message || 'Unable to create the parking plot. Check its size and location.');
      refresh();
    },
  });
  const blockMutation = useMutation({
    mutationFn: (body) => api.post(`/parking/layout/slots/batch${lotQuery}`, body),
    onSuccess: () => { refresh(); setBlockOrigin(null); setTool('select'); },
    onError: (error) => setBlockError(error.response?.data?.error?.message || 'Unable to generate the parking spaces. Please review the measurements.'),
  });
  const editMutation = useMutation({
    mutationFn: ({ id, ...body }) => api.patch(`/parking/layout/slots/${id}`, body),
    onSuccess: () => { setSlotError(''); refresh(); },
    onError: (error) => {
      setSlotError(error.response?.data?.error?.message || 'Unable to save the selected plot. Please retry.');
      refresh();
    },
  });
  const blockEditMutation = useMutation({
    mutationFn: (updates) => api.patch(`/parking/layout/slots/batch${lotQuery}`, { updates }),
    onSuccess: refresh,
    onError: refresh,
  });
  const deleteMutation = useMutation({
    mutationFn: (ids) => Promise.all(ids.map((id) => api.delete(`/parking/slots/${id}`))),
    onSuccess: () => { setSelected(null); setDeleteError(''); setDeleteConfirmation(null); refresh(); },
    onError: (error) => {
      setDeleteError(error.response?.data?.error?.message || 'Unable to delete the selected parking spaces.');
      refresh();
    },
  });
  const publish = useMutation({
    mutationFn: () => api.post(`/parking/layout/publish${lotQuery}`),
    onSuccess: () => {
      refresh();
      qc.invalidateQueries({ queryKey: ['parking-lots'] });
    },
  });
  const hasPendingChanges = layoutMutation.isPending || createMutation.isPending || blockMutation.isPending ||
    editMutation.isPending || blockEditMutation.isPending || deleteMutation.isPending;
  const saveLayout = async () => {
    setSaveFeedback(null);
    try {
      await layoutMutation.mutateAsync({ name: layout.name, canvas, roads: layout.roads });
      await publish.mutateAsync();
      setSaveFeedback({ type: 'success', message: 'Parking layout saved and published.' });
    } catch (error) {
      setSaveFeedback({
        type: 'error',
        message: error.response?.data?.error?.message || 'Could not save the parking layout. Please try again.',
      });
    }
  };
  const createLot = useMutation({
    mutationFn: (body) => api.post('/parking/lots', body),
    onSuccess: (result) => {
      qc.invalidateQueries({ queryKey: ['parking-lots'] });
      setActiveLot(result.data._id);
      setSearchParams({ lotId: result.data._id }, { replace: true });
      setLotDialogOpen(false);
      setNewLotName('');
      setLotDialogError('');
    },
    onError: (error) => setLotDialogError(error.response?.data?.error?.message || 'Unable to create the parking lot.'),
  });

  const saveRoads = (roads, record = true) => {
    if (record) { setUndo((items) => [...items, layout.roads]); setRedo([]); }
    qc.setQueryData(layoutKey, { ...data, layout: { ...layout, roads } });
    layoutMutation.mutate({ name: layout.name, canvas, roads });
  };
  const restore = (from, setFrom, setTo) => {
    const previous = from.at(-1); if (!previous) return;
    setTo((items) => [...items, layout.roads]); setFrom((items) => items.slice(0, -1)); saveRoads(previous, false);
  };
  const snapTo = (value) => snap ? Math.round(value / canvas.gridSize) * canvas.gridSize : value;
  const snapPoint = (point) => ({
    x: clamp(snapTo(point.x), 0, canvas.width),
    y: clamp(snapTo(point.y), 0, canvas.height),
  });
  const clampZoom = (value) => clamp(value, .5, 3);
  const clampViewCenter = (next, level) => {
    const halfWidth = canvas.width / level / 2;
    const halfHeight = canvas.height / level / 2;
    return {
      x: clamp(next.x, Math.min(halfWidth, canvas.width / 2), Math.max(canvas.width - halfWidth, canvas.width / 2)),
      y: clamp(next.y, Math.min(halfHeight, canvas.height / 2), Math.max(canvas.height - halfHeight, canvas.height / 2)),
    };
  };
  const fitCanvas = () => {
    setZoom(1);
    setViewCenter({ x: canvas.width / 2, y: canvas.height / 2 });
  };
  const zoomAtPointer = (event) => {
    event.preventDefault();
    const nextZoom = clampZoom(zoom * (event.deltaY < 0 ? 1.12 : 1 / 1.12));
    if (nextZoom === zoom) return;
    const anchor = getPoint(event, canvas);
    const oldWidth = canvas.width / zoom;
    const oldHeight = canvas.height / zoom;
    const fractionX = (anchor.x - (center.x - oldWidth / 2)) / oldWidth;
    const fractionY = (anchor.y - (center.y - oldHeight / 2)) / oldHeight;
    const nextWidth = canvas.width / nextZoom;
    const nextHeight = canvas.height / nextZoom;
    setViewCenter(clampViewCenter({
      x: anchor.x - (fractionX - .5) * nextWidth,
      y: anchor.y - (fractionY - .5) * nextHeight,
    }, nextZoom));
    setZoom(nextZoom);
  };
  const startPan = (event) => {
    const svg = getSvg(event);
    const inverse = svg?.getScreenCTM()?.inverse();
    if (!svg || !inverse) return;
    event.preventDefault();
    svg.setPointerCapture?.(event.pointerId);
    setGesture({
      kind: 'pan',
      startClientX: event.clientX,
      startClientY: event.clientY,
      center,
      scaleX: inverse.a,
      scaleY: inverse.d,
    });
  };
  const nextLabel = () => {
    const used = new Set(slots.map((slot) => slot.code)); let number = 1;
    while (used.has(`P-${number}`)) number += 1;
    return `P-${number}`;
  };
  const selectedSlot = selected?.kind === 'slot' ? slots.find((slot) => slot._id === selected.id) : selected?.kind === 'block' ? slots.find((slot) => slot.layout?.section === selected.id) : null;
  const selectedRoad = selected?.kind === 'road' ? layout.roads.find((road) => road.roadId === selected.id) : null;
  const selectedBlockSlots = selectedSlot?.layout?.section ? slots.filter((slot) => slot.layout?.section === selectedSlot.layout.section) : [];
  const canDeleteSelection = selectedRoad
    ? true
    : selected?.kind === 'block'
      ? selectedBlockSlots.length > 0 && selectedBlockSlots.every((slot) => slot.status === 'Available')
      : selectedSlot?.status === 'Available';
  const blocks = Object.entries(slots.filter((slot) => slot.layout?.section).reduce((groups, slot) => ({ ...groups, [slot.layout.section]: [...(groups[slot.layout.section] || []), slot] }), {}));
  const saveSlotLayout = (slot, nextLayout) => {
    qc.setQueryData(layoutKey, (current) => current ? { ...current, slots: (current.slots || []).map((item) => item._id === slot._id ? { ...item, layout: nextLayout } : item) } : current);
    editMutation.mutate({ id: slot._id, layout: nextLayout });
  };
  const updateSlot = (slot, values) => {
    const nextLayout = {
      ...slot.layout,
      width: Math.max(20, Math.min(800, Number(values.width) || slot.layout.width)),
      height: Math.max(20, Math.min(800, Number(values.height) || slot.layout.height)),
      rotation: Math.max(-360, Math.min(360, Number(values.rotation) || 0)),
      label: values.label?.trim() || values.code.trim().toUpperCase(),
    };
    const next = { ...slot, code: values.code.trim().toUpperCase(), type: values.type, layout: nextLayout };
    qc.setQueryData(layoutKey, (current) => current ? { ...current, slots: (current.slots || []).map((item) => item._id === slot._id ? next : item) } : current);
    editMutation.mutate({ id: slot._id, code: next.code, type: next.type, layout: next.layout });
  };
  const resizeRoad = (road, width) => {
    const nextWidth = Math.max(10, Math.min(600, Number(width) || road.width));
    saveRoads(layout.roads.map((item) => item.roadId === road.roadId ? { ...item, width: nextWidth } : item));
  };
  const scaleRoad = (road, percentage) => {
    const factor = Math.max(.25, Math.min(3, Number(percentage) / 100 || 1));
    const [originX, originY] = road.points[0];
    saveRoads(layout.roads.map((item) => item.roadId === road.roadId ? { ...item, points: item.points.map(([x, y]) => [Math.round(originX + (x - originX) * factor), Math.round(originY + (y - originY) * factor)]) } : item));
  };
  const moveBlock = (blockId, dx, dy) => {
    const blockSlots = slots.filter((slot) => slot.layout?.section === blockId);
    const translated = blockSlots.map((slot) => ({ ...slot.layout, x: slot.layout.x + dx, y: slot.layout.y + dy }));
    saveBlockLayouts(blockSlots, fitBlockToCanvas(translated));
  };
  const fitBlockToCanvas = (layouts) => {
    if (!layouts.length) return layouts;
    const left = Math.min(...layouts.map((item) => item.x));
    const top = Math.min(...layouts.map((item) => item.y));
    const right = Math.max(...layouts.map((item) => item.x + item.width));
    const bottom = Math.max(...layouts.map((item) => item.y + item.height));
    let dx = 0; let dy = 0;
    if (left < 0) dx = -left;
    else if (right > canvas.width) dx = canvas.width - right;
    if (top < 0) dy = -top;
    else if (bottom > canvas.height) dy = canvas.height - bottom;
    return layouts.map((item) => ({ ...item, x: Math.round(item.x + dx), y: Math.round(item.y + dy) }));
  };
  const saveBlockLayouts = (blockSlots, layouts) => {
    const updates = blockSlots.map((slot, index) => ({ id: slot._id, layout: layouts[index] }));
    qc.setQueryData(layoutKey, (current) => current ? {
      ...current,
      slots: (current.slots || []).map((item) => {
        const update = updates.find((entry) => entry.id === item._id);
        return update ? { ...item, layout: update.layout } : item;
      }),
    } : current);
    blockEditMutation.mutate(updates);
  };
  const rotateBlock = (blockId, degrees) => {
    const blockSlots = slots.filter((slot) => slot.layout?.section === blockId);
    if (!blockSlots.length) return;
    const center = blockSlots.reduce((total, slot) => ({ x: total.x + slot.layout.x + slot.layout.width / 2, y: total.y + slot.layout.y + slot.layout.height / 2 }), { x: 0, y: 0 });
    center.x /= blockSlots.length; center.y /= blockSlots.length;
    const radians = Number(degrees || 0) * Math.PI / 180;
    const rotated = blockSlots.map((slot) => {
      const slotCenterX = slot.layout.x + slot.layout.width / 2; const slotCenterY = slot.layout.y + slot.layout.height / 2;
      const x = center.x + (slotCenterX - center.x) * Math.cos(radians) - (slotCenterY - center.y) * Math.sin(radians);
      const y = center.y + (slotCenterX - center.x) * Math.sin(radians) + (slotCenterY - center.y) * Math.cos(radians);
      return { ...slot.layout, x: x - slot.layout.width / 2, y: y - slot.layout.height / 2, rotation: normaliseRotation((slot.layout.rotation || 0) + Number(degrees || 0)) };
    });
    saveBlockLayouts(blockSlots, fitBlockToCanvas(rotated));
  };
  const generateBlock = () => {
    if (!blockOrigin) return;
    const values = Object.fromEntries(Object.entries(blockForm).map(([key, value]) => [key, ['prefix', 'direction'].includes(key) ? value : Number(value)]));
    if (![values.columns, values.count, values.width, values.height, values.spacing, values.columnGap].every((value) => Number.isFinite(value) && value > 0)) return;
    setBlockError('');
    blockMutation.mutate({ x: snapTo(blockOrigin.x), y: snapTo(blockOrigin.y), ...values, rotation: 0, type: 'parking' });
  };
  const start = (event) => {
    if (tool === 'pan') { startPan(event); return; }
    if (!canConfigure) return;
    captureSvgPointer(event);
    const point = snapPoint(getPoint(event, canvas));
    if (tool === 'move' && selected) { setGesture({ kind: 'move', target: selected, start: point, end: point }); return; }
    if (tool === 'select') { setSelected(null); return; }
    setGesture({ kind: tool, start: point, end: point, points: [[point.x, point.y]] });
  };
  const startRoadResize = (event, road, endpoint) => {
    event.stopPropagation();
    captureSvgPointer(event);
    const point = snapPoint(getPoint(event, canvas));
    setSelected({ kind: 'road', id: road.roadId });
    setGesture({
      kind: 'road-resize',
      target: { kind: 'road', id: road.roadId },
      endpoint,
      points: road.points.map(([x, y]) => [x, y]),
      start: point,
      end: point,
    });
  };
  const startBlockGapAdjustment = (event, blockId) => {
    event.stopPropagation();
    captureSvgPointer(event);
    const point = snapPoint(getPoint(event, canvas));
    setSelected({ kind: 'block', id: blockId });
    setGesture({ kind: 'block-gap', target: { kind: 'block', id: blockId }, start: point, end: point });
  };
  const draw = (event) => {
    if (!gesture) return;
    // Some browsers can lose the SVG pointer-up event when the rotation handle
    // is re-rendered under the cursor. Never keep transforming after release.
    if (gesture.kind === 'rotate' && event.buttons === 0) {
      rotationActiveRef.current = false;
      finishGestureRef.current?.();
      return;
    }
    if (gesture.kind === 'pan') {
      setViewCenter(clampViewCenter({
        x: gesture.center.x - (event.clientX - gesture.startClientX) * gesture.scaleX,
        y: gesture.center.y - (event.clientY - gesture.startClientY) * gesture.scaleY,
      }, zoom));
      return;
    }
    const rawPoint = getPoint(event, canvas);
    const point = gesture.kind === 'rotate' ? rawPoint : snapPoint(rawPoint);
    if (gesture.kind === 'rotate') {
      const angle = Math.atan2(point.y - gesture.center.y, point.x - gesture.center.x) * 180 / Math.PI;
      setGesture({ ...gesture, end: point, degrees: angle - gesture.startAngle });
    } else if (gesture.kind === 'road') {
      const last = gesture.points.at(-1);
      if (Math.hypot(last[0] - point.x, last[1] - point.y) > 3 && gesture.points.length < 280) setGesture({ ...gesture, end: point, points: [...gesture.points, [point.x, point.y]] });
    } else setGesture({ ...gesture, end: point });
  };
  const finish = () => {
    if (!gesture) return;
    if (gesture.kind === 'pan') { setGesture(null); return; }
    const area = frame(gesture.start, gesture.end);
    if (gesture.kind === 'road' && gesture.points.length > 1) saveRoads([...layout.roads, { roadId: `road-${Date.now()}`, label: `Road ${layout.roads.length + 1}`, points: cleanRoad(gesture.points), width: 70, color: '#334155' }]);
    if (gesture.kind === 'slot') {
      if (area.width < 20 || area.height < 20) {
        setSlotError('A parking plot must be at least 20 × 20 units.');
      } else {
        setSlotError('');
        createMutation.mutate({ code: nextLabel(), x: area.x, y: area.y, width: area.width, height: area.height, rotation: 0, type: 'parking' });
      }
    }
    if (gesture.kind === 'road-resize') {
      const points = gesture.points.map(([x, y]) => [x, y]);
      const endpointIndex = gesture.endpoint === 'start' ? 0 : points.length - 1;
      points[endpointIndex] = [gesture.end.x, gesture.end.y];
      saveRoads(layout.roads.map((road) => road.roadId === gesture.target.id ? { ...road, points } : road));
    }
    if (gesture.kind === 'block-gap') {
      const blockSlots = slots.filter((slot) => slot.layout?.section === gesture.target.id);
      if (blockSlots.length) {
        saveBlockLayouts(blockSlots, resizeBlockGaps(blockSlots, gesture.end.x - gesture.start.x, canvas.width));
      }
    }
    if (gesture.kind === 'move' && (moveOffset.x !== 0 || moveOffset.y !== 0)) {
      const { x: dx, y: dy } = moveOffset;
      if (gesture.target.kind === 'block') moveBlock(gesture.target.id, dx, dy);
      else if (gesture.target.kind === 'slot') {
        const slot = slots.find((item) => item._id === gesture.target.id);
        if (slot) saveSlotLayout(slot, {
          ...slot.layout,
          x: clamp(slot.layout.x + dx, 0, canvas.width - slot.layout.width),
          y: clamp(slot.layout.y + dy, 0, canvas.height - slot.layout.height),
        });
      } else {
        const road = layout.roads.find((item) => item.roadId === gesture.target.id);
        if (road) {
          const points = road.points;
          const minX = Math.min(...points.map(([x]) => x)); const maxX = Math.max(...points.map(([x]) => x));
          const minY = Math.min(...points.map(([, y]) => y)); const maxY = Math.max(...points.map(([, y]) => y));
          const boundedX = clamp(dx, -minX, canvas.width - maxX);
          const boundedY = clamp(dy, -minY, canvas.height - maxY);
          saveRoads(layout.roads.map((item) => item.roadId === road.roadId ? { ...item, points: item.points.map(([x, y]) => [x + boundedX, y + boundedY]) } : item));
        }
      }
    }
    if (gesture.kind === 'rotate') rotateBlock(gesture.target.id, gesture.degrees || 0);
    if (gesture.kind === 'rotate') rotationActiveRef.current = false;
    setGesture(null);
  };
  finishGestureRef.current = finish;
  const finishPointerGesture = (event) => {
    // A capture listener may already have completed this rotation.
    if (gesture?.kind === 'rotate' && !rotationActiveRef.current) return;
    if (gesture?.kind === 'rotate') {
      rotationActiveRef.current = false;
      event?.stopPropagation?.();
    }
    finish();
  };
  const remove = () => {
    if (selectedRoad) {
      saveRoads(layout.roads.filter((road) => road.roadId !== selectedRoad.roadId));
      setSelected(null);
      return;
    }
    const selectedSlots = selected?.kind === 'block' ? selectedBlockSlots : selectedSlot ? [selectedSlot] : [];
    if (!selectedSlots.length || selectedSlots.some((slot) => slot.status !== 'Available')) return;
    setDeleteError('');
    if (selected?.kind === 'block' && selectedSlots.length > 1) {
      setDeleteConfirmation({ ids: selectedSlots.map((slot) => slot._id), count: selectedSlots.length });
      return;
    }
    deleteMutation.mutate(selectedSlots.map((slot) => slot._id));
  };
  const confirmBlockDelete = () => {
    if (!deleteConfirmation || deleteMutation.isPending) return;
    setDeleteError('');
    deleteMutation.mutate(deleteConfirmation.ids);
  };
  useEffect(() => {
    const removeWithKey = (event) => {
      if ((event.key === 'Delete' || event.key === 'Backspace') && selected && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) { event.preventDefault(); remove(); }
    };
    window.addEventListener('keydown', removeWithKey);
    return () => window.removeEventListener('keydown', removeWithKey);
  }, [selected, selectedRoad, selectedSlot]);
  useEffect(() => {
    // Capture phase works even when the moving SVG handle consumes the event.
    const stopRotation = () => {
      if (!rotationActiveRef.current) return;
      rotationActiveRef.current = false;
      finishGestureRef.current?.();
    };
    window.addEventListener('pointerup', stopRotation, true);
    window.addEventListener('pointercancel', stopRotation, true);
    window.addEventListener('mouseup', stopRotation, true);
    window.addEventListener('blur', stopRotation);
    return () => {
      window.removeEventListener('pointerup', stopRotation, true);
      window.removeEventListener('pointercancel', stopRotation, true);
      window.removeEventListener('mouseup', stopRotation, true);
      window.removeEventListener('blur', stopRotation);
    };
  }, []);
  const reset = () => {
    const protectedSlots = slots.filter((slot) => ['Occupied', 'Reserved'].includes(slot.status));
    if (protectedSlots.length) {
      setResetError(`This lot has ${protectedSlots.length} occupied or reserved space(s). Release those vehicles before resetting the layout.`);
      return;
    }
    setResetError('');
    setResetConfirmation(true);
  };
  const confirmReset = async () => {
    if (resetPending) return;
    setResetPending(true);
    setResetError('');
    try {
      await Promise.all(slots.map((slot) => api.delete(`/parking/slots/${slot._id}`)));
      await layoutMutation.mutateAsync({ name: layout.name, canvas, roads: [] });
      setUndo((items) => [...items, layout.roads]);
      setRedo([]);
      qc.setQueryData(layoutKey, { ...data, layout: { ...layout, roads: [] }, slots: [] });
      setSelected(null);
      setResetConfirmation(false);
      refresh();
    } catch (error) {
      setResetError(error.response?.data?.error?.message || 'Unable to reset the parking layout. Please try again.');
      refresh();
    } finally {
      setResetPending(false);
    }
  };
  // Rotation gestures use a centre and angle rather than a start/end rectangle.
  // Only drawing and movement gestures should create a rectangular preview.
  const preview = gesture?.start && gesture?.end ? frame(gesture.start, gesture.end) : null;
  const previewDimensions = gesture?.kind === 'slot' ? { width: Math.round(preview.width), height: Math.round(preview.height) } : null;
  const blockFootprint = blockForm.direction === 'horizontal'
    ? { width: blockForm.count * blockForm.width + Math.max(0, blockForm.count - 1) * blockForm.spacing, height: blockForm.columns * blockForm.height + Math.max(0, blockForm.columns - 1) * blockForm.columnGap }
    : { width: blockForm.columns * blockForm.width + Math.max(0, blockForm.columns - 1) * blockForm.columnGap, height: blockForm.count * blockForm.height + Math.max(0, blockForm.count - 1) * blockForm.spacing };
  const suggestedBlockOrigin = slots.length
    ? { x: Math.min(canvas.width - 220, Math.max(...slots.map((slot) => slot.layout.x + slot.layout.width)) + 70), y: 100 }
    : { x: 120, y: 120 };
  const movingRoad = gesture?.kind === 'move' && gesture.target.kind === 'road'
    ? layout.roads.find((road) => road.roadId === gesture.target.id)
    : null;
  const moveOrigin = gesture?.kind === 'move'
    ? gesture.target.kind === 'slot'
      ? slots.find((slot) => slot._id === gesture.target.id)?.layout || { x: 0, y: 0 }
      : gesture.target.kind === 'block'
        ? (() => {
          const members = slots.filter((slot) => slot.layout?.section === gesture.target.id);
          return members.length
            ? { x: Math.min(...members.map((slot) => slot.layout.x)), y: Math.min(...members.map((slot) => slot.layout.y)) }
            : { x: 0, y: 0 };
        })()
        : movingRoad?.points?.[0]
          ? { x: movingRoad.points[0][0], y: movingRoad.points[0][1] }
          : { x: 0, y: 0 }
    : { x: 0, y: 0 };
  const moveOffset = gesture?.kind === 'move'
    ? {
      x: snap ? snapTo(moveOrigin.x + gesture.end.x - gesture.start.x) - moveOrigin.x : gesture.end.x - gesture.start.x,
      y: snap ? snapTo(moveOrigin.y + gesture.end.y - gesture.start.y) - moveOrigin.y : gesture.end.y - gesture.start.y,
    }
    : { x: 0, y: 0 };
  const newLot = () => {
    setNewLotName('');
    setLotDialogError('');
    setLotDialogOpen(true);
  };
  const submitNewLot = () => {
    const name = newLotName.trim();
    if (name.length < 2) {
      setLotDialogError('Enter a parking lot name with at least 2 characters.');
      return;
    }
    if (name.length > 120) {
      setLotDialogError('Parking lot names cannot exceed 120 characters.');
      return;
    }
    setLotDialogError('');
    createLot.mutate({ name });
  };
  const toolHint = { select: 'Select an object to inspect; use Move object to reposition', move: 'Drag a road, space, or block to reposition it', pan: 'Drag to move the canvas', road: 'Click and drag to draw a road', slot: 'Click and drag to draw a space', batch: 'Place a space block' }[tool];

  if (loading || q.isLoading) return <div className="parking-cad-state">Loading parking workspace…</div>;
  if (error || q.isError) {
    const loadError = error || q.error;
    const message = loadError?.response?.data?.error?.message || loadError?.message || 'The parking data could not be loaded.';
    return (
      <div className="parking-cad-state parking-cad-error">
        <div className="grid justify-items-center gap-3 px-5 text-center">
          <p>Unable to load the parking workspace.</p>
          <p className="max-w-2xl text-sm font-medium">{message}</p>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => { onRetry?.(); q.refetch(); }}
          >Retry</button>
        </div>
      </div>
    );
  }

  return <section className="parking-cad" aria-label="Parking yard designer">
    <header className="parking-cad-toolbar">
      <div className="parking-cad-brand"><Layers3 size={21}/><span>Parking Yard</span></div>
      <button type="button" className="parking-cad-panel-toggle" title={leftPanelOpen ? 'Hide lot and layer panel' : 'Show lot and layer panel'} aria-label={leftPanelOpen ? 'Hide lot and layer panel' : 'Show lot and layer panel'} aria-expanded={leftPanelOpen} onClick={() => setLeftPanelOpen((open) => !open)}>
        {leftPanelOpen ? <PanelLeftClose size={19}/> : <PanelLeftOpen size={19}/>}
      </button>
      <div className="parking-cad-tools" aria-label="Drawing tools">
        <CadTool active={tool === 'select'} icon={<MousePointer2 size={20}/>} label="Select" onClick={() => setTool('select')}/>
        <CadTool active={tool === 'pan'} icon={<Hand size={20}/>} label="Pan canvas" onClick={() => setTool('pan')}/>
        <CadTool active={tool === 'move'} icon={<Move size={20}/>} label="Move object" onClick={() => setTool('move')}/>
        <CadTool active={tool === 'road'} icon={<PenLine size={20}/>} label="Draw road" onClick={() => setTool('road')}/>
        <CadTool active={tool === 'slot'} icon={<Square size={20}/>} label="Draw space" onClick={() => setTool('slot')}/>
        <button type="button" className="parking-cad-direction" title="Switch parking block direction" onClick={() => setBlockForm({ ...blockForm, direction: blockForm.direction === 'vertical' ? 'horizontal' : 'vertical' })}>{blockForm.direction === 'vertical' ? 'Vertical' : 'Horizontal'}</button>
        <CadTool active={Boolean(blockOrigin)} icon={<CopyPlus size={20}/>} label="Generate spaces" onClick={() => { setBlockError(''); setBlockOrigin(suggestedBlockOrigin); }}/>
        <span className="parking-cad-divider"/>
        <CadTool disabled={!undo.length} icon={<Undo2 size={20}/>} label="Undo" onClick={() => restore(undo, setUndo, setRedo)}/>
        <CadTool disabled={!redo.length} icon={<Redo2 size={20}/>} label="Redo" onClick={() => restore(redo, setRedo, setUndo)}/>
      </div>
      <div className="parking-cad-actions">
        {selected?.kind === 'block' && <><button type="button" className="parking-cad-rotate-action" onClick={() => rotateBlock(selected.id, -90)}>↶ 90°</button><button type="button" className="parking-cad-rotate-action" onClick={() => rotateBlock(selected.id, 90)}>90° ↷</button></>}
        <label className="parking-cad-top-snap" title={`Snap objects to the ${canvas.gridSize}-unit grid`}><input type="checkbox" checked={snap} onChange={(event) => setSnap(event.target.checked)}/><i/><span>Snap {canvas.gridSize}</span></label>
        <div className="parking-cad-top-zoom" aria-label="Canvas zoom controls">
          <span>Zoom</span>
          <button type="button" aria-label="Zoom out" title="Zoom out" onClick={() => setZoom((value) => clampZoom(value - .1))}><ZoomOut size={15}/></button>
          <input aria-label="Canvas zoom" type="range" min=".5" max="3" step=".05" value={zoom} onChange={(event) => setZoom(clampZoom(Number(event.target.value)))}/>
          <button type="button" aria-label="Zoom in" title="Zoom in" onClick={() => setZoom((value) => clampZoom(value + .1))}><ZoomIn size={15}/></button>
        </div>
        <button type="button" className="parking-cad-fit" title="Fit whole lot" aria-label="Fit whole lot" onClick={fitCanvas}><Maximize2 size={16}/> Fit</button>
        {canConfigure && <button type="button" className="parking-cad-top-reset" title="Reset this parking lot" disabled={(!layout.roads.length && !slots.length) || hasPendingChanges || resetPending} onClick={reset}><RotateCcw size={17}/></button>}
        {canConfigure && (
          <button
            type="button"
            className="parking-cad-publish"
            disabled={hasPendingChanges || publish.isPending}
            onClick={saveLayout}
          >
            <Save size={17}/>
            {publish.isPending || layoutMutation.isPending ? 'Saving…' : 'Save layout'}
          </button>
        )}
        <button className="parking-cad-exit" onClick={() => navigate('/dashboard')}><LogOut size={17}/> Exit</button>
      </div>
    </header>
    {saveFeedback && (
      <div
        className={`parking-cad-save-feedback ${saveFeedback.type}`}
        role={saveFeedback.type === 'error' ? 'alert' : 'status'}
        aria-live="polite"
      >
        {saveFeedback.message}
        <button type="button" onClick={() => setSaveFeedback(null)} aria-label="Dismiss save message">×</button>
      </div>
    )}
    {slotError && (
      <div className="parking-cad-save-feedback error" role="alert" aria-live="polite">
        {slotError}
        <button type="button" onClick={() => setSlotError('')} aria-label="Dismiss plot message">×</button>
      </div>
    )}
    {resetError && !resetConfirmation && (
      <p role="alert" className="mx-4 mt-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
        {resetError}
      </p>
    )}

    <div className={`parking-cad-body ${leftPanelOpen ? 'has-left-panel' : 'is-left-collapsed'} ${selected ? 'has-selection' : ''}`}>
      <aside className="parking-cad-left">
        <section className="parking-cad-panel-section">
          <p className="parking-cad-panel-title"><Layers3 size={16}/> Layers</p>
          <button className="parking-cad-layer is-road" onClick={() => setTool('road')}><span/><b>Roads</b><em>{layout.roads.length}</em></button>
          <button className="parking-cad-layer is-slot" onClick={() => setTool('slot')}><span/><b>Parking spaces</b><em>{slots.length}</em></button>
        </section>
        <section className="parking-cad-panel-section parking-cad-lot-section">
          <p className="parking-cad-panel-title"><Settings2 size={16}/> Parking lot</p>
          <select value={activeLot || layout._id || ''} onChange={(event) => {
            const lotId = event.target.value;
            setActiveLot(lotId);
            setSearchParams(lotId ? { lotId } : {}, { replace: true });
            setSelected(null);
            setTool(lotId && canConfigure ? 'move' : 'select');
          }}>
            {!activeLot && <option value={layout._id || ''}>{layout.name}</option>}
            {(lots.data || []).map((lot) => <option key={lot._id} value={lot._id}>{lot.name}</option>)}
          </select>
          {canConfigure && <button className="parking-cad-new-lot" onClick={newLot}>+ New parking lot</button>}
        </section>
        <section className="parking-cad-panel-section parking-cad-tree">
          <p className="parking-cad-panel-title">Project tree</p>
          <button onClick={() => setSelected(null)}><span>▦</span>{layout.name}</button>
          <small>{layout.roads.length} road{layout.roads.length === 1 ? '' : 's'} · {slots.length} space{slots.length === 1 ? '' : 's'}</small>
        </section>
      </aside>

      <main className="parking-cad-stage">
        <div className="parking-cad-canvas">
          <svg className={`parking-cad-svg ${gesture?.kind === 'pan' ? 'is-panning' : ''}`} preserveAspectRatio="xMidYMid meet" viewBox={viewBox} onPointerDown={start} onPointerMove={draw} onPointerUp={finishPointerGesture} onPointerCancel={finishPointerGesture} onWheel={zoomAtPointer}>
            <defs><pattern id="yard-grid" width={canvas.gridSize} height={canvas.gridSize} patternUnits="userSpaceOnUse"><path d={`M ${canvas.gridSize} 0 L 0 0 0 ${canvas.gridSize}`} fill="none" stroke="#d9e0e7" strokeWidth="1"/></pattern></defs>
            <rect width={canvas.width} height={canvas.height} fill="url(#yard-grid)"/>
            {layout.roads.map((road) => {
              const moving = gesture?.kind === 'move' && gesture.target.kind === 'road' && gesture.target.id === road.roadId;
              const resizing = gesture?.kind === 'road-resize' && gesture.target.id === road.roadId;
              const points = resizing
                ? gesture.points.map((point, index) => {
                  const endpointIndex = gesture.endpoint === 'start' ? 0 : gesture.points.length - 1;
                  return index === endpointIndex ? [gesture.end.x, gesture.end.y] : point;
                })
                : road.points;
              const display = moving
                ? { ...road, points: points.map(([x, y]) => [x + moveOffset.x, y + moveOffset.y]) }
                : { ...road, points };
              return (
                <Road
                  key={road.roadId}
                  road={display}
                  selected={selectedRoad?.roadId === road.roadId}
                  canResize={canConfigure}
                  onResize={(event, endpoint) => startRoadResize(event, road, endpoint)}
                  onPick={(event) => {
                    event.stopPropagation();
                    if (tool === 'pan') { startPan(event); return; }
                    if (tool === 'move') {
                      captureSvgPointer(event);
                      const point = snapPoint(getPoint(event, canvas));
                      setSelected({ kind: 'road', id: road.roadId });
                      setGesture({ kind: 'move', target: { kind: 'road', id: road.roadId }, start: point, end: point });
                      return;
                    }
                    setSelected({ kind: 'road', id: road.roadId });
                  }}
                />
              );
            })}
            {slots.map((slot) => {
              const moving = gesture?.kind === 'move' && ((gesture.target.kind === 'slot' && gesture.target.id === slot._id) || (gesture.target.kind === 'block' && gesture.target.id === slot.layout?.section));
              const rotating = gesture?.kind === 'rotate' && gesture.target.id === slot.layout?.section;
              const display = rotating ? { ...slot, layout: rotatedLayout(slot.layout, gesture.center, gesture.degrees || 0) } : moving ? { ...slot, layout: { ...slot.layout, x: slot.layout.x + moveOffset.x, y: slot.layout.y + moveOffset.y } } : slot;
              return (
                <Slot
                  key={slot._id}
                  slot={display}
                  selected={selected?.kind === 'block' ? selected.id === slot.layout?.section : selectedSlot?._id === slot._id}
                  onPick={(event) => {
                    event.stopPropagation();
                    if (tool === 'pan') { startPan(event); return; }
                    if (tool === 'move') {
                      captureSvgPointer(event);
                      const point = snapPoint(getPoint(event, canvas));
                      const target = slot.layout?.section ? { kind: 'block', id: slot.layout.section } : { kind: 'slot', id: slot._id };
                      setSelected(slot.layout?.section ? { kind: 'block', id: slot.layout.section } : { kind: 'slot', id: slot._id });
                      setGesture({ kind: 'move', target, start: point, end: point });
                      return;
                    }
                    setSelected(slot.layout?.section ? { kind: 'block', id: slot.layout.section } : { kind: 'slot', id: slot._id });
                  }}
                />
              );
            })}
            {blocks.map(([blockId, blockSlots]) => {
              const moving = gesture?.kind === 'move' && gesture.target.id === blockId;
              const rotating = gesture?.kind === 'rotate' && gesture.target.id === blockId;
              const adjustingGaps = gesture?.kind === 'block-gap' && gesture.target.id === blockId;
              const adjustedLayouts = adjustingGaps
                ? resizeBlockGaps(blockSlots, gesture.end.x - gesture.start.x, canvas.width)
                : null;
              const displaySlots = blockSlots.map((slot, index) => {
                if (rotating) return { ...slot, layout: rotatedLayout(slot.layout, gesture.center, gesture.degrees || 0) };
                if (moving) return { ...slot, layout: { ...slot.layout, x: slot.layout.x + moveOffset.x, y: slot.layout.y + moveOffset.y } };
                if (adjustingGaps) return { ...slot, layout: adjustedLayouts[index] };
                return slot;
              });
              return (
                <BlockFrame
                  key={blockId}
                  blockId={blockId}
                  bounds={blockBounds(displaySlots)}
                  selected={selected?.kind === 'block' && selected.id === blockId}
                  tool={tool}
                  canvas={canvas}
                  zoom={zoom}
                  canAdjustGap={canConfigure && new Set(blockSlots.map((slot) => slot.layout.x)).size > 1}
                  onSelect={() => setSelected({ kind: 'block', id: blockId })}
                  onPan={startPan}
                  onAdjustGap={(event) => startBlockGapAdjustment(event, blockId)}
                  onMove={(event) => {
                    captureSvgPointer(event);
                    const point = snapPoint(getPoint(event, canvas));
                    setSelected({ kind: 'block', id: blockId });
                    setGesture({ kind: 'move', target: { kind: 'block', id: blockId }, start: point, end: point });
                  }}
                  onRotate={(event, center) => {
                    rotationActiveRef.current = true;
                    captureSvgPointer(event);
                    const point = getPoint(event, canvas);
                    setSelected({ kind: 'block', id: blockId });
                    setGesture({
                      kind: 'rotate',
                      target: { kind: 'block', id: blockId },
                      center,
                      startAngle: Math.atan2(point.y - center.y, point.x - center.x) * 180 / Math.PI,
                      degrees: 0,
                      end: point,
                    });
                  }}
                  onRotateMove={draw}
                  onRotateEnd={finish}
                />
              );
            })}
            {gesture?.kind === 'road' && <path d={path(gesture.points)} fill="none" stroke="#42526a" strokeWidth="70" strokeLinecap="round" strokeLinejoin="round" opacity=".48"/>}
            {gesture?.kind === 'slot' && <><rect {...preview} fill="#fbbf2426" stroke="#f59e0b" strokeWidth="4" strokeDasharray="10 7"/><g pointerEvents="none"><rect x={preview.x + 8} y={Math.max(4, preview.y - 38)} width="146" height="28" rx="5" fill="#071d36"/><text x={preview.x + 18} y={Math.max(23, preview.y - 19)} fill="#fff" fontSize="14" fontWeight="700">W {previewDimensions.width} · H {previewDimensions.height}</text></g></>}
          </svg>
          <div className="parking-cad-status"><span><b>Tool</b>{toolHint}</span><span><b>Lot</b>{layout.name}</span><span><b>Zoom</b>{Math.round(zoom * 100)}%</span><span className="parking-cad-guide">Scroll to zoom · Pan tool to move around</span>{previewDimensions && <span className="parking-cad-measure"><b>Drawing size</b>W {previewDimensions.width} × H {previewDimensions.height} units</span>}</div>
        </div>
      </main>

      {selected && <aside className="parking-cad-right">
        <Inspector
          slot={selectedSlot}
          road={selectedRoad}
          blockSlots={selectedBlockSlots}
          canConfigure={canConfigure}
          canDelete={canDeleteSelection}
          deletePending={deleteMutation.isPending}
          deleteError={deleteError}
          onDelete={remove}
          onRoadWidth={resizeRoad}
          onRoadScale={scaleRoad}
          onBlockRotate={rotateBlock}
          onSlotSave={updateSlot}
        />
      </aside>}
    </div>
    <ConfirmDialog
      open={resetConfirmation}
      title="Reset this parking lot?"
      message={`This will remove ${layout.roads.length} road(s) and ${slots.length} parking space(s).`}
      confirm={resetPending ? 'Resetting…' : 'Reset layout'}
      danger
      disabled={resetPending}
      error={resetError}
      onCancel={() => { setResetConfirmation(false); setResetError(''); }}
      onConfirm={confirmReset}
    />
    <InputDialog
      open={lotDialogOpen}
      title="Create parking lot"
      message="Give this parking layout a name so it is easy to find later."
      label="Parking lot name"
      value={newLotName}
      onChange={(value) => { setNewLotName(value); setLotDialogError(''); }}
      placeholder="For example: Service Bay Parking"
      maxLength={120}
      confirm={createLot.isPending ? 'Creating…' : 'Create parking lot'}
      disabled={createLot.isPending}
      error={lotDialogError}
      onCancel={() => { setLotDialogOpen(false); setLotDialogError(''); }}
      onConfirm={submitNewLot}
    />
    {blockOrigin && <div className="parking-block-modal" role="dialog" aria-modal="true" aria-label="Generate parking block"><form className="parking-block-card" onSubmit={(event) => { event.preventDefault(); generateBlock(); }}><div className="parking-block-heading"><div><p>Parking block layout</p><h2>Generate measured spaces</h2><span>Starting point: {Math.round(blockOrigin.x)}, {Math.round(blockOrigin.y)} units</span></div><button type="button" className="icon-btn" onClick={() => { setBlockOrigin(null); setTool('select'); }} aria-label="Close layout form">×</button></div><div className="parking-block-grid"><MeasureField label="Columns" value={blockForm.columns} onChange={(value) => setBlockForm({ ...blockForm, columns: value })}/><MeasureField label="Spaces per column" value={blockForm.count} onChange={(value) => setBlockForm({ ...blockForm, count: value })}/><MeasureField label="Space width" value={blockForm.width} suffix="units" onChange={(value) => setBlockForm({ ...blockForm, width: value })}/><MeasureField label="Space length" value={blockForm.height} suffix="units" onChange={(value) => setBlockForm({ ...blockForm, height: value })}/><MeasureField label="Gap between spaces" value={blockForm.spacing} suffix="units" onChange={(value) => setBlockForm({ ...blockForm, spacing: value })}/><MeasureField label="Gap between columns" value={blockForm.columnGap} suffix="units" onChange={(value) => setBlockForm({ ...blockForm, columnGap: value })}/><label className="parking-block-field"><span>Slot prefix</span><input value={blockForm.prefix} maxLength="12" onChange={(event) => setBlockForm({ ...blockForm, prefix: event.target.value })}/></label></div><div className="parking-block-preview"><span><b>{blockForm.columns * blockForm.count}</b> independent parking spaces</span><span>Overall footprint: <b>W {Math.round(blockFootprint.width)} × H {Math.round(blockFootprint.height)} units</b></span></div>{blockError && <p className="parking-block-error">{blockError}</p>}<div className="parking-block-actions"><button type="button" className="btn-secondary" onClick={() => { setBlockOrigin(null); setTool('select'); }}>Cancel</button><button className="btn-primary" type="submit" disabled={blockMutation.isPending}>{blockMutation.isPending ? 'Generating…' : 'Generate spaces'}</button></div></form></div>}
    {deleteConfirmation && (
      <div className="parking-block-modal" role="presentation">
        <section
          className="parking-block-card"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-block-title"
          aria-describedby="delete-block-description"
        >
          <div className="parking-block-heading">
            <div>
              <p>Confirm deletion</p>
              <h2 id="delete-block-title">Delete generated block?</h2>
              <span id="delete-block-description">
                This will remove all {deleteConfirmation.count} spaces in this block.
              </span>
            </div>
          </div>
          {deleteError && <p role="alert" className="parking-block-error">{deleteError}</p>}
          <div className="parking-block-actions">
            <button
              type="button"
              className="btn-secondary"
              disabled={deleteMutation.isPending}
              onClick={() => { setDeleteConfirmation(null); setDeleteError(''); }}
            >Cancel</button>
            <button
              type="button"
              className="parking-cad-delete"
              disabled={deleteMutation.isPending}
              onClick={confirmBlockDelete}
            >{deleteMutation.isPending ? 'Deleting…' : 'Delete block'}</button>
          </div>
        </section>
      </div>
    )}
  </section>;
}

function CadTool({ active, icon, label, onClick, disabled }) {
  return <button className={`parking-cad-tool ${active ? 'is-active' : ''}`} type="button" title={label} aria-label={label} disabled={disabled} onClick={onClick}>{icon}</button>;
}
function BlockFrame({ blockId, bounds, selected, tool, canAdjustGap, onSelect, onPan, onMove, onAdjustGap, onRotate, onRotateMove, onRotateEnd }) {
  const handleY = bounds.y - 38;
  return <g className="cursor-pointer" onPointerDown={(event) => { event.stopPropagation(); if (tool === 'pan') onPan(event); else if (tool === 'move') onMove(event); else onSelect(); }}>
    <rect x={bounds.x} y={bounds.y} width={bounds.width} height={bounds.height} rx="10" fill="transparent" stroke={selected ? '#f59e0b' : '#2278d4'} strokeWidth={selected ? 5 : 3} strokeDasharray={selected ? '14 8' : '8 8'} opacity={selected ? 1 : .55}/>
    {selected && <><line x1={bounds.center.x} y1={bounds.y} x2={bounds.center.x} y2={handleY + 10} stroke="#f59e0b" strokeWidth="3"/><circle cx={bounds.center.x} cy={handleY} r="14" fill="#f59e0b" stroke="#fff" strokeWidth="3" onPointerDown={(event) => { event.stopPropagation(); onRotate(event, bounds.center); }} onPointerMove={(event) => { event.stopPropagation(); onRotateMove(event); }}/><path d={`M ${bounds.center.x - 5} ${handleY} A 6 6 0 1 1 ${bounds.center.x + 5} ${handleY - 1}`} fill="none" stroke="#071d36" strokeWidth="2" pointerEvents="none"/><text x={bounds.x + 10} y={bounds.y - 8} fill="#a65e00" fontSize="13" fontWeight="800" pointerEvents="none">Block · drag to move</text></>}
    {selected && canAdjustGap && (
      <g
        className="cursor-ew-resize"
        onPointerDown={(event) => { event.stopPropagation(); onAdjustGap(event); }}
      >
        <title>Drag to adjust space gaps without resizing the spaces</title>
        <line x1={bounds.x + bounds.width - 6} y1={bounds.center.y} x2={bounds.x + bounds.width + 12} y2={bounds.center.y} stroke="#9a741e" strokeWidth="3"/>
        <circle cx={bounds.x + bounds.width + 12} cy={bounds.center.y} r="13" fill="#d4a72c" stroke="#fff" strokeWidth="3"/>
        <text x={bounds.x + bounds.width + 12} y={bounds.center.y + 5} textAnchor="middle" fill="#242321" fontSize="16" fontWeight="900" pointerEvents="none">↔</text>
      </g>
    )}
  </g>;
}
function Road({ road, selected, canResize, onResize, onPick }) {
  const firstPoint = road.points[0];
  const lastPoint = road.points.at(-1);
  return <g className="cursor-pointer" onPointerDown={onPick}>
    <path d={path(road.points)} fill="none" stroke={selected ? '#f59e0b' : road.color || '#42526a'} strokeWidth={road.width + (selected ? 8 : 0)} strokeLinecap="round" strokeLinejoin="round"/>
    <path d={path(road.points)} fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="18 14" strokeLinecap="round"/>
    {selected && canResize && road.points.length > 1 && <>
      <circle cx={firstPoint[0]} cy={firstPoint[1]} r="11" fill="#d4a72c" stroke="#fff" strokeWidth="3" cursor="ew-resize" onPointerDown={(event) => { event.stopPropagation(); onResize(event, 'start'); }}>
        <title>Drag to resize this road end</title>
      </circle>
      <circle cx={lastPoint[0]} cy={lastPoint[1]} r="11" fill="#d4a72c" stroke="#fff" strokeWidth="3" cursor="ew-resize" onPointerDown={(event) => { event.stopPropagation(); onResize(event, 'end'); }}>
        <title>Drag to resize this road end</title>
      </circle>
    </>}
  </g>;
}
function Slot({ slot, selected, onPick }) {
  const layout = slot.layout;
  const centerX = layout.x + layout.width / 2;
  const centerY = layout.y + layout.height / 2;
  const plotType = slot.type || 'parking';
  const vehicle = slot.activeVehicle?.registration || slot.activeVehicle?.vehicleCode;
  const title = `${slot.code} · ${plotType} plot · ${slot.status}${vehicle ? ` · ${vehicle}` : ''}`;
  return <g className="cursor-pointer" transform={`rotate(${layout.rotation || 0} ${centerX} ${centerY})`} onPointerDown={onPick}>
    <title>{title}</title>
    <rect x={layout.x} y={layout.y} width={layout.width} height={layout.height} rx="3" fill={`${statusColor[slot.status] || '#64748b'}22`} stroke={selected ? '#f59e0b' : statusColor[slot.status] || '#64748b'} strokeWidth={selected ? 6 : 3}/>
    <text x={centerX} y={centerY - (vehicle ? 8 : 3)} textAnchor="middle" fontSize={Math.max(8, Math.min(16, layout.width / 4))} fontWeight="700" pointerEvents="none">{slot.code}</text>
    <text x={centerX} y={centerY + 9} textAnchor="middle" fontSize={Math.max(6, Math.min(10, layout.width / 8))} fontWeight="600" pointerEvents="none">{plotType}</text>
    {vehicle && layout.width >= 70 && <text x={centerX} y={centerY + 21} textAnchor="middle" fontSize={Math.max(6, Math.min(10, layout.width / 8))} pointerEvents="none">{vehicle.slice(0, 10)}</text>}
  </g>;
}
function MeasureField({ label, value, suffix, onChange }) { return <label className="parking-block-field"><span>{label}{suffix ? ` (${suffix})` : ''}</span><input type="number" min="1" value={value} onChange={(event) => onChange(event.target.value)}/></label>; }
function Inspector({ slot, road, blockSlots = [], canConfigure, canDelete, deletePending, deleteError, onDelete, onRoadWidth, onRoadScale, onBlockRotate, onSlotSave }) {
  const object = road || slot;
  const [width, setWidth] = useState(road?.width || 70);
  const [scale, setScale] = useState(100);
  const [rotation, setRotation] = useState(90);
  const [slotForm, setSlotForm] = useState({ code: '', label: '', width: 60, height: 110, rotation: 0, type: 'parking' });
  useEffect(() => { setWidth(road?.width || 70); setScale(100); }, [road?.roadId, road?.width]);
  useEffect(() => { if (slot) setSlotForm({ code: slot.code || '', label: slot.layout?.label || slot.code || '', width: slot.layout?.width || 60, height: slot.layout?.height || 110, rotation: slot.layout?.rotation || 0, type: slot.type || 'parking' }); }, [slot?._id]);
  const isBlock = blockSlots.length > 1;
  return (
    <section className="parking-cad-inspector">
      <p className="parking-cad-panel-title"><Settings2 size={16}/> Properties</p>
      {object && (
        <div className="parking-cad-property-detail">
          <b>{road ? road.label : slot.code}</b>
          <span>
            {road
              ? `Road · ${road.points.length} path points`
              : isBlock
                ? `Parking block · ${blockSlots.length} spaces`
                : `${slot.type || 'parking'} plot · ${slot.status} · ${Math.round(slot.layout.width)} × ${Math.round(slot.layout.height)}`}
          </span>
          <p>
            {road
              ? 'Drag either end handle to change the road length. Adjust lane width or scale the whole path here.'
              : isBlock
                ? 'Select any space to target the full block. Drag its side handle to adjust gaps without changing space sizes.'
                : slot.activeVehicle?.registration || slot.activeVehicle?.vehicleCode
                  ? `Current vehicle: ${slot.activeVehicle.registration || slot.activeVehicle.vehicleCode}. Use this plot in its matching workflow stage.`
                  : 'Edit the reference, dimensions, angle, and space type. Use Move to reposition it.'}
          </p>
          {road && canConfigure && (
            <div className="parking-road-resize">
              <label>
                Lane width
                <input type="number" min="10" max="600" value={width} onChange={(event) => setWidth(event.target.value)} onBlur={() => onRoadWidth(road, width)}/>
                <small>units</small>
              </label>
              <label>
                Path scale
                <input type="number" min="25" max="300" value={scale} onChange={(event) => setScale(event.target.value)}/>
                <small>%</small>
              </label>
              <button type="button" className="btn-secondary" onClick={() => onRoadScale(road, scale)}>Apply path size</button>
            </div>
          )}
          {slot && !isBlock && canConfigure && (
            <form className="parking-slot-editor" onSubmit={(event) => { event.preventDefault(); onSlotSave(slot, slotForm); }}>
              <label>Slot reference<input required minLength="2" maxLength="30" value={slotForm.code} onChange={(event) => setSlotForm({ ...slotForm, code: event.target.value })}/></label>
              <label>Display label<input maxLength="80" value={slotForm.label} onChange={(event) => setSlotForm({ ...slotForm, label: event.target.value })}/></label>
              <div>
                <label>Width<input type="number" min="20" max="800" value={slotForm.width} onChange={(event) => setSlotForm({ ...slotForm, width: event.target.value })}/></label>
                <label>Length<input type="number" min="20" max="800" value={slotForm.height} onChange={(event) => setSlotForm({ ...slotForm, height: event.target.value })}/></label>
              </div>
              <label>Rotation<input type="number" min="-360" max="360" value={slotForm.rotation} onChange={(event) => setSlotForm({ ...slotForm, rotation: event.target.value })}/></label>
              <label>
                Space type
                <select value={slotForm.type} onChange={(event) => setSlotForm({ ...slotForm, type: event.target.value })}>
                  <option value="parking">Parking</option>
                  <option value="inspection">Inspection</option>
                  <option value="road-test">Road test</option>
                  <option value="workshop">Workshop</option>
                  <option value="selling">Selling</option>
                  <option value="delivery">Delivery</option>
                </select>
              </label>
              <button type="submit" className="btn-primary">Save space</button>
            </form>
          )}
          {slot && isBlock && canConfigure && (
            <div className="parking-road-resize">
              <label>
                Rotate block
                <input type="number" min="-360" max="360" value={rotation} onChange={(event) => setRotation(event.target.value)}/>
                <small>degrees</small>
              </label>
              <button type="button" className="btn-secondary" onClick={() => onBlockRotate(slot.layout.section, rotation)}>Rotate complete block</button>
            </div>
          )}
          {canConfigure && (
            <>
              <button className="parking-cad-delete" disabled={!canDelete || deletePending} onClick={onDelete}>
                <Trash2 size={15}/>
                {isBlock ? `Delete complete block (${blockSlots.length} spaces)` : 'Delete selected'}
              </button>
              {isBlock && !canDelete && <p className="text-xs text-amber-800">All spaces must be available to delete this block.</p>}
              {deleteError && <p role="alert" className="mt-2 text-xs text-red-700">{deleteError}</p>}
            </>
          )}
        </div>
      )}
    </section>
  );
}
