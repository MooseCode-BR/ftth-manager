/*
 * Camada de renderização GPU (PixiJS WebGL com fallback automático Canvas2D)
 * para todas as curvas Bézier de conexões, destaques (spotlight), linha de arrasto
 * ao vivo e hit-testing matemático em O(1)/AABB.
 *
 * Opera 100% fora do ciclo de re-render do React durante pan, zoom e arrasto de cards.
 */

import React, { useEffect, useRef, useImperativeHandle, forwardRef } from 'react';
import * as PIXI from 'pixi.js';

// Converte hex CSS ('#fcaf17' ou '#fff') para inteiro 0xRRGGBB do PixiJS
const hexToInt = (hex, fallback = 0x94a3b8) => {
    if (!hex || typeof hex !== 'string') return fallback;
    let clean = hex.trim().replace('#', '');
    if (clean.length === 3) {
        clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
    }
    const parsed = parseInt(clean, 16);
    return Number.isNaN(parsed) ? fallback : parsed;
};

// Subdivide uma curva Bézier cúbica em t = 0.5 pelo algoritmo de De Casteljau
// para pintar com precisão 50% cor de origem e 50% cor de destino na GPU.
const splitCubicBezierHalf = (x0, y0, x1, y1, x2, y2, x3, y3) => {
    const q0x = (x0 + x1) * 0.5;
    const q0y = (y0 + y1) * 0.5;
    const qmx = (x1 + x2) * 0.5;
    const qmy = (y1 + y2) * 0.5;
    const q1x = (x2 + x3) * 0.5;
    const q1y = (y2 + y3) * 0.5;

    const r0x = (q0x + qmx) * 0.5;
    const r0y = (q0y + qmy) * 0.5;
    const r1x = (qmx + q1x) * 0.5;
    const r1y = (qmy + q1y) * 0.5;

    const mx = (r0x + r1x) * 0.5;
    const my = (r0y + r1y) * 0.5;

    return {
        first: [x0, y0, q0x, q0y, r0x, r0y, mx, my],
        second: [mx, my, r1x, r1y, q1x, q1y, x3, y3],
        midX: mx,
        midY: my,
    };
};

// Calcula pontos de controle da curva Bézier horizontal entre duas portas
const computeCurveGeometry = (fromPos, toPos) => {
    const dx = toPos.x - fromPos.x;
    const dy = toPos.y - fromPos.y;
    const dist = Math.hypot(dx, dy);

    let x1 = fromPos.x;
    let y1 = fromPos.y;
    let x2 = toPos.x;
    let y2 = toPos.y;

    if (dist > 24) {
        const angle = Math.atan2(dy, dx);
        x1 += Math.cos(angle) * 12;
        y1 += Math.sin(angle) * 12;
        x2 -= Math.cos(angle) * 12;
        y2 -= Math.sin(angle) * 12;
    }

    // Curvatura natural mesmo quando portas estão quase alinhadas verticalmente
    const horizSpan = Math.abs(x2 - x1);
    const ctrlOffset = Math.max(horizSpan * 0.5, Math.min(Math.abs(y2 - y1) * 0.35, 70));
    const cx1 = x1 <= x2 ? x1 + ctrlOffset : x1 - ctrlOffset;
    const cx2 = x1 <= x2 ? x2 - ctrlOffset : x2 + ctrlOffset;

    const minX = Math.min(x1, x2, cx1, cx2);
    const maxX = Math.max(x1, x2, cx1, cx2);
    const minY = Math.min(y1, y2);
    const maxY = Math.max(y1, y2);

    return { x1, y1, cx1, cy1: y1, cx2, cy2: y2, x2, y2, minX, maxX, minY, maxY };
};

// Distância ao quadrado de um ponto P(px, py) ao segmento AB
const distSqToSegment = (px, py, ax, ay, bx, by) => {
    const abx = bx - ax;
    const aby = by - ay;
    const lenSq = abx * abx + aby * aby;
    if (lenSq < 1e-6) return (px - ax) ** 2 + (py - ay) ** 2;
    let t = ((px - ax) * abx + (py - ay) * aby) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const projX = ax + t * abx;
    const projY = ay + t * aby;
    return (px - projX) ** 2 + (py - projY) ** 2;
};

// Avalia ponto em curva Bézier cúbica no parâmetro t
const evalCubicBezier = (t, x0, y0, x1, y1, x2, y2, x3, y3) => {
    const mt = 1 - t;
    const mt2 = mt * mt;
    const t2 = t * t;
    const a = mt2 * mt;
    const b = 3 * mt2 * t;
    const c = 3 * mt * t2;
    const d = t2 * t;
    return {
        x: a * x0 + b * x1 + c * x2 + d * x3,
        y: a * y0 + b * y1 + c * y2 + d * y3,
    };
};

// Desenha curva Bézier tracejada em PIXI.Graphics (para linha de conexão ao vivo)
const drawDashedBezierPixi = (g, x0, y0, cx1, cy1, cx2, cy2, x3, y3, steps = 28) => {
    for (let i = 0; i < steps; i += 2) {
        const pA = evalCubicBezier(i / steps, x0, y0, cx1, cy1, cx2, cy2, x3, y3);
        const pB = evalCubicBezier(Math.min(1, (i + 1.15) / steps), x0, y0, cx1, cy1, cx2, cy2, x3, y3);
        g.moveTo(pA.x, pA.y);
        g.lineTo(pB.x, pB.y);
    }
};

const BRAND_YELLOW_INT = 0xfcaf17;
const BRAND_YELLOW_HEX = '#fcaf17';

const PixiConnectionsLayer = forwardRef(({ isDarkMode }, ref) => {
    const hostRef = useRef(null);
    const pixiAppRef = useRef(null);
    const worldContainerRef = useRef(null);
    const linesGraphicsRef = useRef(null);
    const activeGraphicsRef = useRef(null);
    const previewGraphicsRef = useRef(null);

    // Fallback Canvas2D caso WebGL não esteja disponível no dispositivo
    const canvas2dRef = useRef(null);
    const useFallback2DRef = useRef(false);

    // Estado imperativo mantido em refs (zero re-render)
    const cameraRef = useRef({ x: 0, y: 0, scale: 1 });
    const renderDataRef = useRef({
        lines: [],
        hoveredId: null,
        selectedId: null,
    });
    const previewDataRef = useRef(null); // { fromPos, toPos } | null
    const isDarkRef = useRef(isDarkMode);
    isDarkRef.current = isDarkMode;

    // --- DESENHO VIA CANVAS 2D (FALLBACK AUTOMÁTICO) ---
    const drawFallback2D = () => {
        const canvas = canvas2dRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
            canvas.width = Math.round(w * dpr);
            canvas.height = Math.round(h * dpr);
        }

        const { x: panX, y: panY, scale } = cameraRef.current;
        const { lines, hoveredId, selectedId } = renderDataRef.current;
        const activeId = selectedId || hoveredId;
        const hasFocus = Boolean(selectedId || hoveredId);

        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        ctx.translate(panX, panY);
        ctx.scale(scale, scale);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        const drawOneLine2D = (line, isActive) => {
            const { x1, y1, cx1, cy1, cx2, cy2, x2, y2 } = line.geom;
            const halves = splitCubicBezierHalf(x1, y1, cx1, cy1, cx2, cy2, x2, y2);

            if (isActive) {
                ctx.globalAlpha = 0.35;
                ctx.strokeStyle = BRAND_YELLOW_HEX;
                ctx.lineWidth = 10;
                ctx.beginPath();
                ctx.moveTo(x1, y1);
                ctx.bezierCurveTo(cx1, cy1, cx2, cy2, x2, y2);
                ctx.stroke();

                ctx.globalAlpha = line.isLit ? 1 : 0.72;
                ctx.lineWidth = line.isLit ? 5 : 4;
            } else {
                const baseAlpha = line.isLit ? 0.96 : 0.36;
                ctx.globalAlpha = hasFocus ? baseAlpha * 0.35 : baseAlpha;
                ctx.lineWidth = line.isLit ? 3.2 : 2.3;
            }

            const f = halves.first;
            ctx.strokeStyle = line.fromColor || '#94a3b8';
            ctx.beginPath();
            ctx.moveTo(f[0], f[1]);
            ctx.bezierCurveTo(f[2], f[3], f[4], f[5], f[6], f[7]);
            ctx.stroke();

            const s = halves.second;
            ctx.strokeStyle = line.toColor || '#94a3b8';
            ctx.beginPath();
            ctx.moveTo(s[0], s[1]);
            ctx.bezierCurveTo(s[2], s[3], s[4], s[5], s[6], s[7]);
            ctx.stroke();

            if (isActive) {
                ctx.globalAlpha = 1;
                ctx.fillStyle = BRAND_YELLOW_HEX;
                ctx.beginPath();
                ctx.arc(x1, y1, 4.5, 0, Math.PI * 2);
                ctx.arc(x2, y2, 4.5, 0, Math.PI * 2);
                ctx.fill();
            }
        };

        let activeLine = null;
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            if (line.id === activeId) {
                activeLine = line;
                continue;
            }
            drawOneLine2D(line, false);
        }
        if (activeLine) drawOneLine2D(activeLine, true);

        // Linha tracejada de arrasto
        const preview = previewDataRef.current;
        if (preview && preview.fromPos && preview.toPos) {
            const geom = computeCurveGeometry(preview.fromPos, preview.toPos);
            ctx.globalAlpha = 0.95;
            ctx.strokeStyle = BRAND_YELLOW_HEX;
            ctx.lineWidth = 3;
            ctx.setLineDash([8, 5]);
            ctx.beginPath();
            ctx.moveTo(geom.x1, geom.y1);
            ctx.bezierCurveTo(geom.cx1, geom.cy1, geom.cx2, geom.cy2, geom.x2, geom.y2);
            ctx.stroke();
            ctx.setLineDash([]);
        }

        ctx.restore();
    };

    // --- DESENHO VIA PIXIJS WEBGL (GPU) ---
    const drawLinesPixi = () => {
        if (useFallback2DRef.current) {
            drawFallback2D();
            return;
        }
        const gBase = linesGraphicsRef.current;
        const gActive = activeGraphicsRef.current;
        if (!gBase || !gActive) return;

        gBase.clear();
        gActive.clear();

        const { lines, hoveredId, selectedId } = renderDataRef.current;
        const activeId = selectedId || hoveredId;
        const hasFocus = Boolean(activeId);
        const outlineColor = isDarkRef.current ? 0x000000 : 0xffffff;

        let activeLine = null;

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            if (line.id === activeId) {
                activeLine = line;
                continue;
            }

            const { x1, y1, cx1, cy1, cx2, cy2, x2, y2 } = line.geom;
            const halves = splitCubicBezierHalf(x1, y1, cx1, cy1, cx2, cy2, x2, y2);
            const f = halves.first;
            const s = halves.second;

            // Fibras apagadas aparecem ainda coloridas, porém mais opacas e discretas
            const lineAlpha = line.isLit
                ? (hasFocus ? 0.28 : 0.98)
                : (hasFocus ? 0.14 : 0.36);
            const lineWidth = line.isLit ? 3.3 : 2.3;
            const outlineAlpha = line.isLit
                ? (hasFocus ? 0.12 : 0.38)
                : (hasFocus ? 0.05 : 0.14);

            // Contorno sutil para contraste
            gBase.lineStyle({
                width: lineWidth + 1.4,
                color: outlineColor,
                alpha: outlineAlpha,
                cap: PIXI.LINE_CAP.ROUND,
                join: PIXI.LINE_JOIN.ROUND,
            });
            gBase.moveTo(x1, y1);
            gBase.bezierCurveTo(cx1, cy1, cx2, cy2, x2, y2);

            // Primeira metade (cor da porta de origem)
            gBase.lineStyle({
                width: lineWidth,
                color: line.fromColorInt,
                alpha: lineAlpha,
                cap: PIXI.LINE_CAP.ROUND,
                join: PIXI.LINE_JOIN.ROUND,
            });
            gBase.moveTo(f[0], f[1]);
            gBase.bezierCurveTo(f[2], f[3], f[4], f[5], f[6], f[7]);

            // Segunda metade (cor da porta de destino)
            gBase.lineStyle({
                width: lineWidth,
                color: line.toColorInt,
                alpha: lineAlpha,
                cap: PIXI.LINE_CAP.ROUND,
                join: PIXI.LINE_JOIN.ROUND,
            });
            gBase.moveTo(s[0], s[1]);
            gBase.bezierCurveTo(s[2], s[3], s[4], s[5], s[6], s[7]);
        }

        // Linha em destaque (hover ou selecionada) sempre desenhada no topo com halo dourado
        if (activeLine) {
            const { x1, y1, cx1, cy1, cx2, cy2, x2, y2 } = activeLine.geom;
            const halves = splitCubicBezierHalf(x1, y1, cx1, cy1, cx2, cy2, x2, y2);
            const f = halves.first;
            const s = halves.second;

            // Halo externo amarelo primário
            gActive.lineStyle({
                width: 10,
                color: BRAND_YELLOW_INT,
                alpha: 0.38,
                cap: PIXI.LINE_CAP.ROUND,
                join: PIXI.LINE_JOIN.ROUND,
            });
            gActive.moveTo(x1, y1);
            gActive.bezierCurveTo(cx1, cy1, cx2, cy2, x2, y2);

            // Linha principal destacada (metade A)
            gActive.lineStyle({
                width: 5,
                color: activeLine.fromColorInt,
                alpha: 1,
                cap: PIXI.LINE_CAP.ROUND,
                join: PIXI.LINE_JOIN.ROUND,
            });
            gActive.moveTo(f[0], f[1]);
            gActive.bezierCurveTo(f[2], f[3], f[4], f[5], f[6], f[7]);

            // Linha principal destacada (metade B)
            gActive.lineStyle({
                width: 5,
                color: activeLine.toColorInt,
                alpha: 1,
                cap: PIXI.LINE_CAP.ROUND,
                join: PIXI.LINE_JOIN.ROUND,
            });
            gActive.moveTo(s[0], s[1]);
            gActive.bezierCurveTo(s[2], s[3], s[4], s[5], s[6], s[7]);

            // Pontos brilhantes nas extremidades conectadas
            gActive.lineStyle(0);
            gActive.beginFill(BRAND_YELLOW_INT, 1);
            gActive.drawCircle(x1, y1, 4.5);
            gActive.drawCircle(x2, y2, 4.5);
            gActive.endFill();
        }
    };

    const drawPreviewPixi = () => {
        if (useFallback2DRef.current) {
            drawFallback2D();
            return;
        }
        const gPrev = previewGraphicsRef.current;
        if (!gPrev) return;
        gPrev.clear();

        const preview = previewDataRef.current;
        if (!preview || !preview.fromPos || !preview.toPos) return;

        const { x1, y1, cx1, cy1, cx2, cy2, x2, y2 } = computeCurveGeometry(preview.fromPos, preview.toPos);

        // Halo suave
        gPrev.lineStyle({
            width: 7,
            color: BRAND_YELLOW_INT,
            alpha: 0.22,
            cap: PIXI.LINE_CAP.ROUND,
        });
        gPrev.moveTo(x1, y1);
        gPrev.bezierCurveTo(cx1, cy1, cx2, cy2, x2, y2);

        // Tracejado vivo
        gPrev.lineStyle({
            width: 3,
            color: BRAND_YELLOW_INT,
            alpha: 0.98,
            cap: PIXI.LINE_CAP.ROUND,
        });
        drawDashedBezierPixi(gPrev, x1, y1, cx1, cy1, cx2, cy2, x2, y2);

        gPrev.lineStyle(0);
        gPrev.beginFill(BRAND_YELLOW_INT, 1);
        gPrev.drawCircle(x2, y2, 4);
        gPrev.endFill();
    };

    // Inicialização da aplicação PixiJS WebGL (com fallback seguro para Canvas2D)
    useEffect(() => {
        const host = hostRef.current;
        if (!host) return;

        let destroyed = false;
        let app = null;

        try {
            app = new PIXI.Application({
                resizeTo: host,
                backgroundAlpha: 0,
                antialias: true,
                autoDensity: true,
                resolution: Math.min(window.devicePixelRatio || 1, 2),
                powerPreference: 'high-performance',
            });

            if (destroyed) {
                app.destroy(true);
                return;
            }

            const view = app.view;
            view.style.position = 'absolute';
            view.style.inset = '0';
            view.style.width = '100%';
            view.style.height = '100%';
            view.style.pointerEvents = 'none';
            host.appendChild(view);

            const worldContainer = new PIXI.Container();
            const gBase = new PIXI.Graphics();
            const gActive = new PIXI.Graphics();
            const gPrev = new PIXI.Graphics();

            worldContainer.addChild(gBase);
            worldContainer.addChild(gActive);
            worldContainer.addChild(gPrev);
            app.stage.addChild(worldContainer);

            pixiAppRef.current = app;
            worldContainerRef.current = worldContainer;
            linesGraphicsRef.current = gBase;
            activeGraphicsRef.current = gActive;
            previewGraphicsRef.current = gPrev;
            useFallback2DRef.current = false;

            // Aplica câmera inicial e desenha caso já existam linhas
            const { x, y, scale } = cameraRef.current;
            worldContainer.position.set(x, y);
            worldContainer.scale.set(scale);
            drawLinesPixi();
            drawPreviewPixi();
        } catch (err) {
            console.warn('[PixiConnectionsLayer] WebGL indisponível, ativando fallback Canvas2D:', err);
            useFallback2DRef.current = true;
            const canvas = document.createElement('canvas');
            canvas.style.position = 'absolute';
            canvas.style.inset = '0';
            canvas.style.width = '100%';
            canvas.style.height = '100%';
            canvas.style.pointerEvents = 'none';
            host.appendChild(canvas);
            canvas2dRef.current = canvas;
            drawFallback2D();
        }

        const ro = new ResizeObserver(() => {
            if (pixiAppRef.current && !destroyed) {
                pixiAppRef.current.resize();
            } else if (useFallback2DRef.current) {
                drawFallback2D();
            }
        });
        ro.observe(host);

        return () => {
            destroyed = true;
            ro.disconnect();
            if (pixiAppRef.current) {
                try {
                    pixiAppRef.current.destroy(true, { children: true });
                } catch {
                    // ignora erro de teardown
                }
                pixiAppRef.current = null;
            }
            if (canvas2dRef.current && canvas2dRef.current.parentNode) {
                canvas2dRef.current.parentNode.removeChild(canvas2dRef.current);
                canvas2dRef.current = null;
            }
            worldContainerRef.current = null;
            linesGraphicsRef.current = null;
            activeGraphicsRef.current = null;
            previewGraphicsRef.current = null;
        };
    }, []);

    // Redesenha contornos quando o tema muda (Light <-> Dark)
    useEffect(() => {
        drawLinesPixi();
    }, [isDarkMode]);

    // API imperativa de alta frequência (chamada em rAF sem passar pelo React)
    useImperativeHandle(ref, () => ({
        syncCamera(x, y, scale) {
            cameraRef.current = { x, y, scale };
            if (worldContainerRef.current) {
                worldContainerRef.current.position.set(x, y);
                worldContainerRef.current.scale.set(scale);
            } else if (useFallback2DRef.current) {
                drawFallback2D();
            }
        },

        updateLines(rawLines, hoveredId = null, selectedId = null) {
            const prepared = new Array(rawLines.length);
            for (let i = 0; i < rawLines.length; i++) {
                const l = rawLines[i];
                prepared[i] = {
                    id: l.id,
                    fromColor: l.fromColor,
                    toColor: l.toColor,
                    fromColorInt: hexToInt(l.fromColor, 0x94a3b8),
                    toColorInt: hexToInt(l.toColor, 0x94a3b8),
                    isLit: Boolean(l.isLit),
                    geom: computeCurveGeometry(l.fromPos, l.toPos),
                };
            }
            renderDataRef.current = { lines: prepared, hoveredId, selectedId };
            drawLinesPixi();
        },

        updateHighlight(hoveredId, selectedId) {
            if (
                renderDataRef.current.hoveredId === hoveredId &&
                renderDataRef.current.selectedId === selectedId
            ) {
                return;
            }
            renderDataRef.current.hoveredId = hoveredId;
            renderDataRef.current.selectedId = selectedId;
            drawLinesPixi();
        },

        updatePreviewLine(fromPos, toPos) {
            previewDataRef.current = fromPos && toPos ? { fromPos, toPos } : null;
            drawPreviewPixi();
        },

        hitTest(worldX, worldY, toleranceWorld = 12) {
            const { lines } = renderDataRef.current;
            if (!lines || lines.length === 0) return null;

            const tolSq = toleranceWorld * toleranceWorld;
            let bestId = null;
            let bestDistSq = tolSq;
            const SAMPLES = 16;

            for (let i = 0; i < lines.length; i++) {
                const { id, geom } = lines[i];
                // Rejeição rápida AABB O(1)
                if (
                    worldX < geom.minX - toleranceWorld ||
                    worldX > geom.maxX + toleranceWorld ||
                    worldY < geom.minY - toleranceWorld ||
                    worldY > geom.maxY + toleranceWorld
                ) {
                    continue;
                }

                let prevX = geom.x1;
                let prevY = geom.y1;
                for (let s = 1; s <= SAMPLES; s++) {
                    const p = evalCubicBezier(
                        s / SAMPLES,
                        geom.x1,
                        geom.y1,
                        geom.cx1,
                        geom.cy1,
                        geom.cx2,
                        geom.cy2,
                        geom.x2,
                        geom.y2
                    );
                    const dSq = distSqToSegment(worldX, worldY, prevX, prevY, p.x, p.y);
                    if (dSq < bestDistSq) {
                        bestDistSq = dSq;
                        bestId = id;
                    }
                    prevX = p.x;
                    prevY = p.y;
                }
            }

            return bestId;
        },
    }));

    return (
        <div
            ref={hostRef}
            className="absolute inset-0 z-30 pointer-events-none overflow-hidden"
            aria-hidden="true"
        />
    );
});

PixiConnectionsLayer.displayName = 'PixiConnectionsLayer';

export default PixiConnectionsLayer;
