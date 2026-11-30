/*
 * Bancada de Conexões (Mesa de Fusão) — Arquitetura Híbrida GPU (PixiJS WebGL)
 *
 * - Câmera (pan, scroll zoom, pinch-to-zoom) e arrasto de cards em 60/120fps via rAF + translate3d
 *   sem re-renders do React durante a interação.
 * - Zero setInterval: offsets das portas medidos apenas em mudanças estruturais;
 *   posições globais calculadas matematicamente em O(1) para linhas coladas às portas.
 * - Curvas Bézier bicolores, destaque (spotlight), linha de arrasto e hit-testing na GPU.
 * - Inspector HUD compacto na base (sem cobrir fibras) + identidade visual do Design System.
 */

import './styles.css';
import React, { useState, useRef, useEffect, useLayoutEffect, useMemo, useCallback, memo } from 'react';
import { Cable, X } from 'lucide-react';

import { ABNT_COLORS } from '../../../config/constants';
import { findConnection, getSignalInfo, isFiberLit } from '../../../utils';
import PixiConnectionsLayer from './PixiConnectionsLayer';
import { DeviceCard, CableCard, getPortKey } from './WorkbenchCards';
import WorkbenchToolbar from './WorkbenchToolbar';
import ConnectionInspectorHud from './ConnectionInspectorHud';

const GRID_SNAP_SIZE = 16;
const MIN_SCALE = 0.15;
const MAX_SCALE = 4;
const DRAG_DEADZONE_PX = 4;

const ConnectionWorkbench = ({
    item,
    items,
    connections,
    portLabels,
    signalNames,
    saveConnection,
    deleteConnectionDB,
    onAlertRequest,
    saveItem,
    saveItemSilent,
    onFullscreenChange,
    onConfirmRequest,
    hasBottomDraftBar = false,
    isReadOnly = false,
}) => {
    // --- Estados leves de UI (não mudam durante pan/zoom/drag) ---
    const [collapsedCards, setCollapsedCards] = useState(() => new Set());
    const [showTags, setShowTags] = useState(true);
    const [snapToGrid, setSnapToGrid] = useState(true);
    const [isFullscreen, setIsFullscreen] = useState(false);

    // Conexão em andamento (porta de origem selecionada)
    const [dragLine, setDragLine] = useState(null); // { startKey, portInfo } | null
    // Destaque de linha: hovered (preview rápido no desktop) e selected (fixada ao clicar/tocar)
    const [hoveredLineId, setHoveredLineId] = useState(null);
    const [selectedLineId, setSelectedLineId] = useState(null);
    // ID do card sendo arrastado no momento (apenas para anel visual de destaque no card)
    const [draggingNodeId, setDraggingNodeId] = useState(null);

    // Tema reativo (Light <-> Dark)
    const [isDarkMode, setIsDarkMode] = useState(() =>
        typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
    );

    useEffect(() => {
        if (typeof document === 'undefined') return undefined;
        const syncTheme = () => setIsDarkMode(document.documentElement.classList.contains('dark'));
        const obs = new MutationObserver(syncTheme);
        obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
        return () => obs.disconnect();
    }, []);

    // --- Refs de alta frequência (zero re-render em pan/zoom/drag) ---
    const workbenchRef = useRef(null);
    const worldLayerRef = useRef(null);
    const pixiRef = useRef(null);
    const zoomLabelRef = useRef(null);

    const cameraRef = useRef({ x: 0, y: 0, scale: 1 });
    const hasCenteredRef = useRef(false);
    const rafIdRef = useRef(null);

    // Mapa de posições em mundo de cada card (atualizado ao vivo durante o drag)
    const nodePosMapRef = useRef(new Map());
    // Mapa de offsets locais de cada porta em relação ao canto superior esquerdo do card pai
    const portOffsetsRef = useRef(new Map());

    // Refs de interação de ponteiros (mouse + touch + pinch)
    const activePointersRef = useRef(new Map()); // pointerId -> { x, y }
    const pinchStateRef = useRef(null); // { dist, midX, midY }
    const panDragRef = useRef(null); // { pointerId, startClientX, startClientY, startPanX, startPanY, moved }
    const nodeDragRef = useRef(null); // { pointerId, id, isCable, isSource, startClientX, startClientY, startNodeX, startNodeY, currentX, currentY, started, el }

    const snapToGridRef = useRef(snapToGrid);
    snapToGridRef.current = snapToGrid;

    const hoveredLineIdRef = useRef(hoveredLineId);
    hoveredLineIdRef.current = hoveredLineId;

    const selectedLineIdRef = useRef(selectedLineId);
    selectedLineIdRef.current = selectedLineId;

    const dragLineRef = useRef(dragLine);
    dragLineRef.current = dragLine;

    const isDarkRef = useRef(isDarkMode);
    isDarkRef.current = isDarkMode;

    // --- Inicializa posições padrão para itens sem coordenadas (sem sujar o histórico) ---
    useEffect(() => {
        const persistInit = saveItemSilent || saveItem;
        if (!persistInit) return;
        const currentDevs = items.filter((i) => i.parentId === item.id);
        const currentCabs = items.filter(
            (i) => (i.fromNode === item.id || i.toNode === item.id) && i.type === 'CABLE'
        );

        currentDevs.forEach((d, idx) => {
            if (d.x === undefined || d.y === undefined) {
                persistInit({
                    ...d,
                    x: 48 + (idx % 3) * 240,
                    y: 48 + Math.floor(idx / 3) * 280,
                });
            }
        });
        currentCabs.forEach((c, idx) => {
            const isSource = c.fromNode === item.id;
            const posKey = isSource ? 'localPosA' : 'localPosB';
            if (!c[posKey]) {
                persistInit({
                    ...c,
                    [posKey]: { x: 48 + idx * 160, y: 380 },
                });
            }
        });
    }, [item.id, items, saveItem, saveItemSilent]);

    // --- 1. Índices O(1) memoizados ---
    const { devs, cabs } = useMemo(() => {
        const dList = [];
        const cList = [];
        for (let i = 0; i < items.length; i++) {
            const it = items[i];
            if (it.parentId === item.id) {
                dList.push(it);
            } else if (it.type === 'CABLE' && (it.fromNode === item.id || it.toNode === item.id)) {
                cList.push(it);
            }
        }
        return { devs: dList, cabs: cList };
    }, [items, item.id]);

    // Mantém nodePosMapRef sincronizado com os dados persistidos (sem sobrescrever o card atualmente arrastado)
    useMemo(() => {
        const draggedId = nodeDragRef.current?.id;
        const map = nodePosMapRef.current;

        for (let i = 0; i < devs.length; i++) {
            const d = devs[i];
            if (d.id === draggedId) continue;
            map.set(d.id, { x: d.x || 0, y: d.y || 0 });
        }
        for (let i = 0; i < cabs.length; i++) {
            const c = cabs[i];
            if (c.id === draggedId) continue;
            const isSource = c.fromNode === item.id;
            const pos = isSource ? (c.localPosA || { x: 0, y: 0 }) : (c.localPosB || { x: 0, y: 0 });
            map.set(c.id, { x: pos.x || 0, y: pos.y || 0 });
        }
    }, [devs, cabs, item.id]);

    const { allPorts, portsByItemId, portByKey } = useMemo(() => {
        const ports = [];
        const byItem = new Map();
        const byKey = new Map();

        const pushPort = (p) => {
            ports.push(p);
            const k = getPortKey(p.item.id, p.portIndex, p.side);
            byKey.set(k, p);
            let list = byItem.get(p.item.id);
            if (!list) {
                list = [];
                byItem.set(p.item.id, list);
            }
            list.push(p);
        };

        for (let dIdx = 0; dIdx < devs.length; dIdx++) {
            const d = devs[dIdx];
            if (d.type === 'OLT') {
                for (let i = 0; i < (d.uplinkCount || 0); i++) {
                    const bIdx = `u-${i}`;
                    if (d.portConfigs?.[bIdx] === 'duplex') {
                        pushPort({ item: d, portIndex: `${bIdx}-TX`, side: 'A', label: `${d.name} • Uplink ${i + 1} TX`, isUplink: true });
                        pushPort({ item: d, portIndex: `${bIdx}-RX`, side: 'A', label: `${d.name} • Uplink ${i + 1} RX`, isUplink: true });
                    } else {
                        pushPort({ item: d, portIndex: bIdx, side: 'A', label: `${d.name} • Uplink ${i + 1}`, isUplink: true });
                    }
                }
                (d.interfaces || []).forEach((iface, idx) => {
                    for (let p = 0; p < iface.portCount; p++) {
                        const bIdx = `i-${idx}-p-${p}`;
                        if (d.portConfigs?.[bIdx] === 'duplex') {
                            pushPort({ item: d, portIndex: `${bIdx}-TX`, side: 'A', label: `${d.name} • ${iface.name} PON ${p} TX` });
                            pushPort({ item: d, portIndex: `${bIdx}-RX`, side: 'A', label: `${d.name} • ${iface.name} PON ${p} RX` });
                        } else {
                            pushPort({ item: d, portIndex: bIdx, side: 'A', label: `${d.name} • ${iface.name} PON ${p}` });
                        }
                    }
                });
            } else if (d.type === 'DIO') {
                if (d.cards && d.cards.length > 0) {
                    d.cards.forEach((card, cIdx) => {
                        for (let p = 0; p < card.portCount; p++) {
                            pushPort({ item: d, portIndex: `c-${cIdx}-p-${p}`, side: 'FRONT', label: `${d.name} • C${cIdx + 1}-P${p + 1} F`, isPatchPanel: true, cardId: `dio-${d.id}-card-${cIdx}` });
                            pushPort({ item: d, portIndex: `c-${cIdx}-p-${p}`, side: 'BACK', label: `${d.name} • C${cIdx + 1}-P${p + 1} T`, cardId: `dio-${d.id}-card-${cIdx}` });
                        }
                    });
                } else {
                    for (let i = 0; i < (d.ports || 0); i++) {
                        pushPort({ item: d, portIndex: i, side: 'FRONT', label: `${d.name} • Frente ${i + 1}`, isPatchPanel: true });
                        pushPort({ item: d, portIndex: i, side: 'BACK', label: `${d.name} • Trás ${i + 1}` });
                    }
                }
            } else if (d.type === 'SPLITTER') {
                pushPort({ item: d, portIndex: 0, side: 'A', label: `${d.name} • ENTRADA`, isInput: true });
                for (let i = 1; i < (d.ports || 0); i++) {
                    pushPort({ item: d, portIndex: i, side: 'A', label: `${d.name} • Saída ${i}` });
                }
            } else if (d.type === 'POE') {
                for (let i = 0; i < (d.ports || 1); i++) {
                    pushPort({ item: d, portIndex: i, side: 'POE', label: `${d.name} • POE ${i + 1}`, isPatchPanel: true });
                    pushPort({ item: d, portIndex: i, side: 'LAN', label: `${d.name} • LAN ${i + 1}` });
                }
            } else {
                for (let i = 0; i < (d.ports || 1); i++) {
                    if (d.portConfigs?.[i] === 'duplex') {
                        pushPort({ item: d, portIndex: `${i}-TX`, side: 'A', label: `${d.name} • Porta ${i + 1} TX` });
                        pushPort({ item: d, portIndex: `${i}-RX`, side: 'A', label: `${d.name} • Porta ${i + 1} RX` });
                    } else {
                        pushPort({ item: d, portIndex: i, side: 'A', label: `${d.name} • Porta ${i + 1}` });
                    }
                }
            }
        }

        for (let cIdx = 0; cIdx < cabs.length; cIdx++) {
            const c = cabs[cIdx];
            const side = c.fromNode === item.id ? 'A' : 'B';
            for (let i = 0; i < (c.ports || 0); i++) {
                pushPort({
                    item: c,
                    portIndex: i,
                    side,
                    label: `${c.name} (${side}) • Fibra ${i + 1}`,
                    color: ABNT_COLORS[i % 12],
                    isCable: true,
                    cableColor: c.color,
                });
            }
        }

        return { allPorts: ports, portsByItemId: byItem, portByKey: byKey };
    }, [devs, cabs, item.id]);

    const { connectionByPortKey, connectionById } = useMemo(() => {
        const byPort = new Map();
        const byId = new Map();
        for (let i = 0; i < connections.length; i++) {
            const conn = connections[i];
            byId.set(conn.id, conn);
            const fromKey = getPortKey(conn.fromId, conn.fromPort, conn.fromSide);
            const toKey = getPortKey(conn.toId, conn.toPort, conn.toSide);
            byPort.set(fromKey, conn);
            byPort.set(toKey, conn);
        }
        return { connectionByPortKey: byPort, connectionById: byId };
    }, [connections]);

    // Cache de sinais ópticos e estado acesa/apagada por porta (calculado uma única vez quando os dados mudam)
    const { signalByPortKey, litByPortKey } = useMemo(() => {
        const sigMap = new Map();
        const litMap = new Map();

        for (let i = 0; i < allPorts.length; i++) {
            const p = allPorts[i];
            const key = getPortKey(p.item.id, p.portIndex, p.side);
            const sigs = getSignalInfo(items, connections, portLabels, signalNames, p.item.id, p.portIndex, p.side);
            if (sigs && sigs.length > 0) {
                if (isFiberLit(sigs)) {
                    litMap.set(key, true);
                }
                if (showTags) {
                    const isDIOFront = (p.item.type === 'DIO' || p.item.name?.includes('DIO')) && p.side === 'FRONT';
                    if (!isDIOFront) {
                        sigMap.set(key, sigs.map((s) => s.name).join(' | '));
                    }
                }
            }
        }
        return { signalByPortKey: sigMap, litByPortKey: litMap };
    }, [showTags, allPorts, items, connections, portLabels, signalNames]);

    // Portas destacadas quando uma conexão está em hover ou selecionada no HUD
    const activeConnectionId = selectedLineId || hoveredLineId;
    const spotlightKeys = useMemo(() => {
        if (!activeConnectionId) return null;
        const conn = connectionById.get(activeConnectionId);
        if (!conn) return null;
        return new Set([
            getPortKey(conn.fromId, conn.fromPort, conn.fromSide),
            getPortKey(conn.toId, conn.toPort, conn.toSide),
        ]);
    }, [activeConnectionId, connectionById]);

    // Detalhes completos da conexão ativa para o ConnectionInspectorHud
    const activeConnectionDetails = useMemo(() => {
        if (!activeConnectionId) return null;
        const conn = connectionById.get(activeConnectionId);
        if (!conn) return null;

        const fromKey = getPortKey(conn.fromId, conn.fromPort, conn.fromSide);
        const toKey = getPortKey(conn.toId, conn.toPort, conn.toSide);
        const fromPort = portByKey.get(fromKey);
        const toPort = portByKey.get(toKey);
        const signals = getSignalInfo(items, connections, portLabels, signalNames, conn.fromId, conn.fromPort, conn.fromSide) || [];

        return {
            id: conn.id,
            type: conn.type,
            fromLabel: fromPort?.label || `${conn.fromId} • ${conn.fromPort}`,
            toLabel: toPort?.label || `${conn.toId} • ${conn.toPort}`,
            fromColor: fromPort?.color?.hex || (fromPort?.isPatchPanel ? '#fcaf17' : fromPort?.isInput ? '#22c55e' : fromPort?.isUplink ? '#38bdf8' : '#94a3b8'),
            toColor: toPort?.color?.hex || (toPort?.isPatchPanel ? '#fcaf17' : toPort?.isInput ? '#22c55e' : toPort?.isUplink ? '#38bdf8' : '#94a3b8'),
            signals,
            isLit: isFiberLit(signals),
            createdBy: conn.createdBy,
            createdAt: conn.createdAt,
            modifiedBy: conn.modifiedBy,
            modifiedAt: conn.modifiedAt,
        };
    }, [activeConnectionId, connectionById, portByKey, items, connections, portLabels, signalNames]);

    // Limpa seleção caso a conexão selecionada tenha sido excluída
    useEffect(() => {
        if (selectedLineId && !connectionById.has(selectedLineId)) {
            setSelectedLineId(null);
        }
        if (hoveredLineId && !connectionById.has(hoveredLineId)) {
            setHoveredLineId(null);
        }
    }, [connectionById, selectedLineId, hoveredLineId]);

    // --- 2. Câmera imperativa em 60/120fps (GPU translate3d + PixiJS) ---
    const applyCameraToDom = useCallback(() => {
        const { x, y, scale } = cameraRef.current;
        if (worldLayerRef.current) {
            worldLayerRef.current.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`;
        }
        if (workbenchRef.current) {
            const gridStep = Math.max(8, 20 * scale);
            workbenchRef.current.style.backgroundSize = `${gridStep}px ${gridStep}px`;
            workbenchRef.current.style.backgroundPosition = `${x}px ${y}px`;
        }
        if (pixiRef.current) {
            pixiRef.current.syncCamera(x, y, scale);
        }
        if (zoomLabelRef.current) {
            zoomLabelRef.current.textContent = `${Math.round(scale * 100)}%`;
        }
    }, []);

    const scheduleCameraFrame = useCallback(() => {
        if (rafIdRef.current !== null) return;
        rafIdRef.current = requestAnimationFrame(() => {
            rafIdRef.current = null;
            applyCameraToDom();
        });
    }, [applyCameraToDom]);

    useEffect(() => {
        return () => {
            if (rafIdRef.current !== null) cancelAnimationFrame(rafIdRef.current);
        };
    }, []);

    // --- 3. Medição estrutural de offsets de portas + envio de curvas para GPU ---
    const getPortWorldPos = useCallback((portKey) => {
        const off = portOffsetsRef.current.get(portKey);
        if (!off) return null;
        const nodePos = nodePosMapRef.current.get(off.nodeId);
        if (!nodePos) return null;
        return {
            x: nodePos.x + off.offsetX,
            y: nodePos.y + off.offsetY,
        };
    }, []);

    const isPortCollapsed = useCallback(
        (itemId, portIndex) => {
            if (collapsedCards.has(itemId)) return true;
            const portStr = String(portIndex);
            if (portStr.startsWith('c-')) {
                const cIdx = portStr.split('-')[1];
                if (collapsedCards.has(`dio-${itemId}-card-${cIdx}`)) return true;
            }
            if (portStr.startsWith('u-')) {
                if (collapsedCards.has(`olt-${itemId}-uplinks`)) return true;
            }
            if (portStr.includes('-p-') && !portStr.startsWith('c-')) {
                const ifaceIdx = portStr.split('-')[1];
                if (collapsedCards.has(`olt-${itemId}-iface-${ifaceIdx}`)) return true;
            }
            return false;
        },
        [collapsedCards]
    );

    const pushLinesToGpu = useCallback(() => {
        if (!pixiRef.current) return;

        const lines = [];
        for (let i = 0; i < connections.length; i++) {
            const conn = connections[i];
            if (isPortCollapsed(conn.fromId, conn.fromPort) || isPortCollapsed(conn.toId, conn.toPort)) {
                continue;
            }

            const fromKey = getPortKey(conn.fromId, conn.fromPort, conn.fromSide);
            const toKey = getPortKey(conn.toId, conn.toPort, conn.toSide);
            const fromPos = getPortWorldPos(fromKey);
            const toPos = getPortWorldPos(toKey);
            if (!fromPos || !toPos) continue;

            const fromPortInfo = portByKey.get(fromKey);
            const toPortInfo = portByKey.get(toKey);

            lines.push({
                id: conn.id,
                fromPos,
                toPos,
                fromColor: fromPortInfo?.color?.hex || (fromPortInfo?.isPatchPanel ? '#fcaf17' : fromPortInfo?.isInput ? '#22c55e' : fromPortInfo?.isUplink ? '#38bdf8' : '#94a3b8'),
                toColor: toPortInfo?.color?.hex || (toPortInfo?.isPatchPanel ? '#fcaf17' : toPortInfo?.isInput ? '#22c55e' : toPortInfo?.isUplink ? '#38bdf8' : '#94a3b8'),
                isLit: Boolean(litByPortKey.get(fromKey) || litByPortKey.get(toKey)),
            });
        }

        pixiRef.current.updateLines(lines, hoveredLineIdRef.current, selectedLineIdRef.current);
    }, [connections, isPortCollapsed, getPortWorldPos, portByKey, litByPortKey]);

    const measurePortOffsets = useCallback(() => {
        const worldEl = worldLayerRef.current;
        if (!worldEl) return;

        const s = cameraRef.current.scale || 1;
        const nextOffsets = new Map();
        const cardEls = worldEl.querySelectorAll('[data-node-id]');

        cardEls.forEach((cardEl) => {
            const nodeId = cardEl.getAttribute('data-node-id');
            if (!nodeId) return;
            const cardRect = cardEl.getBoundingClientRect();
            const portEls = cardEl.querySelectorAll('[data-port-key]');
            portEls.forEach((portEl) => {
                const key = portEl.getAttribute('data-port-key');
                if (!key) return;
                const pRect = portEl.getBoundingClientRect();
                const offsetX = (pRect.left + pRect.width / 2 - cardRect.left) / s;
                const offsetY = (pRect.top + pRect.height / 2 - cardRect.top) / s;
                nextOffsets.set(key, { nodeId, offsetX, offsetY });
            });
        });

        portOffsetsRef.current = nextOffsets;
        pushLinesToGpu();
    }, [pushLinesToGpu]);

    // Garante aplicação inicial da câmera e reaplicação caso o tema mude
    useLayoutEffect(() => {
        applyCameraToDom();
    }, [isDarkMode, applyCameraToDom]);

    // Mede offsets sempre que estrutura (itens, conexões ou cards recolhidos) mudar
    useLayoutEffect(() => {
        const raf = requestAnimationFrame(() => {
            measurePortOffsets();
        });
        return () => cancelAnimationFrame(raf);
    }, [devs, cabs, connections, collapsedCards, measurePortOffsets]);

    // Re-mede se algum card mudar de altura (ex.: carregamento de fonte)
    useEffect(() => {
        const container = workbenchRef.current;
        if (!container) return undefined;
        const ro = new ResizeObserver(() => {
            measurePortOffsets();
            applyCameraToDom();
        });
        ro.observe(container);
        return () => ro.disconnect();
    }, [measurePortOffsets, applyCameraToDom]);

    // Sincroniza highlight na GPU sem recalcular geometria completa
    useEffect(() => {
        pixiRef.current?.updateHighlight(hoveredLineId, selectedLineId);
    }, [hoveredLineId, selectedLineId]);

    // Limpa linha preview na GPU quando dragLine é encerrado
    useEffect(() => {
        if (!dragLine) {
            pixiRef.current?.updatePreviewLine(null, null);
        }
    }, [dragLine]);

    // --- 4. Fit-to-Screen (Centralizar tudo na área visível) ---
    const fitAllToScreen = useCallback(() => {
        const container = workbenchRef.current;
        const worldEl = worldLayerRef.current;
        if (!container || !worldEl) return;

        const nodes = worldEl.querySelectorAll('[data-node-id]');
        if (nodes.length === 0) return;

        const containerRect = container.getBoundingClientRect();
        const { x: curPanX, y: curPanY, scale: curScale } = cameraRef.current;

        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;

        nodes.forEach((el) => {
            const r = el.getBoundingClientRect();
            const cx = (r.left - containerRect.left - curPanX) / curScale;
            const cy = (r.top - containerRect.top - curPanY) / curScale;
            const cw = r.width / curScale;
            const ch = r.height / curScale;
            if (cx < minX) minX = cx;
            if (cy < minY) minY = cy;
            if (cx + cw > maxX) maxX = cx + cw;
            if (cy + ch > maxY) maxY = cy + ch;
        });

        if (minX === Infinity) return;

        const PADDING = 48;
        const cw = container.clientWidth;
        const ch = container.clientHeight;
        const contentW = Math.max(maxX - minX, 1);
        const contentH = Math.max(maxY - minY, 1);
        const scaleX = (cw - PADDING * 2) / contentW;
        const scaleY = (ch - PADDING * 2) / contentH;
        const newScale = Math.min(Math.max(Math.min(scaleX, scaleY), MIN_SCALE), 1.6);

        const centerX = (minX + maxX) / 2;
        const centerY = (minY + maxY) / 2;
        cameraRef.current = {
            x: cw / 2 - centerX * newScale,
            y: ch / 2 - centerY * newScale,
            scale: newScale,
        };
        applyCameraToDom();
    }, [applyCameraToDom]);

    useEffect(() => {
        hasCenteredRef.current = false;
        setDragLine(null);
        setSelectedLineId(null);
        setHoveredLineId(null);
        setCollapsedCards(new Set());
        pixiRef.current?.updatePreviewLine(null, null);

        const t = setTimeout(() => {
            if (hasCenteredRef.current) return;
            measurePortOffsets();
            fitAllToScreen();
            hasCenteredRef.current = true;
        }, 120);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [item.id]);

    // --- 5. Zoom centralizado (botões e scroll) ---
    const zoomAtPoint = useCallback(
        (targetScale, screenX, screenY) => {
            const clamped = Math.min(Math.max(targetScale, MIN_SCALE), MAX_SCALE);
            const cur = cameraRef.current;
            const ratio = clamped / cur.scale;
            cameraRef.current = {
                x: screenX - (screenX - cur.x) * ratio,
                y: screenY - (screenY - cur.y) * ratio,
                scale: clamped,
            };
            scheduleCameraFrame();
        },
        [scheduleCameraFrame]
    );

    const handleZoomByFactor = useCallback(
        (factor) => {
            const container = workbenchRef.current;
            if (!container) return;
            const cx = container.clientWidth / 2;
            const cy = container.clientHeight / 2;
            zoomAtPoint(cameraRef.current.scale * factor, cx, cy);
        },
        [zoomAtPoint]
    );

    // Wheel listener nativo non-passive para zoom fluido sem rolar a página
    useEffect(() => {
        const el = workbenchRef.current;
        if (!el) return undefined;

        const onWheel = (e) => {
            e.preventDefault();
            const rect = el.getBoundingClientRect();
            const mx = e.clientX - rect.left;
            const my = e.clientY - rect.top;
            const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
            zoomAtPoint(cameraRef.current.scale * factor, mx, my);
        };

        el.addEventListener('wheel', onWheel, { passive: false });
        return () => el.removeEventListener('wheel', onWheel);
    }, [zoomAtPoint]);

    // --- 6. Ações de Conexão e Exclusão ---
    const toggleCard = useCallback((id) => {
        setCollapsedCards((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    }, []);

    const handleRotateCard = useCallback(
        (nodeId, isCable = false, isSource = true) => {
            if (isReadOnly) return;
            if (isCable) {
                const cab = items.find((i) => i.id === nodeId);
                if (!cab) return;
                const field = isSource ? 'localRotA' : 'localRotB';
                const currentRot = Number(cab[field]) || 0;
                const nextRot = (currentRot + 90) % 360;
                saveItem({ ...cab, [field]: nextRot });
            } else {
                const dev = items.find((i) => i.id === nodeId);
                if (!dev) return;
                const currentRot = Number(dev.wbRotation) || 0;
                const nextRot = (currentRot + 90) % 360;
                saveItem({ ...dev, wbRotation: nextRot });
            }
        },
        [isReadOnly, items, saveItem]
    );

    const toggleFullscreen = useCallback(() => {
        setIsFullscreen((f) => {
            const next = !f;
            if (onFullscreenChange) onFullscreenChange(next);
            return next;
        });
    }, [onFullscreenChange]);

    const handleToggleTheme = useCallback(() => {
        const nextDark = !document.documentElement.classList.contains('dark');
        document.documentElement.classList.toggle('dark', nextDark);
        try {
            localStorage.setItem('ftth_theme', nextDark ? 'dark' : 'light');
        } catch {
            // ignora bloqueio de storage
        }
        window.dispatchEvent(new CustomEvent('ftth-theme-change', { detail: { isDark: nextDark } }));
        setIsDarkMode(nextDark);
    }, []);

    const requestDisconnect = useCallback(
        (connId) => {
            if (isReadOnly || !connId) return;
            onConfirmRequest(
                'Remover Conexão',
                'Deseja realmente remover esta conexão?',
                () => {
                    deleteConnectionDB(connId);
                    setSelectedLineId((prev) => (prev === connId ? null : prev));
                    setHoveredLineId((prev) => (prev === connId ? null : prev));
                    setDragLine(null);
                },
                () => setDragLine(null)
            );
        },
        [isReadOnly, onConfirmRequest, deleteConnectionDB]
    );

    const attemptConnection = useCallback(
        (sourcePort, targetPort) => {
            const targetKey = getPortKey(targetPort.item.id, targetPort.portIndex, targetPort.side);
            const startKey = getPortKey(sourcePort.item.id, sourcePort.portIndex, sourcePort.side);

            if (targetKey !== startKey) {
                const targetConn = findConnection(connections, targetPort.item.id, targetPort.portIndex, targetPort.side);
                if (targetConn) {
                    onAlertRequest('Ocupada', 'Porta de destino já está conectada.');
                } else {
                    const sourceItem = sourcePort.item;
                    const targetItem = targetPort.item;
                    const type = sourceItem.parentId === item.id && targetItem.parentId === item.id ? 'PATCH' : 'FUSION';
                    saveConnection({
                        id: Date.now().toString(),
                        type,
                        fromId: sourceItem.id,
                        fromPort: sourcePort.portIndex,
                        fromSide: sourcePort.side,
                        toId: targetItem.id,
                        toPort: targetPort.portIndex,
                        toSide: targetPort.side,
                    });
                }
            }
            setDragLine(null);
            pixiRef.current?.updatePreviewLine(null, null);
        },
        [connections, item.id, onAlertRequest, saveConnection]
    );

    const handlePortSelect = useCallback(
        (portInfo) => {
            if (isReadOnly) return;
            const key = getPortKey(portInfo.item.id, portInfo.portIndex, portInfo.side);
            const existingConn = connectionByPortKey.get(key);
            const activeDrag = dragLineRef.current;

            if (activeDrag) {
                if (activeDrag.startKey === key) {
                    setDragLine(null);
                    pixiRef.current?.updatePreviewLine(null, null);
                } else if (existingConn) {
                    onAlertRequest('Ocupada', 'Esta porta já está conectada. Desconecte primeiro para religar.');
                } else {
                    attemptConnection(activeDrag.portInfo, portInfo);
                }
                return;
            }

            if (existingConn) {
                requestDisconnect(existingConn.id);
                return;
            }

            // Inicia seleção de nova conexão a partir desta porta livre
            setSelectedLineId(null);
            setDragLine({ startKey: key, portInfo });
        },
        [connectionByPortKey, onAlertRequest, attemptConnection, requestDisconnect]
    );

    // --- 7. Pointer Engine unificado (PC + Smartphones: Pan, Pinch-to-Zoom, Drag Node, Hit-Test) ---
    const handleStartNodeDrag = useCallback((e, nodeId, isCable = false, isSource = true) => {
        if (isReadOnly) return;
        if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
        e.stopPropagation();

        // Se já existe 1 dedo na tela e entrou o 2º dedo, deixa o pinch-to-zoom assumir no container
        if (activePointersRef.current.size >= 1) {
            return;
        }

        activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

        const pos = nodePosMapRef.current.get(nodeId) || { x: 0, y: 0 };
        const el = worldLayerRef.current?.querySelector(`[data-node-id="${nodeId}"]`) || null;

        nodeDragRef.current = {
            pointerId: e.pointerId,
            id: nodeId,
            isCable,
            isSource,
            startClientX: e.clientX,
            startClientY: e.clientY,
            startNodeX: pos.x,
            startNodeY: pos.y,
            currentX: pos.x,
            currentY: pos.y,
            started: false,
            el,
        };

        try {
            workbenchRef.current?.setPointerCapture(e.pointerId);
        } catch {
            // fallback seguro se pointer capture falhar
        }
    }, []);

    const handleCanvasPointerDown = useCallback((e) => {
        if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;

        activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

        // 2 dedos simultâneos -> ativa Pinch-to-Zoom + Two-Finger Pan
        if (activePointersRef.current.size === 2) {
            // Cancela eventual pan ou arrasto de card em andamento
            panDragRef.current = null;
            if (nodeDragRef.current) {
                nodeDragRef.current = null;
                setDraggingNodeId(null);
            }

            const pts = Array.from(activePointersRef.current.values());
            const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
            pinchStateRef.current = {
                dist: Math.max(dist, 1),
                midX: (pts[0].x + pts[1].x) / 2,
                midY: (pts[0].y + pts[1].y) / 2,
            };
            return;
        }

        // Se algum card já capturou esse pointer, não iniciar pan
        if (nodeDragRef.current && nodeDragRef.current.pointerId === e.pointerId) return;

        panDragRef.current = {
            pointerId: e.pointerId,
            pointerType: e.pointerType,
            startClientX: e.clientX,
            startClientY: e.clientY,
            startPanX: cameraRef.current.x,
            startPanY: cameraRef.current.y,
            moved: false,
        };

        try {
            e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
            // ignora
        }
    }, []);

    const handleCanvasPointerMove = useCallback(
        (e) => {
            if (activePointersRef.current.has(e.pointerId)) {
                activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            }

            // 1. Pinch-to-zoom multi-toque (2 dedos)
            if (activePointersRef.current.size === 2 && pinchStateRef.current && workbenchRef.current) {
                const pts = Array.from(activePointersRef.current.values());
                const newDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
                const newMidX = (pts[0].x + pts[1].x) / 2;
                const newMidY = (pts[0].y + pts[1].y) / 2;

                if (newDist > 10 && pinchStateRef.current.dist > 10) {
                    const rect = workbenchRef.current.getBoundingClientRect();
                    const prev = pinchStateRef.current;
                    const cur = cameraRef.current;

                    const ratio = newDist / prev.dist;
                    const newScale = Math.min(Math.max(cur.scale * ratio, MIN_SCALE), MAX_SCALE);
                    const scaleChange = newScale / cur.scale;

                    const localMidX = newMidX - rect.left;
                    const localMidY = newMidY - rect.top;
                    const deltaMidX = newMidX - prev.midX;
                    const deltaMidY = newMidY - prev.midY;

                    cameraRef.current = {
                        x: localMidX - (localMidX - (cur.x + deltaMidX)) * scaleChange,
                        y: localMidY - (localMidY - (cur.y + deltaMidY)) * scaleChange,
                        scale: newScale,
                    };
                    scheduleCameraFrame();
                }

                pinchStateRef.current = { dist: newDist, midX: newMidX, midY: newMidY };
                return;
            }

            // 2. Arrasto de card em 60/120fps (GPU translate3d + linhas coladas em tempo real)
            const nd = nodeDragRef.current;
            if (nd && nd.pointerId === e.pointerId) {
                const rawDx = e.clientX - nd.startClientX;
                const rawDy = e.clientY - nd.startClientY;

                if (!nd.started) {
                    if (Math.hypot(rawDx, rawDy) < DRAG_DEADZONE_PX) return;
                    nd.started = true;
                    setDraggingNodeId(nd.id);
                }

                const s = cameraRef.current.scale || 1;
                let nextX = nd.startNodeX + rawDx / s;
                let nextY = nd.startNodeY + rawDy / s;

                if (snapToGridRef.current) {
                    nextX = Math.round(nextX / GRID_SNAP_SIZE) * GRID_SNAP_SIZE;
                    nextY = Math.round(nextY / GRID_SNAP_SIZE) * GRID_SNAP_SIZE;
                }

                if (nextX !== nd.currentX || nextY !== nd.currentY) {
                    nd.currentX = nextX;
                    nd.currentY = nextY;
                    nodePosMapRef.current.set(nd.id, { x: nextX, y: nextY });

                    if (nd.el) {
                        nd.el.style.transform = `translate3d(${nextX}px, ${nextY}px, 0)`;
                    }
                    pushLinesToGpu();
                }
                return;
            }

            // 3. Pan da câmera no canvas
            const pd = panDragRef.current;
            if (pd && pd.pointerId === e.pointerId) {
                const dx = e.clientX - pd.startClientX;
                const dy = e.clientY - pd.startClientY;
                if (!pd.moved && Math.hypot(dx, dy) >= DRAG_DEADZONE_PX) {
                    pd.moved = true;
                }
                if (pd.moved) {
                    cameraRef.current = {
                        ...cameraRef.current,
                        x: pd.startPanX + dx,
                        y: pd.startPanY + dy,
                    };
                    scheduleCameraFrame();
                }
                return;
            }

            // 4. Hover sobre conexões e linha tracejada ao vivo (Desktop mouse)
            if (e.pointerType === 'mouse' && workbenchRef.current && pixiRef.current) {
                const rect = workbenchRef.current.getBoundingClientRect();
                const { x: panX, y: panY, scale } = cameraRef.current;
                const worldX = (e.clientX - rect.left - panX) / scale;
                const worldY = (e.clientY - rect.top - panY) / scale;

                // Linha guia tracejada quando há porta de origem selecionada
                if (dragLineRef.current) {
                    const startPos = getPortWorldPos(dragLineRef.current.startKey);
                    if (startPos) {
                        pixiRef.current.updatePreviewLine(startPos, { x: worldX, y: worldY });
                    }
                    if (hoveredLineIdRef.current !== null) setHoveredLineId(null);
                    return;
                }

                // Não dispara hover de linha quando o cursor está sobre um botão/porta interativa
                const overInteractive = e.target?.closest?.('button, [data-port-key]');
                if (overInteractive) {
                    if (hoveredLineIdRef.current !== null) setHoveredLineId(null);
                    return;
                }

                const tol = Math.max(10 / scale, 6);
                const hitId = pixiRef.current.hitTest(worldX, worldY, tol);
                if (hitId !== hoveredLineIdRef.current) {
                    setHoveredLineId(hitId);
                }
            }
        },
        [scheduleCameraFrame, pushLinesToGpu, getPortWorldPos]
    );

    const handleCanvasPointerUp = useCallback(
        (e) => {
            activePointersRef.current.delete(e.pointerId);
            if (activePointersRef.current.size < 2) {
                pinchStateRef.current = null;
            }

            // Finaliza arrasto de card e persiste posição única no Firebase
            const nd = nodeDragRef.current;
            if (nd && nd.pointerId === e.pointerId) {
                nodeDragRef.current = null;
                setDraggingNodeId(null);

                if (nd.started) {
                    const finalX = Math.round(nd.currentX);
                    const finalY = Math.round(nd.currentY);
                    nodePosMapRef.current.set(nd.id, { x: finalX, y: finalY });
                    if (nd.el) {
                        nd.el.style.transform = `translate3d(${finalX}px, ${finalY}px, 0)`;
                    }
                    pushLinesToGpu();

                    if (finalX !== Math.round(nd.startNodeX) || finalY !== Math.round(nd.startNodeY)) {
                        if (nd.isCable) {
                            const cab = items.find((i) => i.id === nd.id);
                            if (cab) {
                                const field = nd.isSource ? 'localPosA' : 'localPosB';
                                saveItem({ ...cab, [field]: { x: finalX, y: finalY } });
                            }
                        } else {
                            const dev = items.find((i) => i.id === nd.id);
                            if (dev) {
                                saveItem({ ...dev, x: finalX, y: finalY });
                            }
                        }
                    }
                }
                return;
            }

            // Finaliza pan ou processa clique/toque rápido em uma conexão (hit-test GPU)
            const pd = panDragRef.current;
            if (pd && pd.pointerId === e.pointerId) {
                panDragRef.current = null;

                if (!pd.moved && workbenchRef.current && pixiRef.current) {
                    const overInteractive = e.target?.closest?.('button, [data-port-key]');
                    if (!overInteractive) {
                        const rect = workbenchRef.current.getBoundingClientRect();
                        const { x: panX, y: panY, scale } = cameraRef.current;
                        const worldX = (e.clientX - rect.left - panX) / scale;
                        const worldY = (e.clientY - rect.top - panY) / scale;
                        const baseTol = pd.pointerType === 'touch' ? 20 : 12;
                        const hitId = pixiRef.current.hitTest(worldX, worldY, Math.max(baseTol / scale, 8));

                        if (dragLineRef.current) {
                            // Clicou fora enquanto conectava -> cancela modo conexão
                            setDragLine(null);
                            pixiRef.current.updatePreviewLine(null, null);
                        } else if (hitId) {
                            setSelectedLineId((prev) => (prev === hitId ? null : hitId));
                        } else {
                            setSelectedLineId(null);
                        }
                    }
                }
            }
        },
        [items, saveItem, pushLinesToGpu]
    );

    const handleCanvasPointerLeave = useCallback((e) => {
        if (e.pointerType === 'mouse' && !panDragRef.current && !nodeDragRef.current) {
            setHoveredLineId(null);
        }
    }, []);

    const gridDotColor = isDarkMode ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.14)';

    return (
        <div
            ref={workbenchRef}
            className="relative flex-1 overflow-hidden bg-[var(--ds-surface-page)] cursor-grab active:cursor-grabbing touch-none select-none"
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            onPointerCancel={handleCanvasPointerUp}
            onPointerLeave={handleCanvasPointerLeave}
            style={{
                backgroundImage: `radial-gradient(${gridDotColor} 1px, transparent 1px)`,
            }}
        >
            {/* Indicador flutuante discreto quando uma porta de origem está selecionada */}
            {dragLine && (
                <div
                    className="pointer-events-none absolute inset-x-0 top-3 z-40 flex justify-center px-3"
                >
                    <div
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                        className="pointer-events-auto inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[var(--ds-brand-primary)] text-[var(--ds-brand-on-primary)] shadow-xl border border-black/15 text-xs font-bold animate-in fade-in slide-in-from-top-2 duration-150 max-w-[calc(100%-5rem)]"
                    >
                        <Cable size={14} className="shrink-0" />
                        <span className="truncate">
                            Conectando: {dragLine.portInfo.label} — toque na porta de destino
                        </span>
                        <button
                            type="button"
                            onClick={() => {
                                setDragLine(null);
                                pixiRef.current?.updatePreviewLine(null, null);
                            }}
                            className="w-5 h-5 rounded-full bg-black/15 hover:bg-black/25 flex items-center justify-center shrink-0 transition-colors"
                            title="Cancelar conexão"
                            aria-label="Cancelar conexão"
                        >
                            <X size={12} />
                        </button>
                    </div>
                </div>
            )}

            {/* Barra de ferramentas flutuante (Design System) */}
            <WorkbenchToolbar
                zoomLabelRef={zoomLabelRef}
                showTags={showTags}
                snapToGrid={snapToGrid}
                isFullscreen={isFullscreen}
                isDarkMode={isDarkMode}
                onZoomIn={() => handleZoomByFactor(1.2)}
                onZoomOut={() => handleZoomByFactor(1 / 1.2)}
                onFitAll={fitAllToScreen}
                onToggleTags={() => setShowTags((v) => !v)}
                onToggleSnap={() => setSnapToGrid((v) => !v)}
                onToggleTheme={handleToggleTheme}
                onToggleFullscreen={toggleFullscreen}
            />

            {/* Camada GPU WebGL (PixiJS) para curvas Bézier, destaque e preview de arrasto */}
            <PixiConnectionsLayer ref={pixiRef} isDarkMode={isDarkMode} />

            {/* Camada de Cards acelerada por GPU (translate3d + scale via rAF, sem re-render) */}
            <div
                ref={worldLayerRef}
                className="absolute inset-0 z-20 origin-top-left pointer-events-none"
                style={{
                    willChange: 'transform',
                }}
            >
                <div className="relative pointer-events-auto">
                    {devs.map((d) => (
                        <DeviceCard
                            key={d.id}
                            device={d}
                            ports={portsByItemId.get(d.id) || []}
                            position={nodePosMapRef.current.get(d.id) || { x: d.x || 0, y: d.y || 0 }}
                            rotation={Number(d.wbRotation) || 0}
                            isCollapsed={collapsedCards.has(d.id)}
                            collapsedCards={collapsedCards}
                            isDragging={draggingNodeId === d.id}
                            dragSourceKey={dragLine?.startKey || null}
                            spotlightKeys={spotlightKeys}
                            connectionByPortKey={connectionByPortKey}
                            signalByPortKey={signalByPortKey}
                            showTags={showTags}
                            onToggleCard={toggleCard}
                            onRotateCard={handleRotateCard}
                            onStartNodeDrag={handleStartNodeDrag}
                            onPortSelect={handlePortSelect}
                        />
                    ))}

                    {cabs.map((c) => {
                        const isSource = c.fromNode === item.id;
                        const fallbackPos = isSource ? (c.localPosA || { x: 0, y: 0 }) : (c.localPosB || { x: 0, y: 0 });
                        const cabRotation = Number(isSource ? c.localRotA : c.localRotB) || 0;
                        return (
                            <CableCard
                                key={c.id}
                                cable={c}
                                isSource={isSource}
                                ports={portsByItemId.get(c.id) || []}
                                position={nodePosMapRef.current.get(c.id) || fallbackPos}
                                rotation={cabRotation}
                                isCollapsed={collapsedCards.has(c.id)}
                                isDragging={draggingNodeId === c.id}
                                dragSourceKey={dragLine?.startKey || null}
                                spotlightKeys={spotlightKeys}
                                connectionByPortKey={connectionByPortKey}
                                signalByPortKey={signalByPortKey}
                                showTags={showTags}
                                onToggleCard={toggleCard}
                                onRotateCard={handleRotateCard}
                                onStartNodeDrag={handleStartNodeDrag}
                                onPortSelect={handlePortSelect}
                            />
                        );
                    })}
                </div>
            </div>

            {/* Inspector HUD compacto na base (sobe dinamicamente acima da barra e do banner de comparação) */}
            <ConnectionInspectorHud
                connectionDetails={activeConnectionDetails}
                isPinned={Boolean(selectedLineId)}
                hasBottomDraftBar={hasBottomDraftBar}
                isComparingOriginal={isReadOnly}
                onDisconnect={isReadOnly ? undefined : requestDisconnect}
                onClose={() => {
                    setSelectedLineId(null);
                    setHoveredLineId(null);
                }}
            />
        </div>
    );
};

export default memo(ConnectionWorkbench);
